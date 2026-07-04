// @ts-nocheck
import { Router, Request, Response } from 'express';
import { createApiKey, listApiKeys, deleteApiKey, getApiKeyById } from '../services/apiKey.js';
import { maskApiKey } from '../utils/apiKey.js';
import { authenticate, rateLimit } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.post('/', async (req: Request, res: Response) => {
  try {
    const { label, scopes, repos } = req.body;

    if (!label) {
      res.status(400).json({ error: 'Label is required' });
      return;
    }

    const apiKeyWithKey = await createApiKey({
      label,
      scopes: scopes || ['repos:read'],
      repos: repos || [],
    });

    res.status(201).json({
      id: apiKeyWithKey.id,
      key: apiKeyWithKey.key,
      keyMasked: maskApiKey(apiKeyWithKey.key),
      label: apiKeyWithKey.label,
      scopes: apiKeyWithKey.scopes,
      repos: apiKeyWithKey.repos,
      createdAt: apiKeyWithKey.createdAt,
    });
  } catch (error) {
    logger.error('Error creating API key', { error });
    res.status(500).json({ error: 'Failed to create API key' });
  }
});

router.use(authenticate);
router.use(rateLimit);

router.get('/', async (req: Request, res: Response) => {
  try {
    const apiKeys = await listApiKeys();
    res.json(apiKeys.map(key => ({
      id: key.id,
      keyMasked: maskApiKey(key.keyHash),
      label: key.label,
      scopes: key.scopes,
      repos: key.repos,
      createdAt: key.createdAt,
    })));
  } catch (error) {
    logger.error('Error listing API keys', { error });
    res.status(500).json({ error: 'Failed to list API keys' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const apiKey = await getApiKeyById(req.params.id as string as string);
    if (!apiKey) {
      res.status(404).json({ error: 'API key not found' });
      return;
    }
    res.json({
      id: apiKey.id,
      keyMasked: maskApiKey(apiKey.keyHash),
      label: apiKey.label,
      scopes: apiKey.scopes,
      repos: apiKey.repos,
      createdAt: apiKey.createdAt,
    });
  } catch (error) {
    logger.error('Error fetching API key', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to fetch API key' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const deleted = await deleteApiKey(req.params.id as string as string);
    if (!deleted) {
      res.status(404).json({ error: 'API key not found' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting API key', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to delete API key' });
  }
});

export default router;
