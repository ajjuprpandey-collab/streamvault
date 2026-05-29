import Queue from 'bull';
import { logger } from '../lib/logger';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// Setup queues
export const emailQueue = new Queue('email-sending', redisUrl);
export const recommendationQueue = new Queue('recommendation-rebuild', redisUrl);
export const analyticsQueue = new Queue('analytics-aggregation', redisUrl);
export const webhookQueue = new Queue('webhook-processing', redisUrl);

// Generic error logging for queues
const queues = [emailQueue, recommendationQueue, analyticsQueue, webhookQueue];
queues.forEach((q) => {
  q.on('error', (error) => {
    logger.error(`Bull Queue [${q.name}] error: ${error.message}`);
  });
  q.on('failed', (job, err) => {
    logger.error(`Bull Job failed in [${q.name}] ID: ${job.id}. Error: ${err.message}`);
  });
});

// Configure cron jobs for periodic processes
export async function setupScheduledJobs() {
  try {
    // Recompute recommendation vectors every midnight (cron: 0 0 * * *)
    await recommendationQueue.add(
      { task: 'recompute-vectors' },
      { repeat: { cron: '0 0 * * *' }, jobId: 'daily-recompute' }
    );

    // Aggregate analytics every hour (cron: 0 * * * *)
    await analyticsQueue.add(
      { task: 'aggregate-hourly-views' },
      { repeat: { cron: '0 * * * *' }, jobId: 'hourly-aggregate' }
    );

    logger.info('Scheduled Cron Queue tasks registered successfully');
  } catch (err) {
    logger.error(`Failed to register scheduled queue jobs: ${err}`);
  }
}
