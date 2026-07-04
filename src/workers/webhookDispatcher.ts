// @ts-nocheck
import { Queue, Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';
import { redis } from '../utils/redis.js';
import { getSubscriptionsMatchingVulnerability, createAlert, updateAlertStatus } from '../services/webhook.js';
import { getVulnerabilityById } from '../services/vulnerability.js';
import { WebhookPayload, Vulnerability } from '../types/index.js';

const connection = new Redis(config.redis.url, {
  maxRetriesPerRequest: null,
});

export const webhookQueue = new Queue('webhook-delivery', {
  connection,
  defaultJobOptions: {
    attempts: config.webhook.maxRetries,
    backoff: {
      type: 'exponential',
      delay: config.webhook.retryDelayMs,
    },
    removeOnComplete: { count: 500 },
    removeOnFail: { count: 1000 },
  },
});

interface WebhookDeliveryJobData {
  alertId: string;
  webhookSubscriptionId: string;
  vulnerabilityId: string;
  targetUrl: string;
  event: 'vulnerability.new' | 'vulnerability.resolved' | 'vulnerability.updated';
}

async function deliverWebhook(
  targetUrl: string,
  payload: WebhookPayload
): Promise<{ success: boolean; statusCode?: number; error?: string }> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);

    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VulnMosaic-Event': payload.event,
        'X-VulnMosaic-Timestamp': payload.timestamp,
        'X-VulnMosaic-Alert-Id': payload.alertId,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (response.ok) {
      return { success: true, statusCode: response.status };
    } else {
      return { success: false, statusCode: response.status, error: `HTTP ${response.status}` };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return { success: false, error: message };
  }
}

async function processWebhookJob(job: Job<WebhookDeliveryJobData>): Promise<void> {
  const { alertId, targetUrl, vulnerabilityId, event } = job.data;

  logger.info(`Processing webhook delivery`, { alertId, targetUrl, vulnerabilityId });

  const vulnerability = await getVulnerabilityById(vulnerabilityId);
  if (!vulnerability) {
    logger.error('Vulnerability not found for webhook', { vulnerabilityId, alertId });
    throw new Error('Vulnerability not found');
  }

  const payload: WebhookPayload = {
    event,
    timestamp: new Date().toISOString(),
    vulnerability,
    alertId,
  };

  const result = await deliverWebhook(targetUrl, payload);

  if (result.success) {
    await updateAlertStatus(alertId, 'delivered', new Date());
    logger.info('Webhook delivered successfully', { alertId, targetUrl });
  } else {
    const currentAttempt = job.attemptsMade + 1;
    if (currentAttempt >= config.webhook.maxRetries) {
      await updateAlertStatus(alertId, 'failed');
      logger.error('Webhook delivery failed permanently', { alertId, targetUrl, error: result.error });
    } else {
      await updateAlertStatus(alertId, 'pending');
      logger.warn('Webhook delivery failed, will retry', { alertId, targetUrl, error: result.error, attempt: currentAttempt });
    }
    throw new Error(`Webhook delivery failed: ${result.error}`);
  }
}

export const webhookWorker = new Worker<WebhookDeliveryJobData>(
  'webhook-delivery',
  processWebhookJob,
  {
    connection,
    concurrency: 5,
  }
);

webhookWorker.on('completed', (job) => {
  logger.debug(`Webhook job ${job.id} completed`);
});

webhookWorker.on('failed', (job, error) => {
  logger.error(`Webhook job ${job?.id} failed`, { error: error.message });
});

export async function triggerWebhooks(
  vulnerability: Vulnerability,
  event: 'vulnerability.new' | 'vulnerability.resolved' | 'vulnerability.updated'
): Promise<void> {
  const subscriptions = await getSubscriptionsMatchingVulnerability(vulnerability);

  logger.info(`Triggering webhooks for vulnerability`, {
    vulnerabilityId: vulnerability.id,
    event,
    subscriptionCount: subscriptions.length,
  });

  for (const subscription of subscriptions) {
    const alert = await createAlert(subscription.id, vulnerability.id);

    await webhookQueue.add(
      'deliver',
      {
        alertId: alert.id,
        webhookSubscriptionId: subscription.id,
        vulnerabilityId: vulnerability.id,
        targetUrl: subscription.targetUrl,
        event,
      },
      {
        jobId: `webhook-${alert.id}`,
      }
    );
  }
}

export async function closeWebhookWorker(): Promise<void> {
  await webhookWorker.close();
  await connection.quit();
  logger.info('Webhook worker closed');
}
