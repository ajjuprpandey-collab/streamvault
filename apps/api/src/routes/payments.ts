import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { stripeService } from '../services/stripe';
import { razorpayService } from '../services/razorpay';
import { ValidationError, NotFoundError } from '../middleware/errorHandler';
import { uuid } from 'uuidv4';

const router = Router();

// Secure all payment routes
router.use(requireAuth);

// POST /api/subscriptions/create
router.post('/subscriptions/create', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { plan, provider } = req.body; // plan: MONTHLY | QUARTERLY | YEARLY, provider: STRIPE | RAZORPAY
    if (!['MONTHLY', 'QUARTERLY', 'YEARLY'].includes(plan)) {
      throw new ValidationError('Invalid subscription plan duration');
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new NotFoundError('User not found');

    if (provider === 'STRIPE') {
      const checkoutUrl = await stripeService.createSubscriptionSession(user.id, user.email, plan);
      
      // Log payment intent
      await prisma.payment.create({
        data: {
          userId: user.id,
          amount: plan === 'MONTHLY' ? 999 : plan === 'QUARTERLY' ? 2499 : 7999,
          currency: 'usd',
          provider: 'STRIPE',
          providerPaymentId: `stripe_sub_pending_${Date.now()}`,
          type: 'SUBSCRIPTION',
          status: 'PENDING',
        },
      });

      return res.status(200).json({ success: true, data: { url: checkoutUrl } });
    } else if (provider === 'RAZORPAY') {
      const { subscriptionId, shortUrl } = await razorpayService.createSubscription(user.id, plan);

      // Create subscription log in DB
      await prisma.subscription.create({
        data: {
          userId: user.id,
          plan,
          provider: 'RAZORPAY',
          providerSubscriptionId: subscriptionId,
          status: 'UNPAID',
          currentPeriodStart: new Date(),
          currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // temp
        },
      });

      return res.status(200).json({ success: true, data: { subscriptionId, url: shortUrl } });
    } else {
      throw new ValidationError('Unsupported payment provider');
    }
  } catch (error) {
    next(error);
  }
});

// POST /api/tips
router.post('/tips', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { creatorId, videoId, amount } = req.body; // amount is in cents/paise
    if (!amount || amount < 100) {
      throw new ValidationError('Minimum tip value is $1 (100 cents)');
    }

    const creator = await prisma.creator.findUnique({ where: { id: creatorId } });
    if (!creator) throw new NotFoundError('Creator not found');

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new NotFoundError('User not found');

    // Create session URL
    const checkoutUrl = await stripeService.createTipSession(user.id, user.email, creatorId, videoId || null, amount);

    // Create pending payment log
    const providerPaymentId = `stripe_tip_pending_${Date.now()}`;
    await prisma.payment.create({
      data: {
        userId: user.id,
        amount,
        currency: 'usd',
        provider: 'STRIPE',
        providerPaymentId,
        type: 'TIP',
        status: 'PENDING',
        metadata: {
          creatorId,
          videoId: videoId || null,
          type: 'TIP',
        },
      },
    });

    return res.status(200).json({ success: true, data: { url: checkoutUrl } });
  } catch (error) {
    next(error);
  }
});

export default router;
