import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth';
import { VideoUploadSchema, CreateCommentSchema } from '@streamvault/utils';
import { muxService } from '../services/mux';
import { recommendationService } from '../services/recommendation';
import { ValidationError, NotFoundError, AuthError } from '../middleware/errorHandler';
import { broadcastComment, sendNotificationToUser } from '../lib/socket';
import { logger } from '../lib/logger';

const router = Router();

// GET /api/videos (Cursor pagination)
router.get('/', async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit as string) || 12;
    const cursor = req.query.cursor as string | undefined;

    const queryOptions: any = {
      where: {
        status: 'READY',
        visibility: 'PUBLIC',
        deletedAt: null,
      },
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        creator: {
          select: {
            channelName: true,
            banner: true,
          },
        },
      },
    };

    if (cursor) {
      queryOptions.cursor = { id: cursor };
      queryOptions.skip = 1; // Skip the cursor element itself
    }

    const videos = await prisma.video.findMany(queryOptions);
    const nextCursor = videos.length === limit ? videos[videos.length - 1].id : null;

    return res.status(200).json({
      success: true,
      data: {
        videos,
        nextCursor,
      },
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/videos/trending
router.get('/trending', async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const videos = await recommendationService.getTrending(null, limit);
    return res.status(200).json({ success: true, data: videos });
  } catch (error) {
    next(error);
  }
});

// GET /api/videos/recommended (AI-Powered)
router.get('/recommended', async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.user?.id || null;
    const limit = parseInt(req.query.limit as string) || 10;
    const videos = await recommendationService.getRecommendations(userId, limit);
    return res.status(200).json({ success: true, data: videos });
  } catch (error) {
    next(error);
  }
});

// GET /api/videos/:id
router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { id } = req.params;
    const video = await prisma.video.findUnique({
      where: { id },
      include: {
        creator: {
          include: {
            user: { select: { isPremium: true } },
          },
        },
        chapters: { orderBy: { order: 'asc' } },
        subtitles: true,
      },
    });

    if (!video || video.deletedAt) {
      throw new NotFoundError('Video not found');
    }

    // Access control checks
    if (video.visibility === 'PRIVATE') {
      const isOwner = req.user && req.user.id === video.creator.userId;
      const isAdmin = req.user && req.user.role === 'ADMIN';
      if (!isOwner && !isAdmin) {
        throw new AuthError('Unauthorized: This video is private', true);
      }
    } else if (video.visibility === 'PREMIUM') {
      const isOwner = req.user && req.user.id === video.creator.userId;
      const isAdmin = req.user && req.user.role === 'ADMIN';
      const isPremiumUser = req.user && req.user.isPremium;

      if (!isOwner && !isAdmin && !isPremiumUser) {
        return res.status(403).json({
          success: false,
          message: 'Premium Content: Requires Platform Subscription',
          error: { code: 'PREMIUM_REQUIREMENT' },
        });
      }
    }

    // Increment view count atomically
    await prisma.video.update({
      where: { id: video.id },
      data: { views: { increment: 1 } },
    });

    // Handle Signed URLs (for Private or Premium, or signed playback configs)
    let playbackUrl = `https://stream.mux.com/${video.muxPlaybackId}.m3u8`;
    if (video.visibility === 'PREMIUM' || video.visibility === 'PRIVATE') {
      playbackUrl = muxService.generateSignedPlaybackUrl(video.muxPlaybackId || '');
    }

    return res.status(200).json({
      success: true,
      data: {
        video: {
          ...video,
          playbackUrl,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/videos/upload-url (Creator Only)
router.post('/upload-url', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const creator = await prisma.creator.findUnique({
      where: { userId: req.user!.id },
    });

    if (!creator) {
      throw new AuthError('Access restricted: Must complete channel registration first', true);
    }

    const parseResult = VideoUploadSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ValidationError('Validation failed', parseResult.error.format());
    }

    const { title, description, visibility, isPremium, isMonetized, tags } = parseResult.data;

    // Create signed upload URL
    const isSigned = visibility === 'PREMIUM' || visibility === 'PRIVATE';
    const { uploadId, uploadUrl } = await muxService.createDirectUpload(isSigned);

    // Save Video Record in DB
    const newVideo = await prisma.video.create({
      data: {
        creatorId: creator.id,
        title,
        description,
        visibility,
        isPremium,
        isMonetized,
        muxUploadId: uploadId,
        status: 'UPLOADING',
      },
    });

    // Save associated tags
    if (tags.length > 0) {
      for (const tagName of tags) {
        const tag = await prisma.tag.upsert({
          where: { name: tagName },
          update: {},
          create: { name: tagName },
        });

        await prisma.videoTag.create({
          data: {
            videoId: newVideo.id,
            tagId: tag.id,
          },
        });
      }
    }

    return res.status(201).json({
      success: true,
      data: {
        video: newVideo,
        uploadUrl,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/videos/:id/comments
router.post('/:id/comments', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { id } = req.params;
    const parseResult = CreateCommentSchema.safeParse(req.body);
    if (!parseResult.success) {
      throw new ValidationError('Validation failed', parseResult.error.format());
    }

    const { content, parentId } = parseResult.data;

    const video = await prisma.video.findUnique({ where: { id } });
    if (!video) throw new NotFoundError('Video not found');

    const comment = await prisma.comment.create({
      data: {
        userId: req.user!.id,
        videoId: id,
        content,
        parentId: parentId || null,
      },
      include: {
        user: {
          select: { name: true, avatar: true },
        },
      },
    });

    // Real-time broadcasting via WebSocket
    broadcastComment(id, comment);

    // Send push notification to video creator
    const videoOwner = await prisma.creator.findUnique({
      where: { id: video.creatorId },
    });
    if (videoOwner && videoOwner.userId !== req.user!.id) {
      const userDetails = await prisma.user.findUnique({ where: { id: req.user!.id } });
      
      const newNotification = await prisma.notification.create({
        data: {
          userId: videoOwner.userId,
          type: 'COMMENT',
          title: 'New Video Comment',
          body: `${userDetails?.name || 'Someone'} commented: "${content.substring(0, 40)}"`,
          actionUrl: `/video/${video.id}`,
        },
      });

      sendNotificationToUser(videoOwner.userId, newNotification);
    }

    return res.status(201).json({ success: true, data: comment });
  } catch (error) {
    next(error);
  }
});

// POST /api/videos/:id/progress
router.post('/:id/progress', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { id } = req.params;
    const { progressSeconds, duration } = req.body;

    if (progressSeconds === undefined || !duration) {
      throw new ValidationError('progressSeconds and duration are required parameters');
    }

    const ratio = progressSeconds / duration;
    const completed = ratio >= 0.9; // Marked completed if watched 90% or more

    const record = await prisma.watchHistory.create({
      data: {
        userId: req.user!.id,
        videoId: id,
        progressSeconds,
        completed,
      },
    });

    return res.status(200).json({ success: true, data: record });
  } catch (error) {
    next(error);
  }
});

export default router;
