import StripePkg from 'stripe';

const stripe = process.env.STRIPE_SECRET_KEY ? new StripePkg(process.env.STRIPE_SECRET_KEY, { apiVersion: '2024-11-06' }) : null;

export type CreateCardResult = {
  success: boolean;
  providerCardId?: string;
  last4?: string;
  brand?: string;
  provisioningToken?: string | null;
  error?: string;
};

export async function createVirtualCard({ amount, currency, userId }: { amount: number; currency: string; userId: string }): Promise<CreateCardResult> {
  // Development stub: when STRIPE_SECRET_KEY not provided, return fake card
  if (!stripe) {
    return {
      success: true,
      providerCardId: `dev_card_${Math.random().toString(36).slice(2, 10)}`,
      last4: '4242',
      brand: 'VIRTUAL',
      provisioningToken: null,
    };
  }

  // TODO: implement real Stripe Issuing + Treasury flows here.
  // Steps (high level):
  // 1) Create or reuse a Stripe Issuing Cardholder for the user.
  // 2) Create an Issuing Card (virtual).
  // 3) Fund the card via Treasury / financial account or transfer.
  // 4) Return the card id and any provisioning token.

  return { success: false, error: 'Real provider integration not implemented in this stub' };
}

export async function provisionToWallet(providerCardId: string) {
  // TODO: implement provider-specific wallet provisioning once Issuing/Treasury is set up.
  return { success: true };
}
