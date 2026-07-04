// @ts-nocheck
import { query, transaction } from './pool.js';
import { logger } from '../utils/logger.js';

const migrations = [
  {
    name: '001_initial_schema',
    up: `
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS "vector";

      CREATE TABLE IF NOT EXISTS vulnerabilities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        source VARCHAR(20) NOT NULL,
        external_id VARCHAR(255) NOT NULL,
        cve_id VARCHAR(20),
        title TEXT NOT NULL,
        description TEXT,
        severity_normalized NUMERIC(4,2) NOT NULL,
        severity_original VARCHAR(20),
        published_at TIMESTAMPTZ NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL,
        status VARCHAR(20) DEFAULT 'active',
        risk_score NUMERIC(4,3),
        risk_forecast JSONB,
        embedding VECTOR(128),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(source, external_id)
      );

      CREATE INDEX IF NOT EXISTS idx_vuln_cve ON vulnerabilities(cve_id) WHERE cve_id IS NOT NULL;
      CREATE INDEX IF NOT EXISTS idx_vuln_severity ON vulnerabilities(severity_normalized);
      CREATE INDEX IF NOT EXISTS idx_vuln_status ON vulnerabilities(status);
      CREATE INDEX IF NOT EXISTS idx_vuln_source ON vulnerabilities(source);
      CREATE INDEX IF NOT EXISTS idx_vuln_published ON vulnerabilities(published_at DESC);
      CREATE INDEX IF NOT EXISTS idx_vuln_embedding ON vulnerabilities USING ivfflat(embedding vector_cosine_ops);

      CREATE TABLE IF NOT EXISTS affected_packages (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        vulnerability_id UUID NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
        ecosystem VARCHAR(50) NOT NULL,
        package_name VARCHAR(255) NOT NULL,
        affected_version_range TEXT,
        fixed_version VARCHAR(100)
      );

      CREATE INDEX IF NOT EXISTS idx_affected_pkg_vuln ON affected_packages(vulnerability_id);
      CREATE INDEX IF NOT EXISTS idx_affected_pkg_name ON affected_packages(package_name);
      CREATE INDEX IF NOT EXISTS idx_affected_pkg_ecosystem ON affected_packages(ecosystem);

      CREATE TABLE IF NOT EXISTS repositories (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL UNIQUE,
        platform VARCHAR(20) DEFAULT 'github',
        language VARCHAR(50),
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS repository_vulnerabilities (
        repository_id UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
        vulnerability_id UUID NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
        detected_at TIMESTAMPTZ DEFAULT NOW(),
        resolved_at TIMESTAMPTZ,
        PRIMARY KEY (repository_id, vulnerability_id)
      );

      CREATE INDEX IF NOT EXISTS idx_repo_vuln_detected ON repository_vulnerabilities(detected_at DESC);

      CREATE TABLE IF NOT EXISTS api_keys (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        key_hash VARCHAR(64) NOT NULL UNIQUE,
        label VARCHAR(100) NOT NULL,
        scopes JSONB DEFAULT '["repos:read"]',
        repos JSONB DEFAULT '[]',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS webhook_subscriptions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        api_key_id UUID NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
        target_url VARCHAR(500) NOT NULL,
        filters JSONB DEFAULT '{}',
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_webhook_api_key ON webhook_subscriptions(api_key_id);
      CREATE INDEX IF NOT EXISTS idx_webhook_active ON webhook_subscriptions(is_active);

      CREATE TABLE IF NOT EXISTS alerts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        webhook_subscription_id UUID NOT NULL REFERENCES webhook_subscriptions(id) ON DELETE CASCADE,
        vulnerability_id UUID NOT NULL REFERENCES vulnerabilities(id) ON DELETE CASCADE,
        delivered_at TIMESTAMPTZ,
        status VARCHAR(20) DEFAULT 'pending',
        retry_count INT DEFAULT 0
      );

      CREATE INDEX IF NOT EXISTS idx_alert_subscription ON alerts(webhook_subscription_id);
      CREATE INDEX IF NOT EXISTS idx_alert_vulnerability ON alerts(vulnerability_id);
      CREATE INDEX IF NOT EXISTS idx_alert_status ON alerts(status);

      CREATE TABLE IF NOT EXISTS ingestion_log (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        source VARCHAR(50) NOT NULL,
        items_fetched INT DEFAULT 0,
        items_new INT DEFAULT 0,
        items_updated INT DEFAULT 0,
        items_failed INT DEFAULT 0,
        error_message TEXT,
        started_at TIMESTAMPTZ DEFAULT NOW(),
        completed_at TIMESTAMPTZ
      );

      CREATE INDEX IF NOT EXISTS idx_ingestion_source ON ingestion_log(source);
      CREATE INDEX IF NOT EXISTS idx_ingestion_started ON ingestion_log(started_at DESC);
    `,
    down: `
      DROP TABLE IF EXISTS alerts CASCADE;
      DROP TABLE IF EXISTS webhook_subscriptions CASCADE;
      DROP TABLE IF EXISTS api_keys CASCADE;
      DROP TABLE IF EXISTS repository_vulnerabilities CASCADE;
      DROP TABLE IF EXISTS repositories CASCADE;
      DROP TABLE IF EXISTS affected_packages CASCADE;
      DROP TABLE IF EXISTS vulnerabilities CASCADE;
      DROP TABLE IF EXISTS ingestion_log CASCADE;
      DROP EXTENSION IF EXISTS vector CASCADE;
    `,
  },
];

export async function runMigrations(): Promise<void> {
  logger.info('Running database migrations...');

  await transaction(async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    for (const migration of migrations) {
      const result = await client.query(
        'SELECT id FROM migrations WHERE name = $1',
        [migration.name]
      );

      if (result.rowCount === 0) {
        logger.info(`Running migration: ${migration.name}`);
        await client.query(migration.up);
        await client.query(
          'INSERT INTO migrations (name) VALUES ($1)',
          [migration.name]
        );
        logger.info(`Migration completed: ${migration.name}`);
      } else {
        logger.debug(`Migration already executed: ${migration.name}`);
      }
    }
  });

  logger.info('All migrations completed successfully');
}

export async function rollbackMigration(name?: string): Promise<void> {
  if (name) {
    const migration = migrations.find((m) => m.name === name);
    if (migration) {
      await query(migration.down);
      await query('DELETE FROM migrations WHERE name = $1', [name]);
      logger.info(`Rolled back migration: ${name}`);
    }
  } else {
    const lastMigration = migrations[migrations.length - 1];
    if (lastMigration) {
      await query(lastMigration.down);
      await query('DELETE FROM migrations WHERE name = $1', [lastMigration.name]);
      logger.info(`Rolled back migration: ${lastMigration.name}`);
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => {
      logger.info('Migration script completed');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('Migration failed', { error: error.message });
      process.exit(1);
    });
}
