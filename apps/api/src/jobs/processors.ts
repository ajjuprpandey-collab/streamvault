import { emailQueue, recommendationQueue, analyticsQueue, webhookQueue } from './queues';
import { prisma } from '../lib/prisma';
import { otpService } from '../services/otp';
import { logger } from '../lib/logger';

// 1. Transactional email processing worker
emailQueue.process(async (job) => {
  const { type, email, code, subject, body } = job.data;
  logger.info(`Processing job ${job.id} on emailQueue for type: ${type}`);

  if (type === 'OTP') {
    await otpService.sendOtpEmail(email, code);
  } else {
    // Send other transactional email messages
    logger.info(`Sending email to ${email} with subject: ${subject}`);
  }
});

// 2. AI Recommendation recomputing worker
recommendationQueue.process(async (job) => {
  logger.info(`Rebuilding user recommendation cache on job ${job.id}`);
  // In a real application, you would generate user preference vectors,
  // cluster users, and store pre-scored candidate feeds in Redis.
  // E.g., caching trending query feeds, invalidating old interest tokens.
  const creators = await prisma.creator.findMany({ select: { id: true } });
  for (const creator of creators) {
    const totalViewsAgg = await prisma.video.aggregate({
      where: { creatorId: creator.id, status: 'READY', deletedAt: null },
      _sum: { views: true },
    });
    
    await prisma.creator.update({
      where: { id: creator.id },
      data: {
        totalRevenue: {
          increment: 0, // placeholder for calculations
        }
      }
    });
  }
});

// 3. Analytics Aggregation worker
analyticsQueue.process(async (job) => {
  logger.info(`Aggregating hourly analytics data on job ${job.id}`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  try {
    // Collect videos with changes in views / engagement
    const videos = await prisma.video.findMany({
      where: { status: 'READY', deletedAt: null },
      select: { id: true, views: true, likesCount: true },
    });

    for (const video of videos) {
      const commentCount = await prisma.comment.count({
        where: { videoId: video.id, deletedAt: null },
      });

      // Upsert analytics entry
      await prisma.videoAnalytics.upsert({
        where: {
          videoId_date: { videoId: video.id, date: today },
        },
        update: {
          views: video.views,
          likes: video.likesCount,
          comments: commentCount,
        },
        create: {
          videoId: video.id,
          date: today,
          views: video.views,
          likes: video.likesCount,
          comments: commentCount,
        },
      });
    }
    logger.info('Hourly analytics aggregation completed successfully');
  } catch (error) {
    logger.error(`Analytics aggregation job error: ${error}`);
  }
});

// 4. Webhook Event queue processor
webhookQueue.process(async (job) => {
  const { eventId, provider, eventType, payload } = job.data;
  logger.info(`Processing async webhook queue job ${job.id} for event: ${provider} [${eventType}]`);

  try {
    const webhookRecord = await prisma.webhookEvent.findUnique({
      where: { id: eventId },
    });

    if (!webhookRecord || webhookRecord.status === 'PROCESSED') {
      logger.info(`Webhook ${eventId} already processed, skipping`);
      return;
    }

    // Process Stripe Events
    if (provider === 'stripe') {
      await handleStripeEvent(eventType, payload);
    } 
    // Process Mux Events
    else if (provider === 'mux') {
      await handleMuxEvent(eventType, payload);
    }
    // Process Razorpay Events
    else if (provider === 'razorpay') {
      await handleRazorpayEvent(eventType, payload);
    }

    // Mark as processed
    await prisma.webhookEvent.update({
      where: { id: eventId },
      data: {
        status: 'PROCESSED',
        processedAt: new Date(),
      },
    });

  } catch (err: any) {
    logger.error(`Webhook job process error for ID ${eventId}: ${err.message}`);
    
    // Mark as failed so we can trigger retry logic
    await prisma.webhookEvent.update({
      where: { id: eventId },
      data: { status: 'FAILED' },
    });

    throw err; // throw to trigger Bull retry with exponential backoff
  }
});

// Mock payload processors
async function handleStripeEvent(type: string, payload: any) {
  logger.info(`Handling Stripe Action: ${type}`);
  
  if (type === 'payment_intent.succeeded') {
    const meta = payload.metadata || {};
    if (meta.type === 'TIP') {
      await prisma.payment.update({
        where: { providerPaymentId: payload.id },
        data: { status: 'SUCCEEDED' },
      });
      
      const paymentRecord = await prisma.payment.findUnique({
        where: { providerPaymentId: payload.id }
      });

      if (paymentRecord) {
        await prisma.tip.create({
          data: {
            userId: paymentRecord.userId,
            creatorId: meta.creatorId,
            videoId: meta.videoId || null,
            amount: paymentRecord.amount,
            currency: paymentRecord.currency,
            message: meta.message || '',
            paymentId: paymentRecord.id,
          },
        });
      }
    }
  } else if (type === 'customer.subscription.updated') {
    // Update Subscription table record
    const subId = payload.id;
    await prisma.subscription.updateMany({
      where: { providerSubscriptionId: subId },
      data: {
        status: payload.status === 'active' ? 'ACTIVE' : 'PAST_DUE',
        currentPeriodStart: new Date(payload.current_period_start * 1000),
        currentPeriodEnd: new Date(payload.current_period_end * 1000),
      },
    });
  }
}

async function handleMuxEvent(type: string, payload: any) {
  logger.info(`Handling Mux Action: ${type}`);
  
  if (type === 'video.asset.ready') {
    const assetId = payload.id;
    const playbackId = payload.playback_ids?.[0]?.id;
    const duration = payload.duration;

    // Retrieve and update the corresponding video record
    const video = await prisma.video.findFirst({
      where: { muxAssetId: assetId },
    });

    if (video) {
      await prisma.video.update({
        where: { id: video.id },
        data: {
          status: 'READY',
          muxPlaybackId: playbackId || null,
          duration: duration || null,
          thumbnailUrl: playbackId ? `https://image.mux.com/${playbackId}/thumbnail.jpg` : null,
        },
      });
      logger.info(`Updated video ${video.id} status to READY via Mux asset.ready event`);
    }
  } else if (type === 'video.asset.errored') {
    const assetId = payload.id;
    await prisma.video.updateMany({
      where: { muxAssetId: assetId },
      data: { status: 'FAILED' },
    });
  }
}

async function handleRazorpayEvent(type: string, payload: any) {
  logger.info(`Handling Razorpay Action: ${type}`);
  if (type === 'subscription.charged') {
    const subId = payload.entity.id;
    await prisma.subscription.updateMany({
      where: { providerSubscriptionId: subId },
      data: {
        status: 'ACTIVE',
        currentPeriodStart: new Date(payload.entity.current_start * 1000),
        currentPeriodEnd: new Date(payload.entity.current_end * 1000),
      },
    });
  }
}
