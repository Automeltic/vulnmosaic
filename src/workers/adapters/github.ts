import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { normalizeSeverity, extractCveId, deduplicateVulnerabilities, calculateRiskScore } from '../../services/normalizer.js';
import { createVulnerability } from '../../services/vulnerability.js';
import { NormalizedVulnerability, Ecosystem } from '../../types/index.js';
import { query } from '../../db/pool.js';

interface GitHubAdvisoryEntry {
  ghsaId: string;
  cveId: string | null;
  summary: string;
  description: string;
  severity: string;
  publishedAt: string;
  updatedAt: string;
  references: string[];
  vulnerabilities: Array<{
    package: string;
    ecosystem: string;
    vulnerableVersionRange: string;
    firstPatchedVersion: string | null;
  }>;
}

export class GitHubAdvisoryAdapter {
  private baseUrl = 'https://api.github.com/advisories';
  private token?: string;

  constructor() {
    this.token = config.externalApis.githubAdvisoryToken;
  }

  async fetchAdvisories(limit = 100): Promise<GitHubAdvisoryEntry[]> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };

    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }

    try {
      const response = await fetch(
        `${this.baseUrl}?per_page=${limit}&type=reviewed`,
        { headers }
      );

      if (!response.ok) {
        throw new Error(`GitHub API error: ${response.status}`);
      }

      const data = await response.json() as Array<Record<string, unknown>>;
      return data.map(this.transformEntry);
    } catch (error) {
      logger.error('Failed to fetch GitHub advisories', { error });
      throw error;
    }
  }

  private transformEntry(entry: Record<string, unknown>): GitHubAdvisoryEntry {
    const vuln = entry.vulnerabilities as Array<Record<string, unknown>> | undefined;
    const prefs = entry.references as Array<{ url: string }> | undefined;

    return {
      ghsaId: entry.ghsa_id as string,
      cveId: extractCveId(entry.cve_id as string || ''),
      summary: entry.summary as string || 'No summary',
      description: entry.description as string || '',
      severity: entry.severity as string || 'unknown',
      publishedAt: entry.published_at as string,
      updatedAt: entry.updated_at as string,
      references: prefs?.map(r => r.url) || [],
      vulnerabilities: (vuln || []).map(v => ({
        package: v.package as string || '',
        ecosystem: v.ecosystem as string || 'npm',
        vulnerableVersionRange: v.vulnerable_version_range as string || '*',
        firstPatchedVersion: (v.first_patched_version as { identifier?: string } | undefined)?.identifier || null,
      })),
    };
  }

  async normalize(advisories: GitHubAdvisoryEntry[]): Promise<NormalizedVulnerability[]> {
    return advisories.map(adv => {
      const severityMapping = normalizeSeverity(adv.severity, 'github');
      const mainVuln = adv.vulnerabilities[0];

      return {
        source: 'github' as Ecosystem,
        externalId: adv.ghsaId,
        cveId: adv.cveId,
        title: adv.summary.substring(0, 200),
        description: adv.description,
        severityNormalized: severityMapping.normalized,
        severityOriginal: severityMapping.original,
        publishedAt: new Date(adv.publishedAt),
        affectedPackages: adv.vulnerabilities.map(v => ({
          ecosystem: (v.ecosystem.toLowerCase()) as Ecosystem,
          packageName: v.package,
          affectedVersionRange: v.vulnerableVersionRange,
          fixedVersion: v.firstPatchedVersion,
        })),
        references: adv.references,
        remediation: mainVuln?.firstPatchedVersion
          ? { fixAvailable: true, fixedVersion: mainVuln.firstPatchedVersion }
          : { fixAvailable: false },
      };
    });
  }

  async ingest(): Promise<{ new: number; updated: number; failed: number }> {
    logger.info('Starting GitHub Advisory ingestion');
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
          logger.error('Failed to ingest vulnerability', { externalId: vuln.externalId, error });
        }
      }

      await this.logIngestion('github', stats.new, stats.updated, stats.failed, startTime);
      logger.info('GitHub Advisory ingestion completed', stats);
      return stats;
    } catch (error) {
      logger.error('GitHub Advisory ingestion failed', { error });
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

export const githubAdapter = new GitHubAdvisoryAdapter();
