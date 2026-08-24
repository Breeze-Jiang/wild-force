import { applyMigrations as applyProjectMigrations } from '@wild-force/db/migrator';
import { createPostgresMigrationDriver } from '@wild-force/db/pg-driver';
import {
  buildDatabaseRuntimePreflight,
  parseDatabaseRuntimeConfig,
} from '@wild-force/db/runtime';
import {
  grantRuntimePrivileges,
  loadCloudMigrations as loadApprovedMigrations,
} from './cloud-migration-lib.mjs';

const LOCAL_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);
const REQUIRED_CORE_TABLE_COUNT = 13;

export class LocalMigrationUsageError extends Error {
  constructor(message, code = 'LOCAL_MIGRATION_USAGE') {
    super(message);
    this.name = 'LocalMigrationUsageError';
    this.code = code;
  }
}

export class LocalMigrationOperationalError extends Error {
  constructor(cause) {
    super('Local migration failed.', { cause });
    this.name = 'LocalMigrationOperationalError';
    this.code = 'LOCAL_MIGRATION_FAILED';
  }
}

function parseLocalDatabaseConfig(env, variableName, expectedUser) {
  const config = parseDatabaseRuntimeConfig({
    DATABASE_URL: env[variableName],
    DATABASE_SSL_MODE: env.DATABASE_SSL_MODE,
    DATABASE_POOL_MAX: env.DATABASE_POOL_MAX ?? '2',
  });
  if (config.status !== 'ready') {
    throw new LocalMigrationUsageError(`${variableName} is required.`);
  }

  const parsed = new URL(config.connectionString);
  const preflight = buildDatabaseRuntimePreflight({
    DATABASE_URL: config.connectionString,
    DATABASE_SSL_MODE: config.sslMode,
    DATABASE_POOL_MAX: String(config.poolMax),
  });
  if (
    preflight.status !== 'ready' ||
    !LOCAL_HOSTS.has(preflight.host.toLowerCase()) ||
    preflight.database !== 'wild_force' ||
    config.sslMode !== 'disable' ||
    decodeURIComponent(parsed.username) !== expectedUser
  ) {
    throw new LocalMigrationUsageError(
      `${variableName} must target local wild_force as ${expectedUser} with DATABASE_SSL_MODE=disable.`,
    );
  }
  return { config, preflight, parsed };
}

export function parseLocalMigrationConfig(env) {
  return {
    owner: parseLocalDatabaseConfig(env, 'DATABASE_MIGRATION_URL', 'wf_owner'),
    app: parseLocalDatabaseConfig(env, 'DATABASE_URL', 'wf_app'),
  };
}

function quoteLiteral(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

export async function ensureLocalApplicationRole(pool, appUrl) {
  const password = decodeURIComponent(appUrl.password);
  if (!password) throw new LocalMigrationUsageError('DATABASE_URL must include an application password.');

  await pool.query(`
    DO $local_role$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wf_app') THEN
        ALTER ROLE "wf_app" LOGIN PASSWORD ${quoteLiteral(password)};
      ELSE
        CREATE ROLE "wf_app" LOGIN PASSWORD ${quoteLiteral(password)};
      END IF;
    END
    $local_role$;
  `);
}

function onlyRow(result, queryName) {
  if (!result || !Array.isArray(result.rows) || result.rows.length !== 1) {
    throw new LocalMigrationOperationalError(new Error(`invalid database metadata: ${queryName}`));
  }
  return result.rows[0];
}

export async function verifyLocalDatabase(pool) {
  const extension = onlyRow(
    await pool.query("SELECT count(*)::int AS extension_count FROM pg_extension WHERE extname = 'vector';"),
    'vector extension',
  );
  const journal = onlyRow(
    await pool.query('SELECT count(*)::int AS journal_count FROM "wild_force_migration_journal";'),
    'migration journal',
  );
  const coreTables = onlyRow(
    await pool.query(`
      SELECT count(*)::int AS core_table_count
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name IN (
          'account', 'auth_allowlist', 'session', 'user', 'verification',
          'auth_quota_buckets', 'auth_quota_idempotency_keys',
          'history_conversations', 'history_turns', 'history_answer_versions',
          'history_answer_version_reservations', 'feedback_submissions', 'feedback_audits'
        );
    `),
    'core tables',
  );
  const privileges = onlyRow(
    await pool.query(`
      SELECT
        has_table_privilege('wf_app', 'public.wild_force_migration_journal', 'SELECT') AS journal_select,
        has_database_privilege('wf_app', current_database(), 'CREATE') AS database_create;
    `),
    'app role privileges',
  );
  const result = {
    vectorInstalled: extension.extension_count === 1,
    journalCount: journal.journal_count,
    coreTablesPresent: coreTables.core_table_count === REQUIRED_CORE_TABLE_COUNT,
    appRole: {
      canSelectMigrationJournal: privileges.journal_select,
      canCreateDatabaseObjects: privileges.database_create,
    },
  };
  if (
    !result.vectorInstalled ||
    result.journalCount !== 9 ||
    !result.coreTablesPresent ||
    result.appRole.canSelectMigrationJournal ||
    result.appRole.canCreateDatabaseObjects
  ) {
    throw new LocalMigrationOperationalError(new Error('local database verification failed'));
  }
  return result;
}

export async function runLocalMigration({
  env,
  mode,
  repositoryRoot,
  createPool,
  applyMigrations = applyProjectMigrations,
}) {
  if (mode !== 'preflight' && mode !== 'apply') {
    throw new LocalMigrationUsageError('Local migration mode must be preflight or apply.');
  }
  const config = parseLocalMigrationConfig(env);
  const migrations = await loadApprovedMigrations(repositoryRoot);
  if (mode === 'preflight') {
    return { status: 'ready', mode, preflight: config.owner.preflight, migrationCount: migrations.length };
  }
  if (env.WILD_FORCE_LOCAL_MIGRATION_CONFIRM !== 'apply') {
    throw new LocalMigrationUsageError(
      'Set WILD_FORCE_LOCAL_MIGRATION_CONFIRM=apply to run local migrations.',
      'LOCAL_MIGRATION_CONFIRMATION_REQUIRED',
    );
  }

  const pool = createPool(config.owner.config);
  try {
    await ensureLocalApplicationRole(pool, config.app.parsed);
    const migration = await applyMigrations(createPostgresMigrationDriver(pool), migrations);
    await grantRuntimePrivileges(pool, 'wf_app');
    const verification = await verifyLocalDatabase(pool);
    return { status: 'migrated', mode, preflight: config.owner.preflight, migration, verification };
  } catch (error) {
    if (error instanceof LocalMigrationUsageError || error instanceof LocalMigrationOperationalError) {
      throw error;
    }
    throw new LocalMigrationOperationalError(error);
  } finally {
    await pool.end();
  }
}

export function toSafeLocalMigrationResult(result) {
  const base = {
    status: result.status,
    mode: result.mode,
    database: result.preflight.database,
    migrationCount: result.migrationCount ?? 9,
  };
  if (result.status === 'ready') return base;
  return { ...base, applied: result.migration.applied, skipped: result.migration.skipped, verification: result.verification };
}

export function toSafeLocalMigrationFailure(error) {
  if (error instanceof LocalMigrationUsageError) {
    return { status: 'failed', code: error.code };
  }
  return { status: 'failed', code: 'LOCAL_MIGRATION_FAILED' };
}
