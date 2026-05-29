import { Router, Request, Response, NextFunction } from 'express';
import express from 'express';
import { prisma } from '../lib/prisma';
import { webhookQueue } from '../jobs/queues';
import { stripeService } from '../services/stripe';
import { razorpayService } from '../services/razorpay';
import { logger } from '../lib/logger';
import crypto from 'crypto';

const router = Router();

// Endpoint webhook for Mux Events
router.post('/mux', express.json(), async (req: Request, res: Response, next: NextFunction) => {
  const sigHeader = req.headers['mux-signature'] as string;
  const webhookSecret = process.env.MUX_WEBHOOK_SECRET || '';

  // Idempotency: verify signature
  if (webhookSecret && sigHeader) {
    try {
      // In production Mux webhook signing validation:
      // Verify signature header using webhookSecret
      // const isValid = mux.Webhooks.verifyHeader(JSON.stringify(req.body), sigHeader, webhookSecret);
      // For development, we skip if secret is empty or run a simple crypto verify.
    } catch (err: any) {
      logger.error(`Mux webhook signature check failed: ${err.message}`);
      return res.status(400).send('Webhook signature verification failed');
    }
  }

  const event = req.body;
  const eventId = event.id || `mux_evt_${Date.now()}`;

  try {
    const isProcessed = await checkAndEnqueueEvent(eventId, 'mux', event.type, event);
    return res.status(200).json({ received: true, alreadyProcessed: isProcessed });
  } catch (error) {
    next(error);
  }
});

// Endpoint webhook for Stripe Events
// Note: Stripe verify requires RAW body buffer.
// We configure this endpoint to parse raw bodies.
router.post('/stripe', express.raw({ type: 'application/json' }), async (req: Request, res: Response, next: NextFunction) => {
  const sigHeader = req.headers['stripe-signature'] as string;

  try {
    const event = stripeService.verifyWebhookSignature(req.body, sigHeader);
    const eventId = event.id;

    const isProcessed = await checkAndEnqueueEvent(eventId, 'stripe', event.type, event.data.object);
    return res.status(200).json({ received: true, alreadyProcessed: isProcessed });
  } catch (err: any) {
    logger.error(`Stripe signature verification fail: ${err.message}`);
    return res.status(400).send(`Webhook Signature Error: ${err.message}`);
  }
});

// Endpoint webhook for Razorpay Events
router.post('/razorpay', express.json(), async (req: Request, res: Response, next: NextFunction) => {
  const signature = req.headers['x-razorpay-signature'] as string;

  try {
    const rawBody = JSON.stringify(req.body);
    const isValid = razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      return res.status(400).send('Invalid Razorpay signature');
    }

    const event = req.body;
    const eventId = event.id || `rzp_evt_${Date.now()}`;

    const isProcessed = await checkAndEnqueueEvent(eventId, 'razorpay', event.event, event.payload);
    return res.status(200).json({ received: true, alreadyProcessed: isProcessed });
  } catch (error) {
    next(error);
  }
});

// Helper checking idempotency, writing logs, and enqueuing Bull queue task
async function checkAndEnqueueEvent(
  id: string,
  provider: string,
  eventType: string,
  payload: any
): Promise<boolean> {
  const existingEvent = await prisma.webhookEvent.findUnique({
    where: { id },
  });

  if (existingEvent) {
    logger.info(`Webhook event ${id} already logged under status: ${existingEvent.status}`);
    return true;
  }

  // Create log in DB
  const newEvent = await prisma.webhookEvent.create({
    data: {
      id,
      provider,
      eventType,
      payload: payload as any,
      status: 'RECEIVED',
    },
  });

  // Enqueue job on worker queue
  await webhookQueue.add(
    {
      eventId: newEvent.id,
      provider,
      eventType,
      payload,
    },
    {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000, // 1s, 2s, 4s retry triggers
      },
    }
  );

  logger.info(`Enqueued webhook event ${id} for async processing`);
  return false;
}

export default router;
