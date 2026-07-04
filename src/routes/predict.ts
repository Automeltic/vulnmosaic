// @ts-nocheck
import { Router, Request, Response } from 'express';
import { predictRiskForecast, getTrendingVulnerabilities } from '../ml/service.js';
import { authenticate, rateLimit } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.use(authenticate);
router.use(rateLimit);

router.get('/vulnerability/:id', async (req: Request, res: Response) => {
  try {
    const prediction = await predictRiskForecast(req.params.id as string);

    if (!prediction) {
      res.status(404).json({ error: 'Vulnerability not found' });
      return;
    }

    res.json(prediction);
  } catch (error) {
    logger.error('Error predicting risk', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to predict risk' });
  }
});

router.get('/trending', async (req: Request, res: Response) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 10;
    const trending = await getTrendingVulnerabilities(limit);
    res.json({ data: trending });
  } catch (error) {
    logger.error('Error fetching trending vulnerabilities', { error });
    res.status(500).json({ error: 'Failed to fetch trending vulnerabilities' });
  }
});

export default router;
