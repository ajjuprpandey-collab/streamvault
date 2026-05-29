import Stripe from 'stripe';
import { logger } from '../lib/logger';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || 'sk_test_mock', {
  apiVersion: '2024-04-10' as any,
});

export const stripeService = {
  isMock(): boolean {
    return !process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY === 'sk_test_mock';
  },

  async createSubscriptionSession(userId: string, email: string, plan: string): Promise<string> {
    if (this.isMock()) {
      return `http://localhost:3000/payments/mock-success?type=subscription&plan=${plan}&userId=${userId}`;
    }

    let priceId = '';
    if (plan === 'MONTHLY') priceId = process.env.STRIPE_PRICE_MONTHLY || 'price_monthly_id';
    else if (plan === 'QUARTERLY') priceId = process.env.STRIPE_PRICE_QUARTERLY || 'price_quarterly_id';
    else if (plan === 'YEARLY') priceId = process.env.STRIPE_PRICE_YEARLY || 'price_yearly_id';

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'subscription',
        customer_email: email,
        client_reference_id: userId,
        line_items: [
          {
            price: priceId,
            quantity: 1,
          },
        ],
        success_url: `${process.env.FRONTEND_URL}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${process.env.FRONTEND_URL}/payment-cancelled`,
        metadata: {
          userId,
          plan,
        },
      });

      return session.url!;
    } catch (error) {
      logger.error(`Stripe subscription session creation failure: ${error}`);
      throw error;
    }
  },

  async createCreatorMembershipSession(userId: string, email: string, creatorId: string, tierId: string, amount: number): Promise<string> {
    if (this.isMock()) {
      return `http://localhost:3000/payments/mock-success?type=membership&creatorId=${creatorId}&tierId=${tierId}&userId=${userId}`;
    }

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: email,
        client_reference_id: userId,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `Creator Membership Tier Signup`,
                description: `Supporting Creator ID: ${creatorId}`,
              },
              unit_amount: amount, // in cents
            },
            quantity: 1,
          },
        ],
        success_url: `${process.env.FRONTEND_URL}/payment-success?type=membership&creatorId=${creatorId}&tierId=${tierId}`,
        cancel_url: `${process.env.FRONTEND_URL}/payment-cancelled`,
        metadata: {
          userId,
          creatorId,
          tierId,
          type: 'MEMBERSHIP',
        },
      });

      return session.url!;
    } catch (error) {
      logger.error(`Stripe membership session creation failure: ${error}`);
      throw error;
    }
  },

  async createTipSession(userId: string, email: string, creatorId: string, videoId: string | null, amount: number): Promise<string> {
    if (this.isMock()) {
      return `http://localhost:3000/payments/mock-success?type=tip&creatorId=${creatorId}&videoId=${videoId || ''}&amount=${amount}&userId=${userId}`;
    }

    try {
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        customer_email: email,
        client_reference_id: userId,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `Direct Support Tip`,
                description: videoId ? `Video Reference ID: ${videoId}` : `Direct Creator Support`,
              },
              unit_amount: amount, // in cents
            },
            quantity: 1,
          },
        ],
        success_url: `${process.env.FRONTEND_URL}/payment-success?type=tip&creatorId=${creatorId}&amount=${amount}`,
        cancel_url: `${process.env.FRONTEND_URL}/payment-cancelled`,
        metadata: {
          userId,
          creatorId,
          videoId: videoId || '',
          type: 'TIP',
        },
      });

      return session.url!;
    } catch (error) {
      logger.error(`Stripe Tip checkout session creation failure: ${error}`);
      throw error;
    }
  },

  async createConnectOnboardingUrl(creatorId: string): Promise<string> {
    if (this.isMock()) {
      return `http://localhost:3000/payments/mock-connect-success?creatorId=${creatorId}`;
    }

    try {
      // Create Stripe Express Custom account
      const account = await stripe.accounts.create({
        type: 'express',
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: { creatorId },
      });

      // Generate account links
      const accountLink = await stripe.accountLinks.create({
        account: account.id,
        refresh_url: `${process.env.FRONTEND_URL}/dashboard/revenue?connect_refresh=true`,
        return_url: `${process.env.FRONTEND_URL}/dashboard/revenue?connect_success=true`,
        type: 'account_onboarding',
      });

      return accountLink.url;
    } catch (error) {
      logger.error(`Stripe Connect account generation failure: ${error}`);
      throw error;
    }
  },

  // Verify Webhook signatures
  verifyWebhookSignature(payload: string | Buffer, signature: string): Stripe.Event {
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET || '';
    if (this.isMock()) {
      // Custom mock structure parser
      return JSON.parse(payload.toString()) as Stripe.Event;
    }
    return stripe.webhooks.constructEvent(payload, signature, endpointSecret);
  }
};
