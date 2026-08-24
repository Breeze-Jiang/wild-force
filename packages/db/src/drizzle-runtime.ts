import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import type { ReadyDatabaseRuntimeConfig } from './pg-driver';
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from './schema';

export const betterAuthPostgresSchema = {
  user: authUsers,
  session: authSessions,
  account: authAccounts,
  verification: authVerifications,
} as const;

export function createPostgresDrizzleRuntime(config: ReadyDatabaseRuntimeConfig) {
  const pool = new Pool({
    application_name: 'wild-force-auth',
    connectionString: config.connectionString,
    max: config.poolMax,
    ssl: config.sslMode === 'require',
  });

  const database = drizzle(pool, { schema: betterAuthPostgresSchema });

  return {
    database,
    async query(sql: string, values?: readonly unknown[]) {
      const result = await pool.query(sql, values === undefined ? undefined : [...values]);
      return { rows: result.rows as Array<Record<string, unknown>> };
    },
    async connect() {
      const client = await pool.connect();
      return {
        async query(sql: string, values?: readonly unknown[]) {
          const result = await client.query(sql, values === undefined ? undefined : [...values]);
          return { rows: result.rows as Array<Record<string, unknown>> };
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

