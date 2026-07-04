// @ts-nocheck
import { Queue, Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { githubAdapter } from './adapters/github.js';
import { npmAdapter } from './adapters/npm.js';
import { pypiAdapter } from './adapters/pypi.js';
import { nvdAdapter } from './adapters/nvd.js';
import { batchPredictRiskForecast } from '../ml/service.js';
import { getTrendingVulnerabilities } from '../ml/service.js';
import { redis } from '../utils/redis.js';

const connection = new Redis(config.redis.url, {
  maxRetriesPerRequest: null,
});

export const ingestionQueue = new Queue('vuln-ingestion', {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
});

export const mlQueue = new Queue('ml-inference', {
  connection,
  defaultJobOptions: {
    attempts: 2,
    backoff: {
      type: 'exponential',
      delay: 10000,
    },
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 100 },
  },
});

export type IngestionSource = 'github' | 'npm' | 'pypi' | 'nvd' | 'all';

interface IngestionJobData {
  source: IngestionSource;
  options?: {
    forceRefresh?: boolean;
    cveId?: string;
  };
}

async function processIngestionJob(job: Job<IngestionJobData>): Promise<{
  source: string;
  newCount: number;
  updatedCount: number;
  failedCount: number;
}> {
  const { source } = job.data;
  logger.info(`Processing ingestion job for ${source}`);

  let stats = { new: 0, updated: 0, failed: 0 };

  switch (source) {
    case 'github':
      stats = await githubAdapter.ingest();
      break;
    case 'npm':
      stats = await npmAdapter.ingest();
      break;
    case 'pypi':
      stats = await pypiAdapter.ingest();
      break;
    case 'nvd':
      stats = await nvdAdapter.ingest();
      break;
    case 'all':
      const [githubStats, npmStats, pypiStats, nvdStats] = await Promise.all([
        githubAdapter.ingest().catch(e => ({ new: 0, updated: 0, failed: 1 })),
        npmAdapter.ingest().catch(e => ({ new: 0, updated: 0, failed: 1 })),
        pypiAdapter.ingest().catch(e => ({ new: 0, updated: 0, failed: 1 })),
        nvdAdapter.ingest().catch(e => ({ new: 0, updated: 0, failed: 1 })),
      ]);
      stats = {
        new: githubStats.new + npmStats.new + pypiStats.new + nvdStats.new,
        updated: githubStats.updated + npmStats.updated + pypiStats.updated + nvdStats.updated,
        failed: githubStats.failed + npmStats.failed + pypiStats.failed + nvdStats.failed,
      };
      break;
  }

  return {
    source,
    newCount: stats.new,
    updatedCount: stats.updated,
    failedCount: stats.failed,
  };
}

async function processMLJob(job: Job<{ type: string; data: unknown }>): Promise<unknown> {
  const { type, data } = job.data;
  logger.info(`Processing ML job: ${type}`);

  switch (type) {
    case 'predict':
      const { vulnerabilityIds } = data as { vulnerabilityIds: string[] };
      await batchPredictRiskForecast(vulnerabilityIds);
      return { processed: vulnerabilityIds.length };

    case 'updateTrending':
      const trending = await getTrendingVulnerabilities(10);
      return { trendingCount: trending.length };

    default:
      throw new Error(`Unknown ML job type: ${type}`);
  }
}

export const ingestionWorker = new Worker<IngestionJobData>(
  'vuln-ingestion',
  processIngestionJob,
  {
    connection,
    concurrency: 2,
  }
);

export const mlWorker = new Worker(
  'ml-inference',
  processMLJob,
  {
    connection,
    concurrency: 1,
  }
);

ingestionWorker.on('completed', (job, result) => {
  logger.info(`Ingestion job ${job.id} completed`, result);
});

ingestionWorker.on('failed', (job, error) => {
  logger.error(`Ingestion job ${job?.id} failed`, { error: error.message });
});

mlWorker.on('completed', (job, result) => {
  logger.info(`ML job ${job.id} completed`, result);
});

mlWorker.on('failed', (job, error) => {
  logger.error(`ML job ${job?.id} failed`, { error: error.message });
});

export async function scheduleIngestion(
  source: IngestionSource = 'all',
  options?: { forceRefresh?: boolean; cveId?: string }
): Promise<Job<IngestionJobData>> {
  const job = await ingestionQueue.add('ingest', { source, options }, {
    jobId: `ingest-${source}-${Date.now()}`,
  });
  logger.info(`Scheduled ingestion job for ${source}`, { jobId: job.id });
  return job;
}

export async function scheduleMLJob(
  type: string,
  data: unknown
): Promise<Job> {
  const job = await mlQueue.add(type, { type, data }, {
    jobId: `ml-${type}-${Date.now()}`,
  });
  logger.info(`Scheduled ML job: ${type}`, { jobId: job.id });
  return job;
}

export async function startScheduledJobs(): Promise<void> {
  logger.info('Starting scheduled ingestion jobs');

  await scheduleIngestion('all');

  setInterval(async () => {
    try {
      await scheduleIngestion('all');
    } catch (error) {
      logger.error('Failed to schedule periodic ingestion', { error });
    }
  }, 15 * 60 * 1000);

  setInterval(async () => {
    try {
      await scheduleMLJob('updateTrending', {});
    } catch (error) {
      logger.error('Failed to schedule trending update', { error });
    }
  }, 60 * 60 * 1000);

  logger.info('Scheduled jobs started');
}

export async function closeWorkers(): Promise<void> {
  await ingestionWorker.close();
  await mlWorker.close();
  await connection.quit();
  logger.info('Workers closed');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startScheduledJobs().catch((error) => {
    logger.error('Failed to start workers', { error });
    process.exit(1);
  });

  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, closing workers');
    await closeWorkers();
    process.exit(0);
  });

  process.on('SIGINT', async () => {
    logger.info('SIGINT received, closing workers');
    await closeWorkers();
    process.exit(0);
  });
}
