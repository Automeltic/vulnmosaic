import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { checkConnection } from './db/pool.js';
import { connectRedis } from './utils/redis.js';
import { runMigrations } from './db/migrate.js';
import { startScheduledJobs, closeWorkers } from './workers/index.js';
import { closeWebhookWorker } from './workers/webhookDispatcher.js';
import { closePool } from './db/pool.js';
import { closeRedis } from './utils/redis.js';

import vulnerabilitiesRouter from './routes/vulnerabilities.js';
import repositoriesRouter from './routes/repositories.js';
import webhooksRouter from './routes/webhooks.js';
import analyticsRouter from './routes/analytics.js';
import predictRouter from './routes/predict.js';
import apiKeysRouter from './routes/apiKeys.js';

const app = express();

app.use(helmet());
app.use(cors({ origin: config.cors.origin }));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(morgan('combined', {
  stream: { write: (message) => logger.info(message.trim()) },
}));

app.get('/health', async (req, res) => {
  const dbHealthy = await checkConnection();
  const redisHealthy = true;

  const status = dbHealthy && redisHealthy ? 'healthy' : 'unhealthy';
  res.status(status === 'healthy' ? 200 : 503).json({
    status,
    timestamp: new Date().toISOString(),
    services: {
      database: dbHealthy ? 'up' : 'down',
      redis: redisHealthy ? 'up' : 'down',
    },
  });
});

app.get('/', (req, res) => {
  res.json({
    name: 'VulnMosaic API',
    version: '1.0.0',
    description: 'Unified vulnerability intelligence platform',
    endpoints: {
      vulnerabilities: '/v1/vulnerabilities',
      repositories: '/v1/repositories',
      webhooks: '/v1/webhooks',
      analytics: '/v1/analytics',
      predict: '/v1/predict',
      apiKeys: '/v1/api-keys',
      health: '/health',
    },
  });
});

app.use('/v1/vulnerabilities', vulnerabilitiesRouter);
app.use('/v1/repositories', repositoriesRouter);
app.use('/v1/webhooks', webhooksRouter);
app.use('/v1/analytics', analyticsRouter);
app.use('/v1/predict', predictRouter);
app.use('/v1/api-keys', apiKeysRouter);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

async function startServer(): Promise<void> {
  try {
    logger.info('Starting VulnMosaic API...');

    const dbConnected = await checkConnection();
    if (!dbConnected) {
      throw new Error('Database connection failed');
    }
    logger.info('Database connected');

    await connectRedis();
    logger.info('Redis connected');

    await runMigrations();
    logger.info('Migrations completed');

    await startScheduledJobs();
    logger.info('Scheduled jobs started');

    app.listen(config.port, () => {
      logger.info(`VulnMosaic API running on port ${config.port}`);
    });
  } catch (error) {
    logger.error('Failed to start server', { error });
    process.exit(1);
  }
}

async function gracefulShutdown(): Promise<void> {
  logger.info('Shutting down gracefully...');

  try {
    await closeWorkers();
    await closeWebhookWorker();
    await closePool();
    await closeRedis();
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', { error });
    process.exit(1);
  }
}

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

startServer();

export default app;
