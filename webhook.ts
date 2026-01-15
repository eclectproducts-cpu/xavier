import type { NextApiRequest, NextApiResponse } from 'next';
import prisma from '../../lib/prisma';
import Stripe from 'stripe';

export const config = { api: { bodyParser: false } };

const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-11-06' }) : null;

async function buffer(stream: any) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (!stripe) return res.status(400).end();
  const sig = req.headers['stripe-signature']!;
  const raw = await buffer(req as any);
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(raw, sig as string, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err) {
    return res.status(400).send(`Webhook error: ${err}`);
  }

  if (event.type === 'identity.verification_session.verified' || event.type === 'identity.verification_session.verification_failed') {
    const session = event.data.object as any;
    const providerId = session.id;
    const status = event.type === 'identity.verification_session.verified' ? 'passed' : 'failed';
    await prisma.kycRecord.updateMany({ where: { provider: 'stripe', providerId }, data: { status, details: session } });
  }

  res.json({ received: true });
}
