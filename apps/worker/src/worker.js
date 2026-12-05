import { Worker, Queue } from 'bullmq';
import IORedis from 'ioredis';
import dotenv from 'dotenv';
import { runDatabaseBackup } from '../../../scripts/backup-db.js';
import { repository } from '../../api/src/database/repository.js';

dotenv.config();

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
export let redisConnection = null;

try {
  redisConnection = new IORedis(redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    retryStrategy(times) {
      return Math.min(times * 500, 5000);
    }
  });

  redisConnection.on('error', (err) => {
    console.warn('[Clover Worker] Redis connection notice:', err.message);
  });
} catch (err) {
  console.warn('[Clover Worker] Redis init warning:', err.message);
}

// BullMQ Queue with strict memory retention options to eliminate memory creep
export const recurringQueue = redisConnection ? new Queue('roomsync-recurring', {
  connection: redisConnection,
  defaultJobOptions: {
    removeOnComplete: { age: 86400, count: 1000 },
    removeOnFail: { age: 7 * 86400, count: 5000 },
    attempts: 3,
    backoff: { type: 'exponential', delay: 1000 }
  }
}) : null;

export async function cleanQueueHistory() {
  if (!recurringQueue) return { cleanedCompleted: 0, cleanedFailed: 0 };
  try {
    const cleanedCompleted = await recurringQueue.clean(24 * 3600 * 1000, 1000, 'completed');
    const cleanedFailed = await recurringQueue.clean(7 * 24 * 3600 * 1000, 5000, 'failed');
    return { cleanedCompleted: cleanedCompleted.length, cleanedFailed: cleanedFailed.length };
  } catch (err) {
    console.warn('[Clover Worker] Queue hygiene warning:', err.message);
    return { error: err.message };
  }
}

export async function processJob(job) {
  switch (job.name) {
    case 'reconcile-recurring-bills': {
      const result = await repository.processRecurringAndDueBills();
      return { processed: true, ...result };
    }

    case 'rotate-recurring-chores':
    case 'chore-reminders': {
      const result = await repository.processDueChoreReminders();
      return { processed: true, ...result };
    }

    case 'outbox-sweeper': {
      const pending = await repository.getPendingOutbox();
      return { processed: true, pendingCount: pending.length };
    }

    case 'backup-database': {
      const backupRes = await runDatabaseBackup();
      return { processed: true, backup: backupRes };
    }

    case 'queue-maintenance': {
      const cleanRes = await cleanQueueHistory();
      return { processed: true, cleaned: cleanRes };
    }

    default:
      return { processed: false };
  }
}

export async function scheduleRecurringJobs() {
  if (!recurringQueue) return [];
  await recurringQueue.add('reconcile-recurring-bills', {}, { repeat: { every: 3600 * 1000 }, jobId: 'cron-bills' });
  await recurringQueue.add('chore-reminders', {}, { repeat: { every: 3600 * 1000 }, jobId: 'cron-chores' });
  await recurringQueue.add('queue-maintenance', {}, { repeat: { every: 6 * 3600 * 1000 }, jobId: 'cron-hygiene' });
  return ['reconcile-recurring-bills', 'chore-reminders', 'queue-maintenance'];
}

let workerInstance = null;
if (redisConnection && process.env.NODE_ENV !== 'test') {
  try {
    workerInstance = new Worker('roomsync-recurring', processJob, {
      connection: redisConnection,
      concurrency: 5
    });

    workerInstance.on('completed', (job) => {
      console.log(`[Worker Job Completed] ${job.name} (#${job.id})`);
    });

    workerInstance.on('failed', (job, err) => {
      console.error(`[Worker Job Failed] ${job?.name}: ${err.message}`);
    });

    scheduleRecurringJobs().catch(() => {});
  } catch (err) {
    console.warn('[Clover Worker] BullMQ worker standby mode:', err.message);
  }
}

export async function stopWorker() {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
  if (recurringQueue) {
    await recurringQueue.close();
  }
  if (redisConnection) {
    await redisConnection.quit();
  }
}

export default workerInstance;
