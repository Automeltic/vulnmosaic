// @ts-nocheck
import { Router, Request, Response } from 'express';
import { createWebhookSubscription, listWebhookSubscriptionsForApiKey, getWebhookSubscriptionById, updateWebhookSubscription, deleteWebhookSubscription, listAlertsForSubscription } from '../services/webhook.js';
import { authenticate, rateLimit } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.use(authenticate);
router.use(rateLimit);

router.post('/', async (req: Request, res: Response) => {
  try {
    const { targetUrl, filters } = req.body;

    if (!targetUrl) {
      res.status(400).json({ error: 'Target URL is required' });
      return;
    }

    if (!targetUrl.startsWith('https://')) {
      res.status(400).json({ error: 'Target URL must use HTTPS' });
      return;
    }

    const subscription = await createWebhookSubscription(
      req.apiKey!.id,
      targetUrl,
      filters || {}
    );

    res.status(201).json(subscription);
  } catch (error) {
    logger.error('Error creating webhook subscription', { error });
    res.status(500).json({ error: 'Failed to create webhook subscription' });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const subscriptions = await listWebhookSubscriptionsForApiKey(req.apiKey!.id);
    res.json(subscriptions);
  } catch (error) {
    logger.error('Error fetching webhook subscriptions', { error });
    res.status(500).json({ error: 'Failed to fetch webhook subscriptions' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const subscription = await getWebhookSubscriptionById(req.params.id as string);
    if (!subscription) {
      res.status(404).json({ error: 'Webhook subscription not found' });
      return;
    }

    if (subscription.apiKeyId !== req.apiKey!.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.json(subscription);
  } catch (error) {
    logger.error('Error fetching webhook subscription', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to fetch webhook subscription' });
  }
});

router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const subscription = await getWebhookSubscriptionById(req.params.id as string);
    if (!subscription) {
      res.status(404).json({ error: 'Webhook subscription not found' });
      return;
    }

    if (subscription.apiKeyId !== req.apiKey!.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const updates: { targetUrl?: string; filters?: Record<string, unknown>; isActive?: boolean } = {};

    if (req.body.targetUrl !== undefined) {
      if (!req.body.targetUrl.startsWith('https://')) {
        res.status(400).json({ error: 'Target URL must use HTTPS' });
        return;
      }
      updates.targetUrl = req.body.targetUrl;
    }

    if (req.body.filters !== undefined) {
      updates.filters = req.body.filters;
    }

    if (req.body.isActive !== undefined) {
      updates.isActive = req.body.isActive;
    }

    const updated = await updateWebhookSubscription(req.params.id as string, updates);
    res.json(updated);
  } catch (error) {
    logger.error('Error updating webhook subscription', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to update webhook subscription' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const subscription = await getWebhookSubscriptionById(req.params.id as string);
    if (!subscription) {
      res.status(404).json({ error: 'Webhook subscription not found' });
      return;
    }

    if (subscription.apiKeyId !== req.apiKey!.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    await deleteWebhookSubscription(req.params.id as string);
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting webhook subscription', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to delete webhook subscription' });
  }
});

router.get('/:id/deliveries', async (req: Request, res: Response) => {
  try {
    const subscription = await getWebhookSubscriptionById(req.params.id as string);
    if (!subscription) {
      res.status(404).json({ error: 'Webhook subscription not found' });
      return;
    }

    if (subscription.apiKeyId !== req.apiKey!.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const page = req.query.page as string ? parseInt(req.query.page as string as string, 10) : 1;
    const perPage = req.query.perPage as string ? parseInt(req.query.perPage as string as string, 10) : 20;

    const result = await listAlertsForSubscription(req.params.id as string, page, perPage);
    res.json(result);
  } catch (error) {
    logger.error('Error fetching alert deliveries', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to fetch alert deliveries' });
  }
});

export default router;
