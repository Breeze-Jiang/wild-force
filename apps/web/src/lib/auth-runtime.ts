import {
  createWildForcePostgresBetterAuth,
} from '@wild-force/auth/drizzle-adapter';
import {
  createWildForceBetterAuthHandler,
  type WildForceBetterAuthHandler,
} from '@wild-force/auth/better-auth-adapter';
import type { BetterAuthSessionReader } from '@wild-force/auth/better-auth-context';
import {
  createPostgresDrizzleRuntime,
  betterAuthPostgresSchema,
} from '@wild-force/db/drizzle-runtime';
import {
  parseDatabaseRuntimeConfig,
  type DatabaseRuntimeConfig,
} from '@wild-force/db/runtime';
import { createPostgresHistoryRepositories } from '@wild-force/history/postgres-repository';
import { createHistoryService } from '@wild-force/history/service';
import { createPostgresQuotaRepository } from '@wild-force/auth/postgres-quota-repository';
import { createQuotaService, type QuotaService } from '@wild-force/auth/quota-service';
import { createPostgresFeedbackRepositories } from '@wild-force/feedback/postgres-repository';
import { createFeedbackService } from '@wild-force/feedback/service';

type HistoryService = ReturnType<typeof createHistoryService>;
type FeedbackService = ReturnType<typeof createFeedbackService>;
type FeedbackRepositories = ReturnType<typeof createPostgresFeedbackRepositories>;

export type AuthRuntimeUnavailableReason =
  | 'missing-database-url'
  | 'placeholder-database-url'
  | 'invalid-database-config'
  | 'missing-auth-secret'
  | 'invalid-auth-secret'
  | 'missing-auth-base-url'
  | 'invalid-auth-base-url';

export type AuthRuntimeConfig =
  | {
      status: 'disabled';
      reason: AuthRuntimeUnavailableReason;
    }
  | {
      status: 'ready';
      database: Extract<DatabaseRuntimeConfig, { status: 'ready' }>;
      baseURL: string;
      secret: string;
    };

export type AuthRuntime =
  | {
      status: 'disabled';
      reason: AuthRuntimeUnavailableReason;
      close: () => Promise<void>;
    }
  | {
      status: 'ready';
      handler: WildForceBetterAuthHandler;
      sessionReader: BetterAuthSessionReader;
      historyService: HistoryService;
      quotaService: QuotaService;
      feedbackService: FeedbackService;
      feedbackRepository: FeedbackRepositories['feedbacks'];
      close: () => Promise<void>;
    };

export type AuthAllowlistQuery = (
  sql: string,
  values: readonly unknown[],
) => Promise<{ rows: Array<Record<string, unknown>> }>;

function unavailable(reason: AuthRuntimeUnavailableReason): AuthRuntimeConfig {
  return { status: 'disabled', reason };
}

function parseBaseURL(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (raw.includes('<') || raw.includes('>') || raw.includes('CHANGE_ME')) return null;
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function parseAuthRuntimeConfig(
  env: Record<string, string | undefined>,
): AuthRuntimeConfig {
  // Browser/E2E test servers are deliberately offline.  Do not let a
  // developer's .env.local credentials accidentally turn the demo auth path
  // into a real database-backed runtime.
  if (env.APP_ENV === 'test') return unavailable('missing-database-url');
  const rawDatabaseURL = env.DATABASE_URL?.trim();
  if (!rawDatabaseURL) return unavailable('missing-database-url');
  if (rawDatabaseURL.includes('<') || rawDatabaseURL.includes('>') || rawDatabaseURL.includes('CHANGE_ME')) {
    return unavailable('placeholder-database-url');
  }

  let database: DatabaseRuntimeConfig;
  try {
    database = parseDatabaseRuntimeConfig(env);
  } catch {
    return unavailable('invalid-database-config');
  }
  if (database.status === 'disabled') {
    return unavailable(
      database.reason === 'placeholder-url'
        ? 'placeholder-database-url'
        : 'missing-database-url',
    );
  }

  const secret = env.AUTH_SECRET?.trim();
  if (!secret) return unavailable('missing-auth-secret');
  if (secret.length < 16 || secret.includes('<') || secret.includes('>') || secret.includes('CHANGE_ME')) {
    return unavailable('invalid-auth-secret');
  }

  const baseURL = parseBaseURL(env.AUTH_BASE_URL);
  if (!env.AUTH_BASE_URL?.trim()) return unavailable('missing-auth-base-url');
  if (!baseURL) return unavailable('invalid-auth-base-url');

  return {
    status: 'ready',
    database,
    baseURL,
    secret,
  };
}

export function createAuthRuntime(
  env: Record<string, string | undefined> = process.env,
): AuthRuntime {
  const config = parseAuthRuntimeConfig(env);
  if (config.status === 'disabled') {
    return { ...config, close: async () => undefined };
  }

  const databaseRuntime = createPostgresDrizzleRuntime(config.database);
  try {
    const auth = createWildForcePostgresBetterAuth({
      database: databaseRuntime.database,
      schema: betterAuthPostgresSchema,
      baseURL: config.baseURL,
      secret: config.secret,
      isAllowlisted: createAllowlistResolver(databaseRuntime.query),
    });
    const historyService = createHistoryService(
      createPostgresHistoryRepositories(databaseRuntime),
    );
    const quotaService = createQuotaService(
      createPostgresQuotaRepository(databaseRuntime),
    );
    const feedbackRepositories = createPostgresFeedbackRepositories(databaseRuntime);
    const feedbackService = createFeedbackService(feedbackRepositories);
    return {
      status: 'ready',
      handler: createWildForceBetterAuthHandler(auth),
      sessionReader: auth,
      historyService,
      quotaService,
      feedbackService,
      feedbackRepository: feedbackRepositories.feedbacks,
      close: databaseRuntime.end,
    };
  } catch (error) {
    void databaseRuntime.end();
    throw error;
  }
}

export function createAllowlistResolver(
  query: AuthAllowlistQuery,
): (normalizedIdentifier: string) => Promise<boolean> {
  if (typeof query !== 'function') throw new TypeError('allowlist query is required');
  return async (normalizedIdentifier) => {
    const result = await query(
      `select 1 from auth_allowlist where normalized_identifier = $1 and status = 'active' limit 1`,
      [normalizedIdentifier],
    );
    return result.rows.length > 0;
  };
}

export function authUnavailableResponse(): Response {
  return Response.json(
    { error: 'AUTH_UNAVAILABLE', message: '认证服务暂不可用。' },
    {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export async function handleAuthRequest(
  request: Request,
  method: keyof WildForceBetterAuthHandler,
  runtime: AuthRuntime = createAuthRuntime(),
): Promise<Response> {
  if (runtime.status === 'disabled') return authUnavailableResponse();
  try {
    return await runtime.handler[method](request);
  } catch {
    return authUnavailableResponse();
  }
}
