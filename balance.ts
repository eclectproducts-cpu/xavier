import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).end();

  const userId = String(req.query.userId || '');
  if (!userId) return res.status(400).json({ error: 'Missing userId' });

  const [creditsAgg, debitsAgg] = await Promise.all([
    prisma.transaction.aggregate({ where: { account: { userId }, type: 'deposit', status: 'completed' }, _sum: { amount: true } }),
    prisma.transaction.aggregate({ where: { account: { userId }, type: 'withdraw', status: 'completed' }, _sum: { amount: true } }),
  ]);

  const credits = creditsAgg._sum.amount ?? 0;
  const debits = debitsAgg._sum.amount ?? 0;
  const availableCents = credits - debits;

  return res.status(200).json({ availableCents });
}
