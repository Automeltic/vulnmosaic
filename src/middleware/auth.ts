// @ts-nocheck
import { Request, Response, NextFunction } from 'express';
import { validateApiKey, hasScope, hasRepoAccess } from '../services/apiKey.js';
import { ApiKey } from '../types/index.js';
import { redis, cacheKeys } from '../utils/redis.js';
import { logger } from '../utils/logger.js';
import { config } from '../config/index.js';

declare global {
  namespace Express {
    interface Request {
      apiKey?: ApiKey;
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const apiKeyHeader = req.headers['x-api-key'] as string;

  if (!apiKeyHeader) {
    res.status(401).json({ error: 'Missing API key. Provide X-API-Key header.' });
    return;
  }

  try {
    const apiKey = await validateApiKey(apiKeyHeader);

    if (!apiKey) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    req.apiKey = apiKey;
    next();
  } catch (error) {
    logger.error('Authentication error', { error });
    res.status(500).json({ error: 'Authentication failed' });
  }
}

export function requireScope(scope: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.apiKey) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const hasAccess = await hasScope(req.apiKey, scope);
    if (!hasAccess) {
      res.status(403).json({ error: `Missing required scope: ${scope}` });
      return;
    }

    next();
  };
}

export function requireRepoAccess(repo: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.apiKey) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const hasAccess = await hasRepoAccess(req.apiKey, repo);
    if (!hasAccess) {
      res.status(403).json({ error: `No access to repository: ${repo}` });
      return;
    }

    next();
  };
}

export async function rateLimit(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!req.apiKey) {
    next();
    return;
  }

  const key = cacheKeys.rateLimit(req.apiKey.id);
  const windowMs = config.rateLimit.windowMs;
  const maxRequests = config.rateLimit.maxRequests;

  try {
    const current = await redis.get(key);
    const count = current ? parseInt(current, 10) : 0;

    if (count >= maxRequests) {
      const ttl = await redis.ttl(key);
      res.set('X-RateLimit-Limit', maxRequests.toString());
      res.set('X-RateLimit-Remaining', '0');
      res.set('X-RateLimit-Reset', (Date.now() + ttl * 1000).toString());
      res.set('Retry-After', ttl.toString());
      res.status(429).json({
        error: 'Rate limit exceeded',
        retryAfter: ttl,
      });
      return;
    }

    if (count === 0) {
      await redis.setex(key, Math.ceil(windowMs / 1000), '1');
    } else {
      await redis.incr(key);
    }

    const remaining = Math.max(0, maxRequests - count - 1);
    res.set('X-RateLimit-Limit', maxRequests.toString());
    res.set('X-RateLimit-Remaining', remaining.toString());

    next();
  } catch (error) {
    logger.error('Rate limit error', { error });
    next();
  }
}
