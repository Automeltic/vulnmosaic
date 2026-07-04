// @ts-nocheck
import { Router, Request, Response } from 'express';
import { listRepositories, getRepositoryByName, createRepository, deleteRepository, getRepositoryVulnerabilityCount } from '../services/repository.js';
import { getVulnerabilitiesForRepo } from '../services/vulnerability.js';
import { authenticate, rateLimit } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.use(authenticate);
router.use(rateLimit);

router.get('/', async (req: Request, res: Response) => {
  try {
    const page = req.query.page as string ? parseInt(req.query.page as string as string, 10) : 1;
    const perPage = req.query.perPage as string ? parseInt(req.query.perPage as string as string, 10) : 20;
    const language = req.query.language as string as string | undefined;

    const result = await listRepositories(page, perPage, language);
    res.json(result);
  } catch (error) {
    logger.error('Error fetching repositories', { error });
    res.status(500).json({ error: 'Failed to fetch repositories' });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { name, platform, language } = req.body;

    if (!name) {
      res.status(400).json({ error: 'Repository name is required' });
      return;
    }

    const repo = await createRepository({
      name,
      platform: platform || 'github',
      language: language || '',
    });

    res.status(201).json(repo);
  } catch (error) {
    logger.error('Error creating repository', { error });
    res.status(500).json({ error: 'Failed to create repository' });
  }
});

router.get('/:name', async (req: Request, res: Response) => {
  try {
    const repo = await getRepositoryByName(req.params.name);
    if (!repo) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }

    const vulnCount = await getRepositoryVulnerabilityCount(req.params.name);

    res.json({
      ...repo,
      vulnerabilityCount: vulnCount,
    });
  } catch (error) {
    logger.error('Error fetching repository', { error, name: req.params.name });
    res.status(500).json({ error: 'Failed to fetch repository' });
  }
});

router.get('/:name/vulnerabilities', async (req: Request, res: Response) => {
  try {
    const page = req.query.page as string ? parseInt(req.query.page as string as string, 10) : 1;
    const perPage = req.query.perPage as string ? parseInt(req.query.perPage as string as string, 10) : 20;

    const result = await getVulnerabilitiesForRepo(req.params.name, page, perPage);
    res.json(result);
  } catch (error) {
    logger.error('Error fetching repository vulnerabilities', { error, name: req.params.name });
    res.status(500).json({ error: 'Failed to fetch repository vulnerabilities' });
  }
});

router.delete('/:name', async (req: Request, res: Response) => {
  try {
    const deleted = await deleteRepository(req.params.name);
    if (!deleted) {
      res.status(404).json({ error: 'Repository not found' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting repository', { error, name: req.params.name });
    res.status(500).json({ error: 'Failed to delete repository' });
  }
});

export default router;
