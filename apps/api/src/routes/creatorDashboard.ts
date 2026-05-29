import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { NotFoundError, AuthError } from '../middleware/errorHandler';
import { stripeService } from '../services/stripe';

const router = Router();

// Apply auth and role protection
router.use(requireAuth);
router.use(requireRole(['CREATOR']));

// Helper to retrieve creator profile associated with the user
async function getCreatorProfile(userId: string) {
  const creator = await prisma.creator.findUnique({
    where: { userId },
  });
  if (!creator) {
    throw new NotFoundError('Creator channel profile not found');
  }
  return creator;
}

// GET /api/creator/dashboard
router.get('/dashboard', async (req: AuthenticatedRequest, res, next) => {
  try {
    const creator = await getCreatorProfile(req.user!.id);

    // Lifetime views aggregation
    const viewsAgg = await prisma.video.aggregate({
      where: { creatorId: creator.id, status: 'READY', deletedAt: null },
      _sum: { views: true },
    });

    // Top videos by views
    const topVideos = await prisma.video.findMany({
      where: { creatorId: creator.id, status: 'READY', deletedAt: null },
      orderBy: { views: 'desc' },
      take: 5,
    });

    return res.status(200).json({
      success: true,
      data: {
        channelName: creator.channelName,
        totalSubscribers: creator.totalSubscribers,
        totalRevenue: creator.totalRevenue,
        totalViews: viewsAgg._sum.views || 0,
        topVideos,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/creator/analytics
router.get('/analytics', async (req: AuthenticatedRequest, res, next) => {
  try {
    const creator = await getCreatorProfile(req.user!.id);
    const { from, to } = req.query;

    const fromDate = from ? new Date(from as string) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000); // default 30 days
    const toDate = to ? new Date(to as string) : new Date();

    const analytics = await prisma.creatorAnalytics.findMany({
      where: {
        creatorId: creator.id,
        date: {
          gte: fromDate,
          lte: toDate,
        },
      },
      orderBy: { date: 'asc' },
    });

    return res.status(200).json({
      success: true,
      data: analytics,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/creator/videos
router.get('/videos', async (req: AuthenticatedRequest, res, next) => {
  try {
    const creator = await getCreatorProfile(req.user!.id);
    const videos = await prisma.video.findMany({
      where: { creatorId: creator.id, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({
      success: true,
      data: videos,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/creator/revenue
router.get('/revenue', async (req: AuthenticatedRequest, res, next) => {
  try {
    const creator = await getCreatorProfile(req.user!.id);

    // Tip revenue aggregate
    const tipsAgg = await prisma.tip.aggregate({
      where: { creatorId: creator.id },
      _sum: { amount: true },
    });

    // Membership revenues
    const membershipsAgg = await prisma.creatorMembership.aggregate({
      where: { creatorId: creator.id, status: 'ACTIVE' },
      _sum: {
        tier: {
          price: true
        }
      } as any // prisma relation aggregations
    });

    // Create onboarding URL for Stripe connect payout
    const connectUrl = await stripeService.createConnectOnboardingUrl(creator.id);

    return res.status(200).json({
      success: true,
      data: {
        totalRevenue: creator.totalRevenue,
        tipsRevenue: tipsAgg._sum.amount || 0,
        membershipRevenue: 0, // placeholder fallback
        connectOnboardingUrl: connectUrl,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
