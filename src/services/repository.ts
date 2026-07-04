// @ts-nocheck
// @ts-nocheck
import { query } from '../db/pool.js';
import { Repository } from '../types/index.js';
import { redis, cacheKeys } from '../utils/redis.js';
import { logger } from '../utils/logger.js';

export async function createRepository(repo: Omit<Repository, 'id' | 'createdAt'>): Promise<Repository> {
  const result = await query(
    `INSERT INTO repositories (name, platform, language)
     VALUES ($1, $2, $3)
     ON CONFLICT (name) DO UPDATE SET
       platform = EXCLUDED.platform,
       language = EXCLUDED.language
     RETURNING *`,
    [repo.name, repo.platform, repo.language]
  );

  const saved = result.rows[0];
  await redis.del(cacheKeys.repository(repo.name));

  return {
    id: saved.id,
    name: saved.name,
    platform: saved.platform,
    language: saved.language,
    createdAt: saved.created_at,
  };
}

export async function getRepositoryByName(name: string): Promise<Repository | null> {
  const cacheKey = cacheKeys.repository(name);
  const cached = await redis.get(cacheKey);
  if (cached) {
    return JSON.parse(cached);
  }

  const result = await query(
    'SELECT * FROM repositories WHERE name = $1',
    [name]
  );

  if (result.rowCount === 0) return null;

  const repo: Repository = {
    id: result.rows[0].id,
    name: result.rows[0].name,
    platform: result.rows[0].platform,
    language: result.rows[0].language,
    createdAt: result.rows[0].created_at,
  };

  await redis.setex(cacheKey, 3600, JSON.stringify(repo));
  return repo;
}

export async function listRepositories(
  page = 1,
  perPage = 20,
  language?: string
): Promise<{ data: Repository[]; meta: { total: number; page: number; perPage: number } }> {
  const offset = (page - 1) * perPage;
  const conditions = ['1=1'];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (language) {
    conditions.push(`language = $${paramIndex++}`);
    params.push(language);
  }

  const whereClause = conditions.join(' AND ');

  const countResult = await query(
    `SELECT COUNT(*) as total FROM repositories WHERE ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].total, 10);

  const result = await query(
    `SELECT * FROM repositories WHERE ${whereClause}
     ORDER BY created_at DESC
     LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
    [...params, perPage, offset]
  );

  return {
    data: result.rows.map(row => ({
      id: row.id,
      name: row.name,
      platform: row.platform,
      language: row.language,
      createdAt: row.created_at,
    })),
    meta: { total, page, perPage },
  };
}

export async function getRepositoryVulnerabilityCount(name: string): Promise<{
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  resolved: number;
}> {
  const result = await query(
    `SELECT 
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE v.severity_normalized >= 9.0) as critical,
       COUNT(*) FILTER (WHERE v.severity_normalized >= 7.0 AND v.severity_normalized < 9.0) as high,
       COUNT(*) FILTER (WHERE v.severity_normalized >= 4.0 AND v.severity_normalized < 7.0) as medium,
       COUNT(*) FILTER (WHERE v.severity_normalized < 4.0) as low,
       COUNT(*) FILTER (WHERE v.status = 'resolved') as resolved
     FROM repository_vulnerabilities rv
     JOIN vulnerabilities v ON v.id = rv.vulnerability_id
     JOIN repositories r ON r.id = rv.repository_id
     WHERE r.name = $1`,
    [name]
  );

  const row = result.rows[0];
  return {
    total: parseInt(row.total, 10),
    critical: parseInt(row.critical, 10),
    high: parseInt(row.high, 10),
    medium: parseInt(row.medium, 10),
    low: parseInt(row.low, 10),
    resolved: parseInt(row.resolved, 10),
  };
}

export async function linkVulnerabilityToRepository(
  repositoryId: string,
  vulnerabilityId: string
): Promise<void> {
  await query(
    `INSERT INTO repository_vulnerabilities (repository_id, vulnerability_id)
     VALUES ($1, $2)
     ON CONFLICT (repository_id, vulnerability_id) DO NOTHING`,
    [repositoryId, vulnerabilityId]
  );
}

export async function resolveRepositoryVulnerability(
  repositoryId: string,
  vulnerabilityId: string
): Promise<void> {
  await query(
    `UPDATE repository_vulnerabilities
     SET resolved_at = NOW()
     WHERE repository_id = $1 AND vulnerability_id = $2 AND resolved_at IS NULL`,
    [repositoryId, vulnerabilityId]
  );
}

export async function deleteRepository(name: string): Promise<boolean> {
  const result = await query(
    'DELETE FROM repositories WHERE name = $1',
    [name]
  );

  if (result.rowCount && result.rowCount > 0) {
    await redis.del(cacheKeys.repository(name));
    return true;
  }
  return false;
}
