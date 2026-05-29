import crypto from 'crypto';
import { logger } from '../lib/logger';

export const razorpayService = {
  isMock(): boolean {
    return !process.env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID === 'rzp_test_mock';
  },

  async createSubscription(userId: string, plan: string): Promise<{ subscriptionId: string; shortUrl: string }> {
    if (this.isMock()) {
      const mockId = `sub_rzp_mock_${Date.now()}`;
      return {
        subscriptionId: mockId,
        shortUrl: `http://localhost:3000/payments/mock-success?provider=razorpay&type=subscription&plan=${plan}&userId=${userId}`,
      };
    }

    try {
      // In a real application, you would invoke the razorpay Node SDK:
      // const instance = new Razorpay({ key_id: '...', key_secret: '...' });
      // const response = await instance.subscriptions.create({ plan_id: '...', customer_notify: 1, total_count: 12 });
      
      const response = await fetch('https://api.razorpay.com/v1/subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`,
        },
        body: JSON.stringify({
          plan_id: plan === 'MONTHLY' ? 'plan_monthly' : 'plan_yearly',
          total_count: 60,
          quantity: 1,
          customer_notify: 1,
          notes: {
            userId,
            plan,
          },
        }),
      });

      if (!response.ok) {
        throw new Error(`Razorpay subscription endpoint failed: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        subscriptionId: data.id,
        shortUrl: data.short_url || '',
      };
    } catch (error) {
      logger.error(`Razorpay subscription generation failure: ${error}`);
      throw error;
    }
  },

  verifyWebhookSignature(payload: string, signature: string): boolean {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
    if (this.isMock()) return true;

    try {
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');
      return expectedSignature === signature;
    } catch (e) {
      logger.error(`Razorpay signature check error: ${e}`);
      return false;
    }
  }
};
