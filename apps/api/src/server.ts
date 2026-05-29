import dotenv from 'dotenv';
// Load environment configs
dotenv.config();

import http from 'http';
import app from './app';
import { initializeSocket } from './lib/socket';
import { prisma } from './lib/prisma';
import { redisClient } from './lib/redis';
import { setupScheduledJobs } from './jobs/queues';
import { logger } from './lib/logger';

// Force import of processors to trigger Bull queue processor registrations
import './jobs/processors';

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

// Initializing WebSocket and background queues
initializeSocket(server);
setupScheduledJobs();

// Listen
server.listen(PORT, () => {
  logger.info(`StreamVault Express Server listening on port: ${PORT} in ${process.env.NODE_ENV} environment`);
});

// Graceful shutdown logic
async function gracefulShutdown(signal: string) {
  logger.info(`Received ${signal}. Starting graceful shutdown procedure...`);

  // Stop accepting new websocket/http queries
  server.close(async () => {
    logger.info('HTTP server closed, closing database connection channels.');
    
    try {
      // Disconnect Prisma
      await prisma.$disconnect();
      logger.info('Database client disconnected.');

      // Disconnect Redis
      if (redisClient.isReady) {
        await redisClient.quit();
        logger.info('Redis client disconnected.');
      }
      
      logger.info('Shutdown complete. Exiting process.');
      process.exit(0);
    } catch (err) {
      logger.error(`Error during graceful shutdown: ${err}`);
      process.exit(1);
    }
  });

  // Force shutdown after 10 seconds
  setTimeout(() => {
    logger.warn('Forceful shutdown triggered. Terminating process.');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
