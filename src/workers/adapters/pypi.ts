import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { normalizeSeverity, extractCveId, deduplicateVulnerabilities, calculateRiskScore } from '../../services/normalizer.js';
import { createVulnerability } from '../../services/vulnerability.js';
import { NormalizedVulnerability, Ecosystem } from '../../types/index.js';
import { query } from '../../db/pool.js';

interface PyPIAdvisory {
  id: string;
  datepublished: string;
  aliases: string[];
  severity: string;
  summary: string;
  details: string;
  fixed: string[];
  links: Array<{
    rel: string;
    href: string;
  }>;
  vulnerable_versions: string;
  patched_versions: string;
}

export class PyPIAdapter {
  private baseUrl = 'https://pypi.org/advisories';

  async fetchAdvisories(): Promise<PyPIAdvisory[]> {
    try {
      const response = await fetch(this.baseUrl, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`PyPI API error: ${response.status}`);
      }

      const data = await response.json() as { advisories: PyPIAdvisory[] };
      return data.advisories || [];
    } catch (error) {
      logger.error('Failed to fetch PyPI advisories', { error });
      throw error;
    }
  }

  async normalize(advisories: PyPIAdvisory[]): Promise<NormalizedVulnerability[]> {
    return advisories.map(adv => {
      const severityMapping = normalizeSeverity(adv.severity, 'pypi');
      const cveId = extractCveId(adv.aliases?.join(' ') || '');

      return {
        source: 'pypi' as Ecosystem,
        externalId: adv.id,
        cveId,
        title: adv.summary?.substring(0, 200) || 'PyPI Advisory',
        description: adv.details || adv.summary || '',
        severityNormalized: severityMapping.normalized,
        severityOriginal: severityMapping.original,
        publishedAt: new Date(adv.datepublished),
        affectedPackages: [{
          ecosystem: 'pypi' as Ecosystem,
          packageName: 'unknown',
          affectedVersionRange: adv.vulnerable_versions || '*',
          fixedVersion: adv.patched_versions || null,
        }],
        references: adv.links?.map(l => l.href) || [],
        remediation: adv.patched_versions
          ? { fixAvailable: true, fixedVersion: adv.patched_versions }
          : { fixAvailable: false },
      };
    });
  }

  async ingest(): Promise<{ new: number; updated: number; failed: number }> {
    logger.info('Starting PyPI Advisory ingestion');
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
          logger.error('Failed to ingest PyPI vulnerability', { externalId: vuln.externalId, error });
        }
      }

      await this.logIngestion('pypi', stats.new, stats.updated, stats.failed, startTime);
      logger.info('PyPI Advisory ingestion completed', stats);
      return stats;
    } catch (error) {
      logger.error('PyPI Advisory ingestion failed', { error });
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

export const pypiAdapter = new PyPIAdapter();
