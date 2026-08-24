import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  buildDatabaseRuntimePreflight,
  parseDatabaseRuntimeConfig,
} from '@wild-force/db/runtime';
import { applyMigrations as applyProjectMigrations } from '@wild-force/db/migrator';
import {
  createPostgresMigrationDriver,
  MIGRATION_JOURNAL_TABLE,
} from '@wild-force/db/pg-driver';

const migrationFiles = [
  '0000_last_sumo.sql',
  '0001_salty_queen_noir.sql',
  '0002_misty_iceman.sql',
  '0003_expand_knowledge_record_ids.sql',
  '0004_auth_tables.sql',
  '0005_auth_quota.sql',
  '0006_history.sql',
  '0007_feedback.sql',
  '0008_history_answer_versions.sql',
];

const applicationTables = [
  'knowledge_active_pointer',
  'knowledge_claims',
  'knowledge_content_items',
  'knowledge_creators',
  'knowledge_evidence_relations',
  'knowledge_review_targets',
  'knowledge_reviews',
  'knowledge_segments',
  'knowledge_snapshot_fingerprints',
  'knowledge_snapshot_records',
  'knowledge_snapshots',
  'knowledge_sources',
  'knowledge_embeddings',
  'account',
  'auth_allowlist',
  'session',
  'user',
  'verification',
  'auth_quota_buckets',
  'auth_quota_idempotency_keys',
  'history_conversations',
  'history_turns',
  'history_answer_versions',
  'history_answer_version_reservations',
  'feedback_submissions',
  'feedback_audits',
];

const requiredCoreTables = [
  'account',
  'auth_allowlist',
  'session',
  'user',
  'verification',
  'auth_quota_buckets',
  'auth_quota_idempotency_keys',
  'history_conversations',
  'history_turns',
  'history_answer_versions',
  'history_answer_version_reservations',
  'feedback_submissions',
  'feedback_audits',
];

export class CloudMigrationUsageError extends Error {
  constructor(message, code = 'CLOUD_MIGRATION_USAGE') {
    super(message);
    this.name = 'CloudMigrationUsageError';
    this.code = code;
  }
}

export class CloudMigrationOperationalError extends Error {
  constructor(cause) {
    super('Cloud migration failed.', { cause });
    this.name = 'CloudMigrationOperationalError';
    this.code = 'CLOUD_MIGRATION_FAILED';
  }
}

function databaseConfigFromMigrationUrl(env) {
  return parseDatabaseRuntimeConfig({
    DATABASE_URL: env.DATABASE_MIGRATION_URL,
    DATABASE_SSL_MODE: env.DATABASE_SSL_MODE,
    DATABASE_POOL_MAX: env.DATABASE_POOL_MAX ?? '2',
  });
}

export function parseCloudMigrationConfig(env) {
  const config = databaseConfigFromMigrationUrl(env);
  if (config.status !== 'ready') {
    throw new CloudMigrationUsageError('DATABASE_MIGRATION_URL is required.');
  }

  const preflight = buildDatabaseRuntimePreflight({
    DATABASE_URL: config.connectionString,
    DATABASE_SSL_MODE: config.sslMode,
    DATABASE_POOL_MAX: String(config.poolMax),
  });
  if (preflight.status !== 'ready' || preflight.database !== 'wild_force') {
    throw new CloudMigrationUsageError('Cloud migration requires database wild_force.');
  }
  if (preflight.sslMode !== 'require') {
    throw new CloudMigrationUsageError('Cloud migration requires DATABASE_SSL_MODE=require.');
  }

  return { config, preflight };
}

export async function loadCloudMigrations(repositoryRoot) {
  const migrationsRoot = path.join(repositoryRoot, 'packages', 'db', 'drizzle');
  try {
    return await Promise.all(
      migrationFiles.map(async (fileName) => ({
        id: fileName.slice(0, -'.sql'.length),
        sql: await readFile(path.join(migrationsRoot, fileName), 'utf8'),
      })),
    );
  } catch (error) {
    throw new CloudMigrationOperationalError(error);
  }
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function readInteger(row, key) {
  const value = row?.[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new CloudMigrationOperationalError(new Error(`invalid database metadata: ${key}`));
  }
  return value;
}

function readBoolean(row, key) {
  const value = row?.[key];
  if (typeof value !== 'boolean') {
    throw new CloudMigrationOperationalError(new Error(`invalid database metadata: ${key}`));
  }
  return value;
}

function onlyRow(result, queryName) {
  if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
    throw new CloudMigrationOperationalError(new Error(`invalid database metadata: ${queryName}`));
  }
  return result.rows[0];
}

export async function grantRuntimePrivileges(pool, role) {
  if (role !== 'wf_app') {
    throw new CloudMigrationUsageError('Cloud migration only grants the approved wf_app role.');
  }
  const tableNames = applicationTables.map(quoteIdentifier).join(', ');
  await pool.query('GRANT CONNECT ON DATABASE "wild_force" TO "wf_app";');
  await pool.query('GRANT USAGE ON SCHEMA public TO "wf_app";');
  await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ${tableNames} TO "wf_app";`);
  await pool.query('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "wf_app";');
}

export async function verifyCloudDatabase(pool) {
  const extension = onlyRow(
    await pool.query(`
      SELECT extension.extname, extension.extversion, namespace.nspname AS schema_name
      FROM pg_extension AS extension
      JOIN pg_namespace AS namespace ON namespace.oid = extension.extnamespace
      WHERE extension.extname = $1;
    `, ['vector']),
    'vector extension',
  );
  const journal = onlyRow(
    await pool.query(`SELECT count(*)::int AS journal_count FROM "${MIGRATION_JOURNAL_TABLE}";`),
    'migration journal',
  );
  const tables = onlyRow(
    await pool.query(
      `
        SELECT count(*) FILTER (
          WHERE to_regclass(format('public.%I', table_name)) IS NULL
        )::int AS missing_table_count
        FROM unnest($1::text[]) AS table_name;
      `,
      [requiredCoreTables],
    ),
    'core tables',
  );
  const privileges = onlyRow(
    await pool.query(
      `
        SELECT
          has_table_privilege($1, $2, 'SELECT') AS journal_select,
          has_database_privilege($1, current_database(), 'CREATE') AS database_create;
      `,
      ['wf_app', `public.${MIGRATION_JOURNAL_TABLE}`],
    ),
    'app role privileges',
  );

  const vector = {
    installed: extension.extname === 'vector',
    version: typeof extension.extversion === 'string' ? extension.extversion : '',
    schema: typeof extension.schema_name === 'string' ? extension.schema_name : '',
  };
  const result = {
    journalCount: readInteger(journal, 'journal_count'),
    vector,
    coreTablesPresent: readInteger(tables, 'missing_table_count') === 0,
    appRole: {
      canSelectMigrationJournal: readBoolean(privileges, 'journal_select'),
      canCreateDatabaseObjects: readBoolean(privileges, 'database_create'),
    },
  };
  if (
    result.journalCount !== migrationFiles.length ||
    !result.vector.installed ||
    result.vector.version !== '0.8.0.2' ||
    result.vector.schema !== 'public' ||
    !result.coreTablesPresent ||
    result.appRole.canSelectMigrationJournal ||
    result.appRole.canCreateDatabaseObjects
  ) {
    throw new CloudMigrationOperationalError(new Error('cloud database verification failed'));
  }
  return result;
}

export async function runCloudMigration({
  env,
  mode,
  repositoryRoot,
  createPool,
  applyMigrations = applyProjectMigrations,
}) {
  if (mode !== 'preflight' && mode !== 'apply') {
    throw new CloudMigrationUsageError('Cloud migration mode must be preflight or apply.');
  }
  const { config, preflight } = parseCloudMigrationConfig(env);
  const migrations = await loadCloudMigrations(repositoryRoot);
  if (mode === 'preflight') {
    return { status: 'ready', mode, preflight, migrationCount: migrations.length };
  }
  if (env.WILD_FORCE_CLOUD_MIGRATION_CONFIRM !== 'apply') {
    throw new CloudMigrationUsageError(
      'Set WILD_FORCE_CLOUD_MIGRATION_CONFIRM=apply to run cloud migrations.',
      'CLOUD_MIGRATION_CONFIRMATION_REQUIRED',
    );
  }
  if (typeof createPool !== 'function') {
    throw new CloudMigrationUsageError('Cloud migration pool factory is required.');
  }

  const pool = createPool(config);
  try {
    const migration = await applyMigrations(createPostgresMigrationDriver(pool), migrations);
    await grantRuntimePrivileges(pool, 'wf_app');
    const verification = await verifyCloudDatabase(pool);
    return { status: 'migrated', mode, preflight, migration, verification };
  } catch (error) {
    if (error instanceof CloudMigrationUsageError || error instanceof CloudMigrationOperationalError) {
      throw error;
    }
    throw new CloudMigrationOperationalError(error);
  } finally {
    await pool.end();
  }
}

export function toSafeCloudMigrationResult(result) {
  const base = {
    status: result.status,
    mode: result.mode,
    database: result.preflight.database,
    sslMode: result.preflight.sslMode,
    poolMax: result.preflight.poolMax,
    migrationCount: result.migrationCount ?? migrationFiles.length,
  };
  if (result.status === 'ready') return base;
  return {
    ...base,
    applied: result.migration.applied,
    skipped: result.migration.skipped,
    verification: result.verification,
  };
}

export function toSafeCloudMigrationFailure(error) {
  if (error instanceof CloudMigrationUsageError) {
    return { status: 'failed', code: error.code };
  }
  return { status: 'failed', code: 'CLOUD_MIGRATION_FAILED' };
}
