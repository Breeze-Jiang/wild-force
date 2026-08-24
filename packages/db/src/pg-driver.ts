import { Pool } from 'pg';
import type {
  AppliedMigration,
  MigrationDriver,
  MigrationTransaction,
} from './migrator';
import type { DatabaseRuntimeConfig } from './runtime';

export const MIGRATION_JOURNAL_TABLE = 'wild_force_migration_journal';

type QueryResult = {
  rows: Array<Record<string, unknown>>;
};

export type PostgresClient = {
  query(sql: string, values?: readonly unknown[]): Promise<QueryResult>;
  release(): void;
};

export type PostgresPool = {
  query(sql: string, values?: readonly unknown[]): Promise<QueryResult>;
  connect(): Promise<PostgresClient>;
};

export type ManagedPostgresPool = PostgresPool & {
  end(): Promise<void>;
};

export type ReadyDatabaseRuntimeConfig = Extract<DatabaseRuntimeConfig, { status: 'ready' }>;

const CREATE_MIGRATION_JOURNAL_SQL = `
CREATE TABLE IF NOT EXISTS "${MIGRATION_JOURNAL_TABLE}" (
  "id" text PRIMARY KEY NOT NULL,
  "checksum" text NOT NULL,
  "applied_at" timestamp with time zone NOT NULL DEFAULT now()
);`;

const SELECT_APPLIED_MIGRATIONS_SQL = `
SELECT "id", "checksum"
FROM "${MIGRATION_JOURNAL_TABLE}"
ORDER BY id;`;

const INSERT_APPLIED_MIGRATION_SQL = `
INSERT INTO "${MIGRATION_JOURNAL_TABLE}" ("id", "checksum")
VALUES ($1, $2);`;

function mapAppliedMigration(row: Record<string, unknown>): AppliedMigration {
  if (typeof row.id !== 'string' || typeof row.checksum !== 'string') {
    throw new Error('database migration journal contains an invalid row');
  }
  return { id: row.id, checksum: row.checksum };
}

export function createPostgresMigrationDriver(pool: PostgresPool): MigrationDriver {
  return {
    async ensureMigrationJournal() {
      await pool.query(CREATE_MIGRATION_JOURNAL_SQL);
    },

    async getAppliedMigrations() {
      const result = await pool.query(SELECT_APPLIED_MIGRATIONS_SQL);
      return result.rows.map(mapAppliedMigration);
    },

    async withTransaction<T>(
      operation: (transaction: MigrationTransaction) => Promise<T>,
    ): Promise<T> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await operation({
          async execute(sql) {
            await client.query(sql);
          },
          async recordMigration(migration) {
            await client.query(INSERT_APPLIED_MIGRATION_SQL, [migration.id, migration.checksum]);
          },
        });
        await client.query('COMMIT');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          throw new AggregateError(
            [error, rollbackError],
            'database migration transaction failed and rollback did not complete',
          );
        }
        throw error;
      } finally {
        client.release();
      }
    },
  };
}

export function createPostgresPool(config: ReadyDatabaseRuntimeConfig): ManagedPostgresPool {
  const pool = new Pool({
    application_name: 'wild-force',
    connectionString: config.connectionString,
    max: config.poolMax,
    ssl: config.sslMode === 'require',
  });

  const wrapQuery = async (
    queryable: Pick<Pool, 'query'>,
    sql: string,
    values?: readonly unknown[],
  ): Promise<QueryResult> => {
    const result = await queryable.query(sql, values === undefined ? undefined : [...values]);
    return { rows: result.rows as Array<Record<string, unknown>> };
  };

  return {
    query(sql, values) {
      return wrapQuery(pool, sql, values);
    },
    async connect() {
      const client = await pool.connect();
      return {
        query(sql, values) {
          return wrapQuery(client, sql, values);
        },
        release() {
          client.release();
        },
      };
    },
    end() {
      return pool.end();
    },
  };
}
