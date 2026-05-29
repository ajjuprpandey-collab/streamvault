import { Request, Response, NextFunction } from 'express';
import { redisClient } from '../lib/redis';
import { logger } from '../lib/logger';

export function createRateLimiter(maxRequests: number, windowSeconds: number) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown-ip';
    const key = `rate_limit:${ip}:${req.originalUrl || req.path}`;

    // Fallback if Redis is not ready or connected
    if (!redisClient.isReady) {
      logger.warn(`Redis not ready, skipping rate limiting for ${ip}`);
      return next();
    }

    try {
      const now = Date.now();
      const windowMs = windowSeconds * 1000;
      const clearBefore = now - windowMs;

      // Executing transaction inside sliding window
      const transaction = redisClient.multi();
      transaction.zRemRangeByScore(key, 0, clearBefore);
      transaction.zAdd(key, { score: now, value: `${now}-${Math.random()}` });
      transaction.zCard(key);
      transaction.expire(key, windowSeconds);

      const results = await transaction.exec();
      const currentRequestCount = results[2] as number;

      res.setHeader('X-RateLimit-Limit', maxRequests);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, maxRequests - currentRequestCount));

      if (currentRequestCount > maxRequests) {
        logger.warn(`Rate limit exceeded for client: ${ip} on: ${req.originalUrl}`);
        return res.status(429).json({
          success: false,
          message: 'Too many requests. Please try again later.',
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            retryAfterSeconds: windowSeconds,
          },
        });
      }

      next();
    } catch (error) {
      logger.error(`Rate limiting execution error: ${error}`);
      next(); // Fail-open to avoid locking users out due to infrastructure errors
    }
  };
}

// Default pre-configured rate limiters
export const apiRateLimiter = createRateLimiter(100, 60); // 100 req/min general
export const authRateLimiter = createRateLimiter(10, 60);  // 10 req/min auth endpoints
