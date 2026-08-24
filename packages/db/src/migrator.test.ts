import { describe, expect, it } from 'vitest';
import {
  applyMigrations,
  checksumMigration,
  MigrationChecksumError,
  MigrationExecutionError,
  MigrationPlanError,
  type AppliedMigration,
  type MigrationDriver,
  type MigrationTransaction,
} from './migrator';

class FakeMigrationDriver implements MigrationDriver {
  readonly executedSql: string[] = [];
  readonly journal: AppliedMigration[] = [];
  journalEnsured = false;
  failOnSql: string | undefined;
  failOnRecordId: string | undefined;

  async ensureMigrationJournal(): Promise<void> {
    this.journalEnsured = true;
  }

  async getAppliedMigrations(): Promise<readonly AppliedMigration[]> {
    return [...this.journal];
  }

  async withTransaction<T>(operation: (transaction: MigrationTransaction) => Promise<T>): Promise<T> {
    const journalBefore = [...this.journal];
    const executedBefore = this.executedSql.length;
    const transaction: MigrationTransaction = {
      execute: async (sql) => {
        if (sql === this.failOnSql) throw new Error('fake database failure');
        this.executedSql.push(sql);
      },
      recordMigration: async (migration) => {
        if (migration.id === this.failOnRecordId) throw new Error('fake journal failure');
        this.journal.push(migration);
      },
    };

    try {
      return await operation(transaction);
    } catch (error) {
      this.journal.splice(0, this.journal.length, ...journalBefore);
      this.executedSql.splice(executedBefore);
      throw error;
    }
  }
}

const migrations = [
  { id: '0000_initial', sql: 'create table first;' },
  { id: '0001_second', sql: 'create table second;' },
  { id: '0002_third', sql: 'create table third;' },
] as const;

describe('provider-neutral migration executor', () => {
  it('applies each migration once and skips it on an idempotent rerun', async () => {
    const driver = new FakeMigrationDriver();

    await expect(applyMigrations(driver, migrations)).resolves.toEqual({
      applied: ['0000_initial', '0001_second', '0002_third'],
      skipped: [],
    });
    await expect(applyMigrations(driver, migrations)).resolves.toEqual({
      applied: [],
      skipped: ['0000_initial', '0001_second', '0002_third'],
    });

    expect(driver.journalEnsured).toBe(true);
    expect(driver.executedSql).toEqual(migrations.map(({ sql }) => sql));
    expect(driver.journal).toEqual(
      migrations.map(({ id, sql }) => ({ id, checksum: checksumMigration(sql) })),
    );
  });

  it('resumes from a valid applied prefix without re-executing it', async () => {
    const driver = new FakeMigrationDriver();
    driver.journal.push({ id: migrations[0].id, checksum: checksumMigration(migrations[0].sql) });

    await expect(applyMigrations(driver, migrations)).resolves.toEqual({
      applied: ['0001_second', '0002_third'],
      skipped: ['0000_initial'],
    });
    expect(driver.executedSql).toEqual(['create table second;', 'create table third;']);
  });

  it('treats journal row order as irrelevant while enforcing the applied prefix', async () => {
    const driver = new FakeMigrationDriver();
    driver.journal.push(
      { id: migrations[1].id, checksum: checksumMigration(migrations[1].sql) },
      { id: migrations[0].id, checksum: checksumMigration(migrations[0].sql) },
    );

    await expect(applyMigrations(driver, migrations)).resolves.toEqual({
      applied: ['0002_third'],
      skipped: ['0000_initial', '0001_second'],
    });
    expect(driver.executedSql).toEqual(['create table third;']);
  });

  it('rolls back the failed migration and exposes its stable id', async () => {
    const driver = new FakeMigrationDriver();
    driver.failOnSql = migrations[1].sql;

    await expect(applyMigrations(driver, migrations)).rejects.toMatchObject({
      name: 'MigrationExecutionError',
      migrationId: '0001_second',
    } satisfies Partial<MigrationExecutionError>);
    expect(driver.journal.map(({ id }) => id)).toEqual(['0000_initial']);
    expect(driver.executedSql).toEqual(['create table first;']);
  });

  it('rolls back executed SQL when writing the migration journal fails', async () => {
    const driver = new FakeMigrationDriver();
    driver.failOnRecordId = migrations[1].id;

    await expect(applyMigrations(driver, migrations)).rejects.toMatchObject({
      name: 'MigrationExecutionError',
      migrationId: '0001_second',
    } satisfies Partial<MigrationExecutionError>);
    expect(driver.journal.map(({ id }) => id)).toEqual(['0000_initial']);
    expect(driver.executedSql).toEqual(['create table first;']);
  });

  it('fails closed when a migration was modified after it was applied', async () => {
    const driver = new FakeMigrationDriver();
    driver.journal.push({ id: migrations[0].id, checksum: 'sha256:stale' });

    await expect(applyMigrations(driver, migrations)).rejects.toBeInstanceOf(MigrationChecksumError);
    expect(driver.executedSql).toEqual([]);
  });

  it('rejects gaps, duplicates and out-of-order plans before executing SQL', async () => {
    const driver = new FakeMigrationDriver();
    driver.journal.push({ id: migrations[1].id, checksum: checksumMigration(migrations[1].sql) });

    await expect(applyMigrations(driver, migrations)).rejects.toBeInstanceOf(MigrationPlanError);
    await expect(
      applyMigrations(driver, [migrations[0], migrations[0]]),
    ).rejects.toThrow('duplicate migration id');
    await expect(
      applyMigrations(driver, [migrations[1], migrations[0]]),
    ).rejects.toThrow('ordered strictly by id');
    expect(driver.executedSql).toEqual([]);
  });
});
