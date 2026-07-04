// @ts-nocheck
import { query } from '../db/pool.js';
import { Vulnerability, RiskForecast } from '../types/index.js';
import { logger } from '../utils/logger.js';
import { redis } from '../utils/redis.js';

export interface RiskPrediction {
  vulnerabilityId: string;
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  forecast: RiskForecast;
  factors: {
    name: string;
    value: number;
    weight: number;
  }[];
}

interface VulnerabilityFeatures {
  severity: number;
  ageInDays: number;
  referenceCount: number;
  exploitMaturity: number;
  ecosystemPopularity: number;
  hasFix: boolean;
}

const ECOSYSTEM_POPULARITY: Record<string, number> = {
  npm: 0.9,
  pypi: 0.8,
  github: 0.7,
  nvd: 0.6,
};

export async function calculateRiskScore(vulnerability: Vulnerability): Promise<number> {
  const features = await extractFeatures(vulnerability);
  const rawScore = computeRawScore(features);
  return Math.min(Math.max(rawScore, 0), 10);
}

async function extractFeatures(vulnerability: Vulnerability): Promise<VulnerabilityFeatures> {
  const ageInDays = Math.max(
    0,
    (Date.now() - new Date(vulnerability.publishedAt).getTime()) / (1000 * 60 * 60 * 24)
  );

  const refResult = await query(
    `SELECT COUNT(*) as count FROM (
      SELECT jsonb_array_elements_text(references) as ref FROM vulnerabilities WHERE id = $1
    ) refs`,
    [vulnerability.id]
  );
  const referenceCount = parseInt(refResult.rows[0]?.count || '0', 10);

  let exploitMaturity = 0.2;
  const desc = vulnerability.description.toLowerCase();
  if (desc.includes('proof of concept') || desc.includes('poc')) {
    exploitMaturity = 0.7;
  }
  if (desc.includes('actively exploited') || desc.includes('in the wild')) {
    exploitMaturity = 1.0;
  }

  const ecosystemPopularity = ECOSYSTEM_POPULARITY[vulnerability.source] || 0.5;

  const pkgResult = await query(
    `SELECT fixed_version FROM affected_packages WHERE vulnerability_id = $1 LIMIT 1`,
    [vulnerability.id]
  );
  const hasFix = pkgResult.rows[0]?.fixed_version != null;

  return {
    severity: vulnerability.severityNormalized,
    ageInDays,
    referenceCount: Math.min(referenceCount, 10),
    exploitMaturity,
    ecosystemPopularity,
    hasFix,
  };
}

function computeRawScore(features: VulnerabilityFeatures): number {
  let score = 0;

  score += features.severity * 0.4;

  if (features.ageInDays < 30) {
    score += 1.5;
  } else if (features.ageInDays < 90) {
    score += 1.0;
  } else if (features.ageInDays < 180) {
    score += 0.5;
  }

  score += Math.min(features.referenceCount * 0.1, 0.5);

  score += features.exploitMaturity * 2.0;

  score += features.ecosystemPopularity * 0.5;

  if (features.hasFix) {
    score *= 0.7;
  }

  return score;
}

export async function predictRiskForecast(
  vulnerabilityId: string
): Promise<RiskPrediction | null> {
  const result = await query('SELECT * FROM vulnerabilities WHERE id = $1', [vulnerabilityId]);

  if (result.rowCount === 0) return null;

  const row = result.rows[0] as any;
  const vulnerability: Vulnerability = {
    id: row.id,
    source: row.source,
    externalId: row.external_id,
    cveId: row.cve_id,
    title: row.title,
    description: row.description,
    severityNormalized: parseFloat(row.severity_normalized),
    severityOriginal: row.severity_original,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    status: row.status,
    riskScore: row.risk_score ? parseFloat(row.risk_score) : null,
    riskForecast: row.risk_forecast,
    createdAt: row.created_at,
  };

  const features = await extractFeatures(vulnerability);
  const riskScore = await calculateRiskScore(vulnerability);

  let riskLevel: 'low' | 'medium' | 'high' | 'critical';
  if (riskScore >= 9.0) riskLevel = 'critical';
  else if (riskScore >= 7.0) riskLevel = 'high';
  else if (riskScore >= 4.0) riskLevel = 'medium';
  else riskLevel = 'low';

  const now = new Date();
  const windowStart = new Date(now);
  const windowEnd = new Date(now);

  if (riskScore >= 7.0) {
    windowEnd.setDate(windowEnd.getDate() + 7);
  } else if (riskScore >= 4.0) {
    windowEnd.setDate(windowEnd.getDate() + 14);
  } else {
    windowEnd.setDate(windowEnd.getDate() + 30);
  }

  const confidence = Math.min(
    0.5 + (features.exploitMaturity * 0.3) + (features.referenceCount * 0.02),
    0.95
  );

  const forecast: RiskForecast = {
    windowStart,
    windowEnd,
    confidence,
  };

  const factors = [
    { name: 'severity', value: features.severity, weight: 0.4 },
    { name: 'age', value: features.ageInDays, weight: 0.15 },
    { name: 'references', value: features.referenceCount, weight: 0.1 },
    { name: 'exploitMaturity', value: features.exploitMaturity, weight: 0.25 },
    { name: 'ecosystem', value: features.ecosystemPopularity, weight: 0.1 },
    { name: 'hasFix', value: features.hasFix ? 1 : 0, weight: -0.2 },
  ];

  await query(
    `UPDATE vulnerabilities SET risk_score = $1, risk_forecast = $2 WHERE id = $3`,
    [riskScore, JSON.stringify(forecast), vulnerabilityId]
  );

  await redis.del(`vuln:${vulnerabilityId}`);

  return {
    vulnerabilityId,
    riskScore,
    riskLevel,
    forecast,
    factors,
  };
}

export async function getTrendingVulnerabilities(limit = 10): Promise<Vulnerability[]> {
  const result = await query(
    `SELECT v.*,
            COALESCE(
              (SELECT json_agg(json_build_object(
                'id', ap.id,
                'ecosystem', ap.ecosystem,
                'packageName', ap.package_name,
                'affectedVersionRange', ap.affected_version_range,
                'fixedVersion', ap.fixed_version
              )) FROM affected_packages ap WHERE ap.vulnerability_id = v.id),
              '[]'
            ) as affected_packages
     FROM vulnerabilities v
     WHERE v.risk_score IS NOT NULL
     ORDER BY v.risk_score DESC, v.published_at DESC
     LIMIT $1`,
    [limit]
  );

  return result.rows.map((row: any) => ({
    id: row.id,
    source: row.source,
    externalId: row.external_id,
    cveId: row.cve_id,
    title: row.title,
    description: row.description,
    severityNormalized: parseFloat(row.severity_normalized),
    severityOriginal: row.severity_original,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    status: row.status,
    riskScore: row.risk_score ? parseFloat(row.risk_score) : null,
    riskForecast: row.risk_forecast,
    createdAt: row.created_at,
    affectedPackages: row.affected_packages,
  }));
}

export async function batchPredictRiskForecast(vulnerabilityIds: string[]): Promise<void> {
  logger.info(`Batch predicting risk for ${vulnerabilityIds.length} vulnerabilities`);

  for (const id of vulnerabilityIds) {
    try {
      await predictRiskForecast(id);
    } catch (error) {
      logger.error(`Failed to predict risk for ${id}`, { error });
    }
  }
}
