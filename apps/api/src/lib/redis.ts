import { createClient } from 'redis';
import { logger } from './logger';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

export const redisClient = createClient({
  url: redisUrl,
});

redisClient.on('error', (err) => logger.error(`Redis Client Error: ${err}`));
redisClient.on('connect', () => logger.info('Redis Client Connected Successfully'));

// Automatically connect the redis client
(async () => {
  try {
    await redisClient.connect();
  } catch (error) {
    logger.error(`Failed to connect to Redis: ${error}`);
  }
})();

// Cache helpers
export const cache = {
  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await redisClient.get(key);
      return data ? JSON.parse(data) : null;
    } catch (e) {
      logger.error(`Cache fetch failure: ${e}`);
      return null;
    }
  },

  async set(key: string, value: any, ttlSeconds: number): Promise<void> {
    try {
      await redisClient.set(key, JSON.stringify(value), {
        EX: ttlSeconds,
      });
    } catch (e) {
      logger.error(`Cache save failure: ${e}`);
    }
  },

  async del(key: string): Promise<void> {
    try {
      await redisClient.del(key);
    } catch (e) {
      logger.error(`Cache deletion failure: ${e}`);
    }
  },

  async keys(pattern: string): Promise<string[]> {
    try {
      return await redisClient.keys(pattern);
    } catch (e) {
      logger.error(`Cache keys search failure: ${e}`);
      return [];
    }
  },

  async delPattern(pattern: string): Promise<void> {
    try {
      const matches = await this.keys(pattern);
      if (matches.length > 0) {
        await redisClient.del(matches);
      }
    } catch (e) {
      logger.error(`Cache pattern deletion failure: ${e}`);
    }
  }
};
