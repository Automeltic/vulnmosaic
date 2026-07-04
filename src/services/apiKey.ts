// @ts-nocheck
// @ts-nocheck
import { query, transaction } from '../db/pool.js';
import { ApiKey } from '../types/index.js';
import { generateApiKey, hashApiKey, verifyApiKey } from '../utils/apiKey.js';
import { redis } from '../utils/redis.js';
import { logger } from '../utils/logger.js';

export interface CreateApiKeyInput {
  label: string;
  scopes?: string[];
  repos?: string[];
}

export interface ApiKeyWithKey extends ApiKey {
  key: string;
}

export async function createApiKey(input: CreateApiKeyInput): Promise<ApiKeyWithKey> {
  const key = generateApiKey();
  const keyHash = hashApiKey(key);

  const result = await query(
    `INSERT INTO api_keys (key_hash, label, scopes, repos)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [keyHash, input.label, JSON.stringify(input.scopes || ['repos:read']), JSON.stringify(input.repos || [])]
  );

  const apiKey: ApiKeyWithKey = {
    id: result.rows[0].id,
    keyHash: result.rows[0].key_hash,
    label: result.rows[0].label,
    scopes: result.rows[0].scopes,
    repos: result.rows[0].repos,
    createdAt: result.rows[0].created_at,
    key,
  };

  logger.info('API key created', { id: apiKey.id, label: apiKey.label });
  return apiKey;
}

export async function getApiKeyById(id: string): Promise<ApiKey | null> {
  const result = await query(
    'SELECT * FROM api_keys WHERE id = $1',
    [id]
  );

  if (result.rowCount === 0) return null;

  return {
    id: result.rows[0].id,
    keyHash: result.rows[0].key_hash,
    label: result.rows[0].label,
    scopes: result.rows[0].scopes,
    repos: result.rows[0].repos,
    createdAt: result.rows[0].created_at,
  };
}

export async function getApiKeyByHash(keyHash: string): Promise<ApiKey | null> {
  const result = await query(
    'SELECT * FROM api_keys WHERE key_hash = $1',
    [keyHash]
  );

  if (result.rowCount === 0) return null;

  return {
    id: result.rows[0].id,
    keyHash: result.rows[0].key_hash,
    label: result.rows[0].label,
    scopes: result.rows[0].scopes,
    repos: result.rows[0].repos,
    createdAt: result.rows[0].created_at,
  };
}

export async function validateApiKey(key: string): Promise<ApiKey | null> {
  const keyHash = hashApiKey(key);
  return getApiKeyByHash(keyHash);
}

export async function listApiKeys(): Promise<ApiKey[]> {
  const result = await query(
    'SELECT * FROM api_keys ORDER BY created_at DESC'
  );

  return result.rows.map(row => ({
    id: row.id,
    keyHash: row.key_hash,
    label: row.label,
    scopes: row.scopes,
    repos: row.repos,
    createdAt: row.created_at,
  }));
}

export async function deleteApiKey(id: string): Promise<boolean> {
  const result = await query(
    'DELETE FROM api_keys WHERE id = $1',
    [id]
  );

  if (result.rowCount && result.rowCount > 0) {
    logger.info('API key deleted', { id });
    return true;
  }
  return false;
}

export async function hasScope(apiKey: ApiKey, scope: string): Promise<boolean> {
  return apiKey.scopes.includes(scope) || apiKey.scopes.includes('*');
}

export async function hasRepoAccess(apiKey: ApiKey, repo: string): Promise<boolean> {
  if (apiKey.repos.length === 0) return true;
  return apiKey.repos.includes(repo);
}
