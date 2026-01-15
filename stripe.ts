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

  // Handle events you care about (issuing card created, card funded, payout succeeded etc.)
  switch (event.type) {
    case 'issuing_card.created':
    case 'issuing_card.updated':
      // TODO: reconcile card state in DB if using Stripe Issuing
      break;
    case 'payment_intent.succeeded':
    case 'payment_intent.payment_failed':
      // reconcile payments if needed
      break;
    default:
      break;
  }

  res.json({ received: true });
}
