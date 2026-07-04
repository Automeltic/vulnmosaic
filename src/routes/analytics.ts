// @ts-nocheck
import { Router, Request, Response } from 'express';
import { getVulnerabilityTrends, getTopAffectedRepositories, getRiskSummary, getSeverityDistribution, getEcosystemDistribution } from '../services/analytics.js';
import { authenticate, rateLimit } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.use(authenticate);
router.use(rateLimit);

router.get('/trends', async (req: Request, res: Response) => {
  try {
    const from = req.query.from ? new Date(req.query.from as string) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = req.query.to ? new Date(req.query.to as string) : new Date();
    const granularity = (req.query.granularity as 'day' | 'week' | 'month') || 'day';

    const trends = await getVulnerabilityTrends(from, to, granularity);
    res.json({ data: trends });
  } catch (error) {
    logger.error('Error fetching vulnerability trends', { error });
    res.status(500).json({ error: 'Failed to fetch vulnerability trends' });
  }
});

router.get('/top-affected', async (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;
    const from = req.query.from ? new Date(req.query.from as string) : undefined;
    const to = req.query.to ? new Date(req.query.to as string) : undefined;

    const topAffected = await getTopAffectedRepositories(limit, from, to);
    res.json({ data: topAffected });
  } catch (error) {
    logger.error('Error fetching top affected repositories', { error });
    res.status(500).json({ error: 'Failed to fetch top affected repositories' });
  }
});

router.get('/risk-summary', async (req: Request, res: Response) => {
  try {
    const from = req.query.from ? new Date(req.query.from as string) : undefined;
    const to = req.query.to ? new Date(req.query.to as string) : undefined;

    const summary = await getRiskSummary(from, to);
    res.json(summary);
  } catch (error) {
    logger.error('Error fetching risk summary', { error });
    res.status(500).json({ error: 'Failed to fetch risk summary' });
  }
});

router.get('/severity-distribution', async (req: Request, res: Response) => {
  try {
    const from = req.query.from ? new Date(req.query.from as string) : undefined;
    const to = req.query.to ? new Date(req.query.to as string) : undefined;

    const distribution = await getSeverityDistribution(from, to);
    res.json({ data: distribution });
  } catch (error) {
    logger.error('Error fetching severity distribution', { error });
    res.status(500).json({ error: 'Failed to fetch severity distribution' });
  }
});

router.get('/ecosystem-distribution', async (req: Request, res: Response) => {
  try {
    const from = req.query.from ? new Date(req.query.from as string) : undefined;
    const to = req.query.to ? new Date(req.query.to as string) : undefined;

    const distribution = await getEcosystemDistribution(from, to);
    res.json({ data: distribution });
  } catch (error) {
    logger.error('Error fetching ecosystem distribution', { error });
    res.status(500).json({ error: 'Failed to fetch ecosystem distribution' });
  }
});

export default router;
