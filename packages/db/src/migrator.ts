import { createHash } from 'node:crypto';

export type MigrationDefinition = {
  id: string;
  sql: string;
};

export type AppliedMigration = {
  id: string;
  checksum: string;
};

export type MigrationTransaction = {
  execute(sql: string): Promise<void>;
  recordMigration(migration: AppliedMigration): Promise<void>;
};

export type MigrationDriver = {
  ensureMigrationJournal(): Promise<void>;
  getAppliedMigrations(): Promise<readonly AppliedMigration[]>;
  withTransaction<T>(operation: (transaction: MigrationTransaction) => Promise<T>): Promise<T>;
};

export type MigrationRunResult = {
  applied: readonly string[];
  skipped: readonly string[];
};

export class MigrationPlanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationPlanError';
  }
}

export class MigrationChecksumError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationChecksumError';
  }
}

export class MigrationExecutionError extends Error {
  readonly migrationId: string;

  constructor(migrationId: string, cause: unknown) {
    super(`migration ${migrationId} failed`, { cause });
    this.name = 'MigrationExecutionError';
    this.migrationId = migrationId;
  }
}

function assertMigrationId(id: string): void {
  if (!/^\d{4}_[a-z0-9][a-z0-9_]*$/.test(id)) {
    throw new MigrationPlanError(`invalid migration id: ${id}`);
  }
}

export function checksumMigration(sql: string): string {
  return `sha256:${createHash('sha256').update(sql, 'utf8').digest('hex')}`;
}

function validateMigrationPlan(migrations: readonly MigrationDefinition[]): void {
  let previousId: string | undefined;
  const seen = new Set<string>();

  for (const migration of migrations) {
    assertMigrationId(migration.id);
    if (seen.has(migration.id)) {
      throw new MigrationPlanError(`duplicate migration id: ${migration.id}`);
    }
    if (migration.sql.trim().length === 0) {
      throw new MigrationPlanError(`empty migration sql: ${migration.id}`);
    }
    if (previousId !== undefined && migration.id <= previousId) {
      throw new MigrationPlanError(`migrations must be ordered strictly by id: ${previousId}, ${migration.id}`);
    }
    seen.add(migration.id);
    previousId = migration.id;
  }
}

function validateAppliedState(
  migrations: readonly MigrationDefinition[],
  applied: readonly AppliedMigration[],
): Map<string, AppliedMigration> {
  const known = new Map(migrations.map((migration) => [migration.id, migration]));
  const appliedById = new Map<string, AppliedMigration>();

  for (const record of applied) {
    if (!known.has(record.id)) {
      throw new MigrationPlanError(`database contains unknown migration: ${record.id}`);
    }
    if (appliedById.has(record.id)) {
      throw new MigrationPlanError(`database contains duplicate migration record: ${record.id}`);
    }
    const migration = known.get(record.id);
    if (migration === undefined || record.checksum !== checksumMigration(migration.sql)) {
      throw new MigrationChecksumError(`migration checksum mismatch: ${record.id}`);
    }
    appliedById.set(record.id, record);
  }

  let encounteredPending = false;
  for (const migration of migrations) {
    const isApplied = appliedById.has(migration.id);
    if (!isApplied) {
      encounteredPending = true;
      continue;
    }
    if (encounteredPending) {
      throw new MigrationPlanError(`database migration history has a gap before: ${migration.id}`);
    }
  }

  return appliedById;
}

export async function applyMigrations(
  driver: MigrationDriver,
  migrations: readonly MigrationDefinition[],
): Promise<MigrationRunResult> {
  validateMigrationPlan(migrations);
  await driver.ensureMigrationJournal();
  const appliedById = validateAppliedState(migrations, await driver.getAppliedMigrations());
  const applied: string[] = [];
  const skipped: string[] = [];

  for (const migration of migrations) {
    if (appliedById.has(migration.id)) {
      skipped.push(migration.id);
      continue;
    }

    const record = { id: migration.id, checksum: checksumMigration(migration.sql) };
    try {
      await driver.withTransaction(async (transaction) => {
        await transaction.execute(migration.sql);
        await transaction.recordMigration(record);
      });
    } catch (error) {
      throw new MigrationExecutionError(migration.id, error);
    }
    applied.push(migration.id);
  }

  return { applied, skipped };
}
