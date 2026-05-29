import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { redisClient } from '../lib/redis';
import { logger } from '../lib/logger';

const router = Router();

// GET /api/search
router.get('/', async (req, res, next) => {
  try {
    const q = (req.query.q as string) || '';
    const category = req.query.category as string | undefined;
    const sort = req.query.sort as string || 'relevant'; // relevant | newest | most_viewed
    const limit = parseInt(req.query.limit as string) || 12;
    const page = parseInt(req.query.page as string) || 1;

    // Cache trending searches in Redis sorted sets
    if (q.trim().length > 0 && redisClient.isReady) {
      // Increment query popularity
      await redisClient.zIncrBy('search:trending_suggestions', 1, q.trim().toLowerCase());
    }

    const whereClause: any = {
      status: 'READY',
      visibility: 'PUBLIC',
      deletedAt: null,
    };

    if (q) {
      whereClause.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        {
          tags: {
            some: {
              tag: {
                name: { contains: q, mode: 'insensitive' },
              },
            },
          },
        },
      ];
    }

    let orderByClause: any = { createdAt: 'desc' }; // default newest
    if (sort === 'most_viewed') {
      orderByClause = { views: 'desc' };
    } else if (sort === 'relevant' && q) {
      // Postgres full text or fallback logic
      orderByClause = { views: 'desc' };
    }

    const [videos, total] = await prisma.$transaction([
      prisma.video.findMany({
        where: whereClause,
        orderBy: orderByClause,
        take: limit,
        skip: (page - 1) * limit,
        include: {
          creator: {
            select: {
              channelName: true,
              banner: true,
            },
          },
        },
      }),
      prisma.video.count({ where: whereClause }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        videos,
        total,
        page,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/search/suggestions (Auto-complete)
router.get('/suggestions', async (req, res, next) => {
  const query = (req.query.q as string || '').trim().toLowerCase();
  if (!query || !redisClient.isReady) {
    return res.status(200).json({ success: true, data: [] });
  }

  try {
    // Prefix scan suggestions on Redis
    const suggestions = await redisClient.zRange('search:trending_suggestions', 0, -1, { REV: true });
    const filtered = suggestions
      .filter((s) => s.startsWith(query))
      .slice(0, 5);

    return res.status(200).json({ success: true, data: filtered });
  } catch (e) {
    logger.error(`Error loading search suggestions: ${e}`);
    return res.status(200).json({ success: true, data: [] });
  }
});

export default router;
