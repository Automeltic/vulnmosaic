// @ts-nocheck
import Redis from 'ioredis';
import { config } from '../config/index.js';
import { logger } from './logger.js';

export const redis = new Redis(config.redis.url, {
  maxRetriesPerRequest: 3,
  retryDelayOnFailover: 100,
  lazyConnect: true,
});

redis.on('connect', () => {
  logger.info('Redis connected');
});

redis.on('error', (err) => {
  logger.error('Redis error', { error: err.message });
});

redis.on('close', () => {
  logger.warn('Redis connection closed');
});

export async function connectRedis(): Promise<void> {
  if (redis.status === 'ready') return;
  await redis.connect();
}

export async function closeRedis(): Promise<void> {
  await redis.quit();
  logger.info('Redis connection closed gracefully');
}

export const cacheKeys = {
  vulnerability: (id: string) => `vuln:${id}`,
  vulnerabilityList: (filters: string) => `vuln:list:${filters}`,
  repository: (name: string) => `repo:${name}`,
  rateLimit: (apiKeyId: string) => `ratelimit:${apiKeyId}`,
  webhookQueue: 'queue:webhooks',
} as const;
