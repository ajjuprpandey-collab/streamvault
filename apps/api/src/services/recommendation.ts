import { prisma } from '../lib/prisma';
import { Video } from '@prisma/client';
import { logger } from '../lib/logger';

export const recommendationService = {
  // Compute customized recommendation for a user
  async getRecommendations(userId: string | null, limit: number = 10): Promise<Video[]> {
    try {
      // 1. Fetch user interest profile (tags they interacted with)
      let targetTagIds: string[] = [];
      if (userId) {
        const likedVideos = await prisma.like.findMany({
          where: { userId },
          select: {
            video: {
              select: {
                tags: { select: { tagId: true } },
              },
            },
          },
          take: 20,
        });

        const watchedHistory = await prisma.watchHistory.findMany({
          where: { userId },
          select: {
            video: {
              select: {
                tags: { select: { tagId: true } },
              },
            },
          },
          take: 20,
        });

        // Collect all tagIds
        const allInteractions = [...likedVideos, ...watchedHistory];
        const tagsMap: Record<string, number> = {};
        allInteractions.forEach((item) => {
          if (item.video && item.video.tags) {
            item.video.tags.forEach((t) => {
              tagsMap[t.tagId] = (tagsMap[t.tagId] || 0) + 1;
            });
          }
        });

        // Sort by frequency of tag interaction
        targetTagIds = Object.entries(tagsMap)
          .sort((a, b) => b[1] - a[1])
          .map(([tagId]) => tagId)
          .slice(0, 5); // top 5 tags
      }

      // 2. Query candidates (public, ready videos)
      // For performance, we fetch active public/premium ready videos
      const candidates = await prisma.video.findMany({
        where: {
          status: 'READY',
          visibility: { in: ['PUBLIC', 'PREMIUM'] },
          deletedAt: null,
        },
        include: {
          tags: true,
        },
        take: 100, // retrieve candidate pool
      });

      // 3. Compute recommendation score
      const now = Date.now();
      const scoredCandidates = candidates.map((video) => {
        let score = 0;

        // Content-based score: matching user's top tags
        if (targetTagIds.length > 0) {
          const matchCount = video.tags.filter((vt) => targetTagIds.includes(vt.tagId)).length;
          score += matchCount * 10;
        }

        // Recency boost (within last 48 hours get +30 score)
        const ageHours = (now - video.createdAt.getTime()) / (1000 * 60 * 60);
        if (ageHours <= 48) {
          score += 30 * (1 - ageHours / 48); // linear decay from +30
        }

        // Engagement boost: like/view ratio
        const likeCount = video.likesCount;
        const viewCount = video.views || 1;
        const ratio = likeCount / viewCount;
        score += ratio * 50; // high engagement boost

        // Base views count boost (logarithmic boost)
        score += Math.log(viewCount + 1) * 2;

        return { video, score };
      });

      // 4. Sort and return
      return scoredCandidates
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((sc) => sc.video);
    } catch (error) {
      logger.error(`AI Recommendation execution failure: ${error}`);
      // Fallback: return newest ready videos
      return prisma.video.findMany({
        where: { status: 'READY', visibility: 'PUBLIC', deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: limit,
      });
    }
  },

  // Compute trending videos (top views in last 24h)
  async getTrending(category: string | null = null, limit: number = 10): Promise<Video[]> {
    try {
      // In a real database, we would aggregate the VideoAnalytics table for the last 24h.
      // E.g., Sum of views grouped by videoId
      const analyticsGroup = await prisma.videoAnalytics.findMany({
        where: {
          date: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
          },
        },
        orderBy: {
          views: 'desc',
        },
        take: limit * 2, // get a larger pool
        include: {
          video: true,
        },
      });

      // Filter and format the videos
      const videos = analyticsGroup
        .map((a) => a.video)
        .filter((v) => v !== null && v.status === 'READY' && v.visibility === 'PUBLIC' && v.deletedAt === null);

      if (videos.length > 0) {
        return videos.slice(0, limit);
      }

      // Fallback directly to views in video table
      return prisma.video.findMany({
        where: { status: 'READY', visibility: 'PUBLIC', deletedAt: null },
        orderBy: { views: 'desc' },
        take: limit,
      });
    } catch (e) {
      logger.error(`Trending search failed: ${e}`);
      return [];
    }
  }
};
