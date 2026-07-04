// @ts-nocheck
import { Router, Request, Response } from 'express';
import { getVulnerabilities, getVulnerabilityById, getVulnerabilityByCve, createVulnerability, updateVulnerabilityStatus, deleteVulnerability } from '../services/vulnerability.js';
import { VulnerabilitySearchFilters, Ecosystem, VulnerabilityStatus } from '../types/index.js';
import { authenticate, rateLimit } from '../middleware/auth.js';
import { logger } from '../utils/logger.js';

const router = Router();

router.use(authenticate);
router.use(rateLimit);

router.get('/', async (req: Request, res: Response) => {
  try {
    const filters: VulnerabilitySearchFilters = {
      source: req.query.source as string as Ecosystem | undefined,
      severityMin: req.query.severityMin as string ? parseFloat(req.query.severityMin as string as string) : undefined,
      severityMax: req.query.severityMax as string ? parseFloat(req.query.severityMax as string as string) : undefined,
      status: req.query.status as string as VulnerabilityStatus | undefined,
      q: req.query.q as string as string | undefined,
      ecosystem: req.query.ecosystem as string as Ecosystem | undefined,
      package: req.query.package as string as string | undefined,
      repo: req.query.repo as string as string | undefined,
      sort: req.query.sort as string as 'publishedAt' | 'severityNormalized' | 'updatedAt' | undefined,
      order: req.query.order as string as 'asc' | 'desc' | undefined,
      page: req.query.page as string ? parseInt(req.query.page as string as string, 10) : 1,
      perPage: req.query.perPage as string ? parseInt(req.query.perPage as string as string, 10) : 20,
    };

    const result = await getVulnerabilities(filters);
    res.json(result);
  } catch (error) {
    logger.error('Error fetching vulnerabilities', { error });
    res.status(500).json({ error: 'Failed to fetch vulnerabilities' });
  }
});

router.get('/search', async (req: Request, res: Response) => {
  try {
    const filters: VulnerabilitySearchFilters = {
      source: req.body.source,
      severityMin: req.body.severityMin,
      severityMax: req.body.severityMax,
      status: req.body.status,
      q: req.body.q,
      ecosystem: req.body.ecosystem,
      package: req.body.package,
      repo: req.body.repo,
      sort: req.body.sortField,
      order: req.body.order,
      page: req.body.page || 1,
      perPage: req.body.perPage || 20,
    };

    const result = await getVulnerabilities(filters);
    res.json(result);
  } catch (error) {
    logger.error('Error searching vulnerabilities', { error });
    res.status(500).json({ error: 'Failed to search vulnerabilities' });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const vulnerability = await getVulnerabilityById(req.params.id as string);
    if (!vulnerability) {
      res.status(404).json({ error: 'Vulnerability not found' });
      return;
    }
    res.json(vulnerability);
  } catch (error) {
    logger.error('Error fetching vulnerability', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to fetch vulnerability' });
  }
});

router.get('/cve/:cveId', async (req: Request, res: Response) => {
  try {
    const vulnerability = await getVulnerabilityByCve(req.params.cveId);
    if (!vulnerability) {
      res.status(404).json({ error: 'Vulnerability not found' });
      return;
    }
    res.json(vulnerability);
  } catch (error) {
    logger.error('Error fetching vulnerability by CVE', { error, cveId: req.params.cveId });
    res.status(500).json({ error: 'Failed to fetch vulnerability' });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const vulnData = req.body;
    const vulnerability = await createVulnerability({
      source: vulnData.source,
      externalId: vulnData.externalId,
      cveId: vulnData.cveId,
      title: vulnData.title,
      description: vulnData.description || '',
      severityNormalized: vulnData.severityNormalized,
      severityOriginal: vulnData.severityOriginal || '',
      publishedAt: new Date(vulnData.publishedAt),
      updatedAt: new Date(vulnData.updatedAt || Date.now()),
      status: vulnData.status || 'active',
      riskScore: vulnData.riskScore,
      riskForecast: vulnData.riskForecast,
      affectedPackages: vulnData.affectedPackages || [],
    });
    res.status(201).json(vulnerability);
  } catch (error) {
    logger.error('Error creating vulnerability', { error });
    res.status(500).json({ error: 'Failed to create vulnerability' });
  }
});

router.patch('/:id/status', async (req: Request, res: Response) => {
  try {
    const { status } = req.body;
    if (!['active', 'resolved', 'disputed'].includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }
    const vulnerability = await updateVulnerabilityStatus(req.params.id as string, status);
    if (!vulnerability) {
      res.status(404).json({ error: 'Vulnerability not found' });
      return;
    }
    res.json(vulnerability);
  } catch (error) {
    logger.error('Error updating vulnerability status', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to update vulnerability status' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const deleted = await deleteVulnerability(req.params.id as string);
    if (!deleted) {
      res.status(404).json({ error: 'Vulnerability not found' });
      return;
    }
    res.status(204).send();
  } catch (error) {
    logger.error('Error deleting vulnerability', { error, id: req.params.id as string });
    res.status(500).json({ error: 'Failed to delete vulnerability' });
  }
});

export default router;
