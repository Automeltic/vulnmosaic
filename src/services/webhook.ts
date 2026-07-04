// @ts-nocheck
// @ts-nocheck
import { query, transaction } from '../db/pool.js';
import { WebhookSubscription, WebhookFilters, Alert, Vulnerability } from '../types/index.js';
import { redis } from '../utils/redis.js';
import { logger } from '../utils/logger.js';

export async function createWebhookSubscription(
  apiKeyId: string,
  targetUrl: string,
  filters: WebhookFilters = {}
): Promise<WebhookSubscription> {
  const result = await query(
    `INSERT INTO webhook_subscriptions (api_key_id, target_url, filters)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [apiKeyId, targetUrl, JSON.stringify(filters)]
  );

  const row = result.rows[0];
  logger.info('Webhook subscription created', { id: row.id, targetUrl });

  return {
    id: row.id,
    apiKeyId: row.api_key_id,
    targetUrl: row.target_url,
    filters: row.filters,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export async function getWebhookSubscriptionById(id: string): Promise<WebhookSubscription | null> {
  const result = await query(
    'SELECT * FROM webhook_subscriptions WHERE id = $1',
    [id]
  );

  if (result.rowCount === 0) return null;

  const row = result.rows[0];
  return {
    id: row.id,
    apiKeyId: row.api_key_id,
    targetUrl: row.target_url,
    filters: row.filters,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export async function listWebhookSubscriptionsForApiKey(
  apiKeyId: string
): Promise<WebhookSubscription[]> {
  const result = await query(
    'SELECT * FROM webhook_subscriptions WHERE api_key_id = $1 ORDER BY created_at DESC',
    [apiKeyId]
  );

  return result.rows.map(row => ({
    id: row.id,
    apiKeyId: row.api_key_id,
    targetUrl: row.target_url,
    filters: row.filters,
    isActive: row.is_active,
    createdAt: row.created_at,
  }));
}

export async function updateWebhookSubscription(
  id: string,
  updates: Partial<Pick<WebhookSubscription, 'targetUrl' | 'filters' | 'isActive'>>
): Promise<WebhookSubscription | null> {
  const setClauses: string[] = [];
  const params: unknown[] = [];
  let paramIndex = 1;

  if (updates.targetUrl !== undefined) {
    setClauses.push(`target_url = $${paramIndex++}`);
    params.push(updates.targetUrl);
  }

  if (updates.filters !== undefined) {
    setClauses.push(`filters = $${paramIndex++}`);
    params.push(JSON.stringify(updates.filters));
  }

  if (updates.isActive !== undefined) {
    setClauses.push(`is_active = $${paramIndex++}`);
    params.push(updates.isActive);
  }

  if (setClauses.length === 0) return getWebhookSubscriptionById(id);

  params.push(id);

  const result = await query(
    `UPDATE webhook_subscriptions SET ${setClauses.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
    params
  );

  if (result.rowCount === 0) return null;

  const row = result.rows[0];
  return {
    id: row.id,
    apiKeyId: row.api_key_id,
    targetUrl: row.target_url,
    filters: row.filters,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

export async function deleteWebhookSubscription(id: string): Promise<boolean> {
  const result = await query(
    'DELETE FROM webhook_subscriptions WHERE id = $1',
    [id]
  );

  if (result.rowCount && result.rowCount > 0) {
    logger.info('Webhook subscription deleted', { id });
    return true;
  }
  return false;
}

export async function createAlert(
  webhookSubscriptionId: string,
  vulnerabilityId: string
): Promise<Alert> {
  const result = await query(
    `INSERT INTO alerts (webhook_subscription_id, vulnerability_id)
     VALUES ($1, $2)
     RETURNING *`,
    [webhookSubscriptionId, vulnerabilityId]
  );

  const row = result.rows[0];
  return {
    id: row.id,
    webhookSubscriptionId: row.webhook_subscription_id,
    vulnerabilityId: row.vulnerability_id,
    deliveredAt: row.delivered_at,
    status: row.status,
    retryCount: row.retry_count,
  };
}

export async function getAlertById(id: string): Promise<Alert | null> {
  const result = await query(
    'SELECT * FROM alerts WHERE id = $1',
    [id]
  );

  if (result.rowCount === 0) return null;

  const row = result.rows[0];
  return {
    id: row.id,
    webhookSubscriptionId: row.webhook_subscription_id,
    vulnerabilityId: row.vulnerability_id,
    deliveredAt: row.delivered_at,
    status: row.status,
    retryCount: row.retry_count,
  };
}

export async function listAlertsForSubscription(
  webhookSubscriptionId: string,
  page = 1,
  perPage = 20
): Promise<{ data: Alert[]; meta: { total: number; page: number; perPage: number } }> {
  const offset = (page - 1) * perPage;

  const countResult = await query(
    'SELECT COUNT(*) as total FROM alerts WHERE webhook_subscription_id = $1',
    [webhookSubscriptionId]
  );
  const total = parseInt(countResult.rows[0].total, 10);

  const result = await query(
    `SELECT a.*, v.title as vulnerability_title, v.cve_id
     FROM alerts a
     JOIN vulnerabilities v ON v.id = a.vulnerability_id
     WHERE a.webhook_subscription_id = $1
     ORDER BY a.delivered_at DESC NULLS FIRST
     LIMIT $2 OFFSET $3`,
    [webhookSubscriptionId, perPage, offset]
  );

  return {
    data: result.rows.map(row => ({
      id: row.id,
      webhookSubscriptionId: row.webhook_subscription_id,
      vulnerabilityId: row.vulnerability_id,
      deliveredAt: row.delivered_at,
      status: row.status,
      retryCount: row.retry_count,
    })),
    meta: { total, page, perPage },
  };
}

export async function updateAlertStatus(
  id: string,
  status: 'pending' | 'delivered' | 'failed',
  deliveredAt?: Date
): Promise<Alert | null> {
  const result = await query(
    `UPDATE alerts
     SET status = $1, delivered_at = $2, retry_count = CASE WHEN $1 = 'delivered' THEN retry_count ELSE retry_count + 1 END
     WHERE id = $3
     RETURNING *`,
    [status, deliveredAt || null, id]
  );

  if (result.rowCount === 0) return null;

  const row = result.rows[0];
  return {
    id: row.id,
    webhookSubscriptionId: row.webhook_subscription_id,
    vulnerabilityId: row.vulnerability_id,
    deliveredAt: row.delivered_at,
    status: row.status,
    retryCount: row.retry_count,
  };
}

export async function getSubscriptionsMatchingVulnerability(
  vulnerability: Vulnerability
): Promise<WebhookSubscription[]> {
  const result = await query(
    `SELECT ws.*
     FROM webhook_subscriptions ws
     WHERE ws.is_active = true
       AND (ws.filters->>'severityMin')::float <= $1
       AND (
         ws.filters->>'ecosystems' IS NULL
         OR $2 = ANY(ws.filters->>'ecosystems')
       )
       AND (
         ws.filters->>'statuses' IS NULL
         OR $3 = ANY(ws.filters->>'statuses')
       )`,
    [vulnerability.severityNormalized, vulnerability.source, vulnerability.status]
  );

  return result.rows.map(row => ({
    id: row.id,
    apiKeyId: row.api_key_id,
    targetUrl: row.target_url,
    filters: row.filters,
    isActive: row.is_active,
    createdAt: row.created_at,
  }));
}
