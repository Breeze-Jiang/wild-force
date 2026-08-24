import { describe, expect, it, vi } from 'vitest';
import {
  CloudMigrationUsageError,
  grantRuntimePrivileges,
  loadCloudMigrations,
  parseCloudMigrationConfig,
  runCloudMigration,
  toSafeCloudMigrationFailure,
  verifyCloudDatabase,
} from '../../scripts/cloud-migration-lib.mjs';

const repositoryRoot = process.cwd();
const validEnv = {
  DATABASE_MIGRATION_URL: 'postgresql://wf_owner:secret@pg.example.com/wild_force',
  DATABASE_SSL_MODE: 'require',
  DATABASE_POOL_MAX: '2',
};

function createQueryPool(rowsByQuery: Array<Array<Record<string, unknown>>> = []) {
  const query = vi.fn(async () => ({ rows: rowsByQuery.shift() ?? [] }));
  return { query };
}

describe('cloud migration command contract', () => {
  it('requires the approved target database and TLS', () => {
    expect(() =>
      parseCloudMigrationConfig({
        ...validEnv,
        DATABASE_MIGRATION_URL: 'postgresql://wf_owner:secret@pg.example.com/not_wild_force',
      }),
    ).toThrow('Cloud migration requires database wild_force');
    expect(() => parseCloudMigrationConfig({ ...validEnv, DATABASE_SSL_MODE: 'disable' })).toThrow(
      'Cloud migration requires DATABASE_SSL_MODE=require',
    );
  });

  it('loads exactly the nine approved migrations in order', async () => {
    await expect(loadCloudMigrations(repositoryRoot)).resolves.toMatchObject([
      { id: '0000_last_sumo' },
      { id: '0001_salty_queen_noir' },
      { id: '0002_misty_iceman' },
      { id: '0003_expand_knowledge_record_ids' },
      { id: '0004_auth_tables' },
      { id: '0005_auth_quota' },
      { id: '0006_history' },
      { id: '0007_feedback' },
      { id: '0008_history_answer_versions' },
    ]);
  });

  it('does not create a pool without the literal apply confirmation', async () => {
    const createPool = vi.fn();
    await expect(
      runCloudMigration({
        env: validEnv,
        mode: 'apply',
        repositoryRoot,
        createPool,
      }),
    ).rejects.toMatchObject({
      name: 'CloudMigrationUsageError',
      code: 'CLOUD_MIGRATION_CONFIRMATION_REQUIRED',
    } satisfies Partial<CloudMigrationUsageError>);
    expect(createPool).not.toHaveBeenCalled();
  });

  it('grants wf_app explicit application privileges and excludes the migration journal', async () => {
    const pool = createQueryPool();
    await grantRuntimePrivileges(pool, 'wf_app');
    const sql = pool.query.mock.calls.map(([statement]) => statement).join('\n');
    expect(sql).toContain('GRANT CONNECT ON DATABASE "wild_force" TO "wf_app"');
    expect(sql).toContain('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE');
    expect(sql).toContain('"history_answer_versions"');
    expect(sql).not.toContain('wild_force_migration_journal');
    expect(sql).not.toContain('ALTER DEFAULT PRIVILEGES');
  });

  it('reports only metadata-only cloud verification results', async () => {
    const pool = createQueryPool([
      [{ extname: 'vector', extversion: '0.8.0.2', schema_name: 'public' }],
      [{ journal_count: 9 }],
      [{ missing_table_count: 0 }],
      [{ journal_select: false, database_create: false }],
    ]);

    await expect(verifyCloudDatabase(pool)).resolves.toEqual({
      journalCount: 9,
      vector: { installed: true, version: '0.8.0.2', schema: 'public' },
      coreTablesPresent: true,
      appRole: { canSelectMigrationJournal: false, canCreateDatabaseObjects: false },
    });
  });

  it('normalizes failures without exposing the migration URL password', () => {
    const safe = toSafeCloudMigrationFailure(
      new CloudMigrationUsageError('postgresql://wf_owner:secret@pg.example.com/wild_force'),
    );
    expect(safe).toEqual({ status: 'failed', code: 'CLOUD_MIGRATION_USAGE' });
    expect(JSON.stringify(safe)).not.toContain('secret');
  });

  it('runs the preflight CLI without connecting and prints credential-free JSON', () => {
    const child = spawnSync(process.execPath, [path.join(repositoryRoot, 'scripts', 'cloud-migrate.mjs'), '--preflight'], {
      cwd: repositoryRoot,
      encoding: 'utf8',
      env: { ...process.env, ...validEnv },
    });
    expect(child.status).toBe(0);
    expect(child.stderr).toBe('');
    expect(JSON.parse(child.stdout)).toEqual({
      status: 'ready',
      mode: 'preflight',
      database: 'wild_force',
      sslMode: 'require',
      poolMax: 2,
      migrationCount: 9,
    });
    expect(child.stdout).not.toContain('secret');
  });
});
import { spawnSync } from 'node:child_process';
import path from 'node:path';
