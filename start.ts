import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';
import Stripe from 'stripe';

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-11-06' }) : null;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end();
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'Missing userId' });

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (!stripe) {
    const record = await prisma.kycRecord.create({ data: { userId, provider: 'dev', status: 'pending' } });
    return res.status(200).json({ kycId: record.id, url: `https://example.com/fake-kyc/${record.id}` });
  }

  try {
    const session = await stripe.identity.verificationSessions.create({ type: 'document', metadata: { userId } });
    const record = await prisma.kycRecord.create({ data: { userId, provider: 'stripe', providerId: session.id, status: 'pending' } });
    return res.status(200).json({ kycId: record.id, client_secret: session.client_secret });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create verification session' });
  }
}
