import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { normalizeSeverity, extractCveId, deduplicateVulnerabilities, calculateRiskScore } from '../../services/normalizer.js';
import { createVulnerability } from '../../services/vulnerability.js';
import { NormalizedVulnerability, Ecosystem } from '../../types/index.js';
import { query } from '../../db/pool.js';

interface NVDVulnerability {
  cve: {
    id: string;
    descriptions: Array<{ lang: string; value: string }>;
    published: string;
    lastModified: string;
    metrics?: {
      cvssMetricV31?: Array<{ cvssData: { baseScore: number; baseSeverity: string } }>;
      cvssMetricV2?: Array<{ cvssData: { baseScore: number } }>;
    };
    references?: Array<{ url: string }>;
    configurations?: Array<{
      nodes: Array<{
        cpeMatch: Array<{
          criteria: string;
          vulnerable: boolean;
        }>;
      }>;
    }>;
  };
}

export class NVDAdapter {
  private baseUrl = 'https://services.nvd.nist.gov/rest/json/cves/2.0';

  async fetchAdvisories(cveId?: string, limit = 100): Promise<NVDVulnerability[]> {
    try {
      const params = new URLSearchParams({
        resultsPerPage: limit.toString(),
      });

      if (cveId) {
        params.append('cveId', cveId);
      }

      const response = await fetch(`${this.baseUrl}?${params}`, {
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`NVD API error: ${response.status}`);
      }

      const data = await response.json() as { vulnerabilities: NVDVulnerability[] };
      return data.vulnerabilities || [];
    } catch (error) {
      logger.error('Failed to fetch NVD advisories', { error });
      throw error;
    }
  }

  async normalize(advisories: NVDVulnerability[]): Promise<NormalizedVulnerability[]> {
    return advisories.map(adv => {
      const cve = adv.cve;
      const description = cve.descriptions?.find(d => d.lang === 'en')?.value || cve.descriptions?.[0]?.value || '';

      let severityScore: number | string = 'unknown';
      let severityOriginal = 'unknown';

      if (cve.metrics?.cvssMetricV31?.[0]) {
        severityScore = cve.metrics.cvssMetricV31[0].cvssData.baseScore;
        severityOriginal = cve.metrics.cvssMetricV31[0].cvssData.baseSeverity.toLowerCase();
      } else if (cve.metrics?.cvssMetricV2?.[0]) {
        severityScore = cve.metrics.cvssMetricV2[0].cvssData.baseScore;
        severityOriginal = severityScore >= 9 ? 'critical' : severityScore >= 7 ? 'high' : severityScore >= 4 ? 'medium' : 'low';
      }

      const severityMapping = normalizeSeverity(severityScore, 'nvd');

      const references = cve.references?.map(r => r.url) || [];

      let packageName = 'unknown';
      let versionRange = '*';

      if (cve.configurations?.[0]?.nodes?.[0]?.cpeMatch?.[0]) {
        const cpe = cve.configurations[0].nodes[0].cpeMatch[0].criteria;
        const parts = cpe.split(':');
        if (parts.length > 5) {
          packageName = parts[5];
        }
      }

      return {
        source: 'nvd' as Ecosystem,
        externalId: cve.id,
        cveId: cve.id,
        title: cve.id,
        description,
        severityNormalized: severityMapping.normalized,
        severityOriginal: severityMapping.original,
        publishedAt: new Date(cve.published),
        affectedPackages: [{
          ecosystem: 'nvd' as Ecosystem,
          packageName,
          affectedVersionRange: versionRange,
          fixedVersion: null,
        }],
        references,
        remediation: { fixAvailable: false },
      };
    });
  }

  async ingest(): Promise<{ new: number; updated: number; failed: number }> {
    logger.info('Starting NVD Advisory ingestion');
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
          logger.error('Failed to ingest NVD vulnerability', { externalId: vuln.externalId, error });
        }
      }

      await this.logIngestion('nvd', stats.new, stats.updated, stats.failed, startTime);
      logger.info('NVD Advisory ingestion completed', stats);
      return stats;
    } catch (error) {
      logger.error('NVD Advisory ingestion failed', { error });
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

export const nvdAdapter = new NVDAdapter();
