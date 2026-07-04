// @ts-nocheck
// @ts-nocheck
import { query } from '../db/pool.js';
import { TrendData, TopAffectedRepo, RiskSummary } from '../types/index.js';

export async function getVulnerabilityTrends(
  from: Date,
  to: Date,
  granularity: 'day' | 'week' | 'month' = 'day'
): Promise<TrendData[]> {
  const intervalFormat = granularity === 'day' ? 'YYYY-MM-DD' :
    granularity === 'week' ? 'IYYY-IW' : 'YYYY-MM';

  const result = await query(
    `SELECT 
       to_char(v.published_at, $1) as date,
       COUNT(*) FILTER (WHERE v.status = 'active') as new_count,
       COUNT(*) FILTER (WHERE v.status = 'resolved') as resolved_count,
       COUNT(*) FILTER (WHERE v.severity_normalized >= 9.0) as critical_count
     FROM vulnerabilities v
     WHERE v.published_at >= $2 AND v.published_at <= $3
     GROUP BY to_char(v.published_at, $1)
     ORDER BY date`,
    [intervalFormat, from, to]
  );

  return result.rows.map((row: any) => ({
    date: String(row.date),
    new: parseInt(row.new_count, 10),
    resolved: parseInt(row.resolved_count, 10),
    critical: parseInt(row.critical_count, 10),
  }));
}

export async function getTopAffectedRepositories(
  limit = 10,
  from?: Date,
  to?: Date
): Promise<TopAffectedRepo[]> {
  let queryText = `
    SELECT 
      r.name as repository,
      COUNT(rv.vulnerability_id) as count,
      COUNT(rv.vulnerability_id) FILTER (WHERE v.severity_normalized >= 9.0) as critical
    FROM repository_vulnerabilities rv
    JOIN repositories r ON r.id = rv.repository_id
    JOIN vulnerabilities v ON v.id = rv.vulnerability_id
  `;

  const params: unknown[] = [];
  let paramIndex = 1;

  if (from || to) {
    const conditions: string[] = [];
    if (from) {
      conditions.push(`rv.detected_at >= $${paramIndex++}`);
      params.push(from);
    }
    if (to) {
      conditions.push(`rv.detected_at <= $${paramIndex++}`);
      params.push(to);
    }
    queryText += ` WHERE ${conditions.join(' AND ')}`;
  }

  queryText += `
    GROUP BY r.name
    ORDER BY count DESC
    LIMIT $${paramIndex}
  `;
  params.push(limit);

  const result = await query(queryText, params);

  return result.rows.map((row: any) => ({
    repository: String(row.repository),
    count: parseInt(row.count, 10),
    critical: parseInt(row.critical, 10),
  }));
}

export async function getRiskSummary(from?: Date, to?: Date): Promise<RiskSummary> {
  let queryText = `
    SELECT 
      COALESCE(AVG(v.severity_normalized), 0) as avg_risk_score,
      COUNT(*) FILTER (WHERE v.severity_normalized >= 7.0 AND v.status = 'active') as high_risk_count,
      COUNT(*) FILTER (WHERE v.severity_normalized >= 9.0 AND v.status = 'active') as critical_count,
      COUNT(*) FILTER (WHERE v.status = 'active') as total_active
    FROM vulnerabilities v
  `;

  const params: unknown[] = [];
  let paramIndex = 1;

  if (from || to) {
    const conditions: string[] = [];
    if (from) {
      conditions.push(`v.published_at >= $${paramIndex++}`);
      params.push(from);
    }
    if (to) {
      conditions.push(`v.published_at <= $${paramIndex++}`);
      params.push(to);
    }
    queryText += ` WHERE ${conditions.join(' AND ')}`;
  }

  const result = await query(queryText, params);
  const row: any = result.rows[0];

  return {
    avgRiskScore: parseFloat(row.avg_risk_score) || 0,
    highRiskCount: parseInt(row.high_risk_count, 10),
    criticalCount: parseInt(row.critical_count, 10),
    totalActive: parseInt(row.total_active, 10),
  };
}

export async function getSeverityDistribution(
  from?: Date,
  to?: Date
): Promise<{ severity: string; count: number }[]> {
  let queryText = `
    SELECT 
      CASE 
        WHEN severity_normalized >= 9.0 THEN 'critical'
        WHEN severity_normalized >= 7.0 THEN 'high'
        WHEN severity_normalized >= 4.0 THEN 'medium'
        ELSE 'low'
      END as severity,
      COUNT(*) as count
    FROM vulnerabilities v
  `;

  const params: unknown[] = [];
  let paramIndex = 1;

  if (from || to) {
    const conditions: string[] = [];
    if (from) {
      conditions.push(`v.published_at >= $${paramIndex++}`);
      params.push(from);
    }
    if (to) {
      conditions.push(`v.published_at <= $${paramIndex++}`);
      params.push(to);
    }
    queryText += ` WHERE ${conditions.join(' AND ')}`;
  }

  queryText += ' GROUP BY severity ORDER BY count DESC';

  const result = await query(queryText, params);

  return result.rows.map((row: any) => ({
    severity: String(row.severity),
    count: parseInt(row.count, 10),
  }));
}

export async function getEcosystemDistribution(
  from?: Date,
  to?: Date
): Promise<{ ecosystem: string; count: number }[]> {
  let queryText = `
    SELECT 
      ap.ecosystem,
      COUNT(DISTINCT v.id) as count
    FROM vulnerabilities v
    JOIN affected_packages ap ON ap.vulnerability_id = v.id
  `;

  const params: unknown[] = [];
  let paramIndex = 1;

  if (from || to) {
    queryText += ` WHERE v.published_at >= $${paramIndex++} AND v.published_at <= $${paramIndex++}`;
    params.push(from, to);
  }

  queryText += ' GROUP BY ap.ecosystem ORDER BY count DESC';

  const result = await query(queryText, params);

  return result.rows.map((row: any) => ({
    ecosystem: String(row.ecosystem),
    count: parseInt(row.count, 10),
  }));
}
