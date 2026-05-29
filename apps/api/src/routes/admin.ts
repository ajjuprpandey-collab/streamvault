import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth, requireRole, AuthenticatedRequest } from '../middleware/auth';
import { NotFoundError, ValidationError } from '../middleware/errorHandler';

const router = Router();

// Secure entire admin panel router
router.use(requireAuth);
router.use(requireRole(['ADMIN']));

// GET /api/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit as string) || 20;
    const page = parseInt(req.query.page as string) || 1;
    const search = req.query.search as string;

    const queryOptions: any = {
      take: limit,
      skip: (page - 1) * limit,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isVerified: true,
        isPremium: true,
        createdAt: true,
      },
    };

    if (search) {
      queryOptions.where = {
        OR: [
          { email: { contains: search, mode: 'insensitive' } },
          { name: { contains: search, mode: 'insensitive' } },
        ],
      };
    }

    const [users, total] = await prisma.$transaction([
      prisma.user.findMany(queryOptions),
      prisma.user.count({ where: queryOptions.where }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        users,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/users/:id (Ban, verify, or change user role)
router.put('/users/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role, isVerified, isPremium, lockUntil } = req.body;

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw new NotFoundError('User not found');

    const updatedUser = await prisma.user.update({
      where: { id },
      data: {
        role: role || undefined,
        isVerified: isVerified !== undefined ? isVerified : undefined,
        isPremium: isPremium !== undefined ? isPremium : undefined,
        lockUntil: lockUntil !== undefined ? (lockUntil ? new Date(lockUntil) : null) : undefined,
      },
    });

    return res.status(200).json({ success: true, data: updatedUser });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/reports
router.get('/reports', async (req, res, next) => {
  try {
    const reports = await prisma.report.findMany({
      include: {
        reporter: { select: { email: true, name: true } },
        video: { select: { title: true, status: true } },
        comment: { select: { content: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return res.status(200).json({ success: true, data: reports });
  } catch (error) {
    next(error);
  }
});

// PUT /api/admin/reports/:id (Take action on report)
router.put('/reports/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // REVIEWED | ACTIONED | DISMISSED

    if (!['REVIEWED', 'ACTIONED', 'DISMISSED'].includes(status)) {
      throw new ValidationError('Invalid status change value');
    }

    const report = await prisma.report.findUnique({ where: { id } });
    if (!report) throw new NotFoundError('Report not found');

    const updatedReport = await prisma.report.update({
      where: { id },
      data: {
        status,
        reviewedBy: req.user!.id,
      },
    });

    // If status is ACTIONED and references video, soft delete it
    if (status === 'ACTIONED' && report.videoId) {
      await prisma.video.update({
        where: { id: report.videoId },
        data: { status: 'DELETED', deletedAt: new Date() },
      });
    }

    return res.status(200).json({ success: true, data: updatedReport });
  } catch (error) {
    next(error);
  }
});

// GET /api/admin/revenue
router.get('/revenue', async (req, res, next) => {
  try {
    // Total platform income across payments
    const paymentsAgg = await prisma.payment.aggregate({
      where: { status: 'SUCCEEDED' },
      _sum: { amount: true },
    });

    // Subscriptions stats
    const activeSubs = await prisma.subscription.count({
      where: { status: 'ACTIVE' },
    });

    return res.status(200).json({
      success: true,
      data: {
        platformTotalRevenue: paymentsAgg._sum.amount || 0,
        activeSubscriptionsCount: activeSubs,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
