import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import {
  createWildForceBetterAuth,
  type CreateWildForceBetterAuthInput,
} from './better-auth-adapter';

type DrizzleDatabase = Parameters<typeof drizzleAdapter>[0];
type DrizzleSchema = NonNullable<Parameters<typeof drizzleAdapter>[1]['schema']>;

export type CreateWildForcePostgresAuthInput = Omit<
  CreateWildForceBetterAuthInput,
  'database'
> & {
  database: DrizzleDatabase;
  schema: DrizzleSchema;
};

/** Wrap the verified Better Auth Drizzle adapter behind the project auth factory. */
export function createWildForcePostgresBetterAuth(
  input: CreateWildForcePostgresAuthInput,
) {
  return createWildForceBetterAuth({
    baseURL: input.baseURL,
    secret: input.secret,
    isAllowlisted: input.isAllowlisted,
    database: drizzleAdapter(input.database, {
      provider: 'pg',
      schema: input.schema,
      camelCase: false,
      transaction: true,
    }),
  });
}

