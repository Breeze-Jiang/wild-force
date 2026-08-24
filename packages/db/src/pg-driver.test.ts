import { describe, expect, it, vi } from 'vitest';
import { createPostgresMigrationDriver, MIGRATION_JOURNAL_TABLE } from './pg-driver';

type QueryResult = { rows: Array<Record<string, unknown>> };

function createFakePool() {
  const client = {
    query: vi.fn<(sql: string, values?: readonly unknown[]) => Promise<QueryResult>>(),
    release: vi.fn(),
  };
  const pool = {
    query: vi.fn<(sql: string, values?: readonly unknown[]) => Promise<QueryResult>>(),
    connect: vi.fn(async () => client),
  };
  return { client, pool };
}

describe('PostgreSQL migration driver', () => {
  it('creates the journal and returns applied migrations in database order', async () => {
    const { pool } = createFakePool();
    pool.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({
      rows: [
        { id: '0001_second', checksum: 'sha256:second' },
        { id: '0000_first', checksum: 'sha256:first' },
      ],
    });

    const driver = createPostgresMigrationDriver(pool);

    await expect(driver.ensureMigrationJournal()).resolves.toBeUndefined();
    await expect(driver.getAppliedMigrations()).resolves.toEqual([
      { id: '0001_second', checksum: 'sha256:second' },
      { id: '0000_first', checksum: 'sha256:first' },
    ]);
    expect(pool.query).toHaveBeenNthCalledWith(1, expect.stringContaining(MIGRATION_JOURNAL_TABLE));
    expect(pool.query).toHaveBeenNthCalledWith(2, expect.stringContaining('ORDER BY id'));
  });

  it('commits migration SQL and journal rows, then releases the client', async () => {
    const { client, pool } = createFakePool();
    client.query.mockResolvedValue({ rows: [] });
    const driver = createPostgresMigrationDriver(pool);
    const transaction = await driver.withTransaction(async (tx) => {
      await tx.execute('CREATE TABLE example (id integer);');
      await tx.recordMigration({ id: '0000_first', checksum: 'sha256:first' });
      return 'committed';
    });

    expect(transaction).toBe('committed');
    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(2, 'CREATE TABLE example (id integer);');
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('INSERT INTO'),
      ['0000_first', 'sha256:first'],
    );
    expect(client.query).toHaveBeenNthCalledWith(4, 'COMMIT');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('rolls back and releases the client when a migration operation fails', async () => {
    const { client, pool } = createFakePool();
    client.query.mockResolvedValue({ rows: [] });
    const driver = createPostgresMigrationDriver(pool);

    await expect(
      driver.withTransaction(async (tx) => {
        await tx.execute('CREATE TABLE example (id integer);');
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(client.query).toHaveBeenNthCalledWith(1, 'BEGIN');
    expect(client.query).toHaveBeenNthCalledWith(2, 'CREATE TABLE example (id integer);');
    expect(client.query).toHaveBeenNthCalledWith(3, 'ROLLBACK');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('rolls back and releases the client when COMMIT fails', async () => {
    const { client, pool } = createFakePool();
    client.query.mockImplementation(async (sql) => {
      if (sql === 'COMMIT') throw new Error('commit failed');
      return { rows: [] };
    });
    const driver = createPostgresMigrationDriver(pool);

    await expect(
      driver.withTransaction(async (tx) => {
        await tx.execute('CREATE TABLE example (id integer);');
      }),
    ).rejects.toThrow('commit failed');

    expect(client.query).toHaveBeenNthCalledWith(3, 'COMMIT');
    expect(client.query).toHaveBeenNthCalledWith(4, 'ROLLBACK');
    expect(client.release).toHaveBeenCalledOnce();
  });

  it('surfaces rollback failure without leaking the client', async () => {
    const { client, pool } = createFakePool();
    client.query.mockImplementation(async (sql) => {
      if (sql === 'ROLLBACK') throw new Error('rollback failed');
      return { rows: [] };
    });
    const driver = createPostgresMigrationDriver(pool);

    await expect(
      driver.withTransaction(async () => {
        throw new Error('operation failed');
      }),
    ).rejects.toMatchObject({
      name: 'AggregateError',
      message: 'database migration transaction failed and rollback did not complete',
    });
    expect(client.release).toHaveBeenCalledOnce();
  });
});
