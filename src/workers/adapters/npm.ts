import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { normalizeSeverity, extractCveId, deduplicateVulnerabilities, calculateRiskScore } from '../../services/normalizer.js';
import { createVulnerability } from '../../services/vulnerability.js';
import { NormalizedVulnerability, Ecosystem } from '../../types/index.js';
import { query } from '../../db/pool.js';

interface NpmAuditAdvisory {
  id: string;
  url: string;
  title: string;
  overview: string;
  references: string[];
  severity: string;
  cwe: string;
  rok: string;
  foundBy: string;
  fixedIn: string[];
  affectedVersions: string;
  patches: Array<{
    url: string;
    comments: string;
    version: string;
  }>;
  vulnerableVersions: string;
  metadata: {
    exploit: string;
    moduleType: string[];
  };
}

interface NpmAuditResponse {
  actions: Array<{
    action: string;
    resolution: {
      id: number;
      path: string;
      dev: boolean;
      optional: boolean;
      bundled: boolean;
    };
    resolvable: boolean;
  }>;
  advisories: Record<string, NpmAuditAdvisory>;
}

export class NpmAuditAdapter {
  private baseUrl = 'https://registry.npmjs.org';
  private token?: string;

  constructor() {
    this.token = config.externalApis.npmAuditApiKey;
  }

  async fetchAdvisories(): Promise<NpmAuditAdvisory[]> {
    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };

      if (this.token) {
        headers.Authorization = `Bearer ${this.token}`;
      }

      const response = await fetch(`${this.baseUrl}/-/npm/vulnerability/lookup`, {
        headers,
      });

      if (!response.ok) {
        throw new Error(`npm audit API error: ${response.status}`);
      }

      const data = await response.json() as NpmAuditResponse;
      return Object.values(data.advisories || {});
    } catch (error) {
      logger.error('Failed to fetch npm advisories', { error });
      throw error;
    }
  }

  async normalize(advisories: NpmAuditAdvisory[]): Promise<NormalizedVulnerability[]> {
    return advisories.map(adv => {
      const severityMapping = normalizeSeverity(adv.severity, 'npm');
      const cveId = extractCveId(adv.references.join(' '));

      return {
        source: 'npm' as Ecosystem,
        externalId: adv.id,
        cveId,
        title: adv.title || adv.overview?.substring(0, 200) || 'npm Advisory',
        description: adv.overview || adv.title || '',
        severityNormalized: severityMapping.normalized,
        severityOriginal: severityMapping.original,
        publishedAt: new Date(),
        affectedPackages: [{
          ecosystem: 'npm' as Ecosystem,
          packageName: adv.metadata?.moduleType?.[0] || 'unknown',
          affectedVersionRange: adv.vulnerableVersions || '*',
          fixedVersion: adv.fixedIn?.[0] || null,
        }],
        references: adv.references,
        remediation: adv.fixedIn?.length
          ? { fixAvailable: true, fixedVersion: adv.fixedIn[0] }
          : { fixAvailable: false },
      };
    });
  }

  async ingest(): Promise<{ new: number; updated: number; failed: number }> {
    logger.info('Starting npm Advisory ingestion');
    const stats = { new: 0, updated: 0, failed: 0 };

    try {
      const advisories = await this.fetchAdvisories();
      const normalized = deduplicateVulnerabilities(await this.normalize(advisories));
      const startTime = new Date();

      for (const vuln of normalized) {
        try {
          const riskScore = calculateRiskScore(vuln);
          const created = await createVulnerability({
            ...vuln,
            updatedAt: new Date(),
            status: 'active',
            riskScore,
            riskForecast: null,
          });

          if (created) {
            stats.new++;
          }
        } catch (error) {
          stats.failed++;
          logger.error('Failed to ingest npm vulnerability', { externalId: vuln.externalId, error });
        }
      }

      await this.logIngestion('npm', stats.new, stats.updated, stats.failed, startTime);
      logger.info('npm Advisory ingestion completed', stats);
      return stats;
    } catch (error) {
      logger.error('npm Advisory ingestion failed', { error });
      throw error;
    }
  }

  private async logIngestion(
    source: string,
    newCount: number,
    updatedCount: number,
    failedCount: number,
    startedAt: Date
  ): Promise<void> {
    await query(
      `INSERT INTO ingestion_log (source, items_fetched, items_new, items_updated, items_failed, started_at, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
      [source, newCount + updatedCount + failedCount, newCount, updatedCount, failedCount, startedAt]
    );
  }
}

export const npmAdapter = new NpmAuditAdapter();
