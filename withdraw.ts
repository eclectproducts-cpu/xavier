import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';
import { createVirtualCard } from '../../lib/payments';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end();

  const { userId, amountCents, currency = 'USD' } = req.body;
  if (!userId || typeof amountCents !== 'number' || amountCents <= 0) {
    return res.status(400).json({ error: 'Missing/invalid parameters' });
  }

  const account = await prisma.account.findFirst({ where: { userId } });
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const [creditsAgg, debitsAgg] = await Promise.all([
    prisma.transaction.aggregate({ where: { accountId: account.id, type: 'deposit', status: 'completed' }, _sum: { amount: true } }),
    prisma.transaction.aggregate({ where: { accountId: account.id, type: 'withdraw', status: 'completed' }, _sum: { amount: true } }),
  ]);

  const credits = creditsAgg._sum.amount ?? 0;
  const debits = debitsAgg._sum.amount ?? 0;
  const available = credits - debits;

  if (amountCents > available) return res.status(402).json({ error: 'Insufficient funds' });

  const pendingTx = await prisma.transaction.create({ data: { accountId: account.id, type: 'withdraw', amount: amountCents, status: 'pending' } });

  try {
    const providerResult = await createVirtualCard({ amount: amountCents, currency, userId });
    if (!providerResult.success) {
      await prisma.transaction.update({ where: { id: pendingTx.id }, data: { status: 'failed', meta: { reason: providerResult.error } } });
      return res.status(500).json({ error: 'Provider error' });
    }

    const card = await prisma.card.create({ data: { accountId: account.id, providerCardId: providerResult.providerCardId, last4: providerResult.last4, brand: providerResult.brand } });

    await prisma.transaction.update({ where: { id: pendingTx.id }, data: { status: 'completed', reference: providerResult.providerCardId } });

    await prisma.withdrawal.create({ data: { transactionId: pendingTx.id, status: 'completed', providerRef: providerResult.providerCardId } });

    // attempt wallet provisioning (best-effort)
    await prisma.card.update({ where: { id: card.id }, data: { walletProvisioned: true } }).catch(() => {});

    return res.status(200).json({ success: true, providerCardId: providerResult.providerCardId, last4: providerResult.last4 });
  } catch (err) {
    await prisma.transaction.update({ where: { id: pendingTx.id }, data: { status: 'failed', meta: { error: String(err) } } });
    return res.status(500).json({ error: 'Internal error' });
  }
}
