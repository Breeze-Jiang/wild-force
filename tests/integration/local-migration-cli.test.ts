import { describe, expect, it, vi } from 'vitest';
import {
  LocalMigrationUsageError,
  parseLocalMigrationConfig,
  runLocalMigration,
  toSafeLocalMigrationFailure,
  verifyLocalDatabase,
} from '../../scripts/local-migration-lib.mjs';

const repositoryRoot = process.cwd();
const validEnv = {
  DATABASE_MIGRATION_URL: 'postgresql://wf_owner:owner-secret@127.0.0.1:55432/wild_force',
  DATABASE_URL: 'postgresql://wf_app:app-secret@127.0.0.1:55432/wild_force',
  DATABASE_SSL_MODE: 'disable',
  DATABASE_POOL_MAX: '2',
};

function createQueryPool(rowsByQuery: Array<Array<Record<string, unknown>>> = []) {
  const query = vi.fn(async () => ({ rows: rowsByQuery.shift() ?? [] }));
  return { query };
}

describe('local migration command contract', () => {
  it('accepts only local development URLs with the approved roles and disabled TLS', () => {
    expect(() => parseLocalMigrationConfig(validEnv)).not.toThrow();
    expect(() => parseLocalMigrationConfig({ ...validEnv, DATABASE_SSL_MODE: 'require' })).toThrow(
      'DATABASE_MIGRATION_URL must target local wild_force as wf_owner',
    );
    expect(() => parseLocalMigrationConfig({
      ...validEnv,
      DATABASE_URL: 'postgresql://wf_app:app-secret@db.example.com/wild_force',
    })).toThrow('DATABASE_URL must target local wild_force as wf_app');
  });

  it('does not create a local pool without literal confirmation', async () => {
    const createPool = vi.fn();
    await expect(runLocalMigration({ env: validEnv, mode: 'apply', repositoryRoot, createPool })).rejects.toMatchObject({
      name: 'LocalMigrationUsageError',
      code: 'LOCAL_MIGRATION_CONFIRMATION_REQUIRED',
    } satisfies Partial<LocalMigrationUsageError>);
    expect(createPool).not.toHaveBeenCalled();
  });

  it('reports only local migration metadata', async () => {
    const pool = createQueryPool([
      [{ extension_count: 1 }],
      [{ journal_count: 9 }],
      [{ core_table_count: 13 }],
      [{ journal_select: false, database_create: false }],
    ]);
    await expect(verifyLocalDatabase(pool)).resolves.toEqual({
      vectorInstalled: true,
      journalCount: 9,
      coreTablesPresent: true,
      appRole: { canSelectMigrationJournal: false, canCreateDatabaseObjects: false },
    });
    expect(JSON.stringify(toSafeLocalMigrationFailure(new Error('app-secret')))).not.toContain('app-secret');
  });
});
