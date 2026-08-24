import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeAll, beforeEach, afterAll, describe, expect, it } from 'vitest';
import {
  createWildForcePostgresBetterAuth,
} from '../../packages/auth/src/drizzle-adapter';
import {
  createAuthRuntime,
  handleAuthRequest,
} from '../../apps/web/src/lib/auth-runtime';
import { handleAccountHistoryList } from '../../apps/web/src/lib/account-history-runtime';
import { handleAccountFeedbackSubmit } from '../../apps/web/src/lib/account-feedback-runtime';
import {
  betterAuthPostgresSchema,
  createPostgresDrizzleRuntime,
} from '../../packages/db/src/drizzle-runtime';
import { applyMigrations, type MigrationDefinition } from '../../packages/db/src/migrator';
import { createPostgresMigrationDriver } from '../../packages/db/src/pg-driver';
import { parseDatabaseRuntimeConfig } from '../../packages/db/src/runtime';

const integrationUrl = process.env.WILD_FORCE_DATABASE_INTEGRATION_URL;
const migrationFiles = [
  '0000_last_sumo.sql',
  '0001_salty_queen_noir.sql',
  '0002_misty_iceman.sql',
  '0003_expand_knowledge_record_ids.sql',
  '0004_auth_tables.sql',
  '0005_auth_quota.sql',
  '0006_history.sql',
  '0007_feedback.sql',
  '0008_history_answer_versions.sql',
] as const;

function requireLocalIntegrationUrl(): string {
  if (!integrationUrl) throw new Error('WILD_FORCE_DATABASE_INTEGRATION_URL is required');
  const parsed = new URL(integrationUrl);
  if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) {
    throw new Error('database integration tests only allow localhost');
  }
  if (decodeURIComponent(parsed.pathname.slice(1)) !== 'wild_force_adapter_test') {
    throw new Error('database integration tests require the wild_force_adapter_test database');
  }
  return integrationUrl;
}

async function loadMigrations(): Promise<readonly MigrationDefinition[]> {
  return Promise.all(
    migrationFiles.map(async (filename) => ({
      id: filename.replace(/\.sql$/, ''),
      sql: await readFile(path.join(process.cwd(), 'packages', 'db', 'drizzle', filename), 'utf8'),
    })),
  );
}

describe('Better Auth PostgreSQL adapter against localhost', () => {
  let runtime: ReturnType<typeof createPostgresDrizzleRuntime>;
  let auth: ReturnType<typeof createWildForcePostgresBetterAuth>;
  let routeRuntime: Extract<ReturnType<typeof createAuthRuntime>, { status: 'ready' }>;

  beforeAll(async () => {
    const config = parseDatabaseRuntimeConfig({
      DATABASE_URL: requireLocalIntegrationUrl(),
      DATABASE_SSL_MODE: 'disable',
      DATABASE_POOL_MAX: '2',
    });
    if (config.status !== 'ready') throw new Error('local integration database config is disabled');
    runtime = createPostgresDrizzleRuntime(config);
    await runtime.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await applyMigrations(createPostgresMigrationDriver(runtime), await loadMigrations());

    auth = createWildForcePostgresBetterAuth({
      database: runtime.database,
      schema: betterAuthPostgresSchema,
      baseURL: 'http://localhost:3000',
      secret: 'test-secret-that-is-long-enough',
      isAllowlisted: async (normalizedIdentifier) => {
        const result = await runtime.query(
          'SELECT 1 FROM "auth_allowlist" WHERE "normalized_identifier" = $1 AND "status" = \'active\' LIMIT 1',
          [normalizedIdentifier],
        );
        return result.rows.length === 1;
      },
    });

    const configuredRuntime = createAuthRuntime({
      DATABASE_URL: requireLocalIntegrationUrl(),
      DATABASE_SSL_MODE: 'disable',
      DATABASE_POOL_MAX: '2',
      AUTH_SECRET: 'test-secret-that-is-long-enough',
      AUTH_BASE_URL: 'http://localhost:3000',
    });
    if (configuredRuntime.status !== 'ready') {
      throw new Error('configured auth route runtime did not become ready');
    }
    routeRuntime = configuredRuntime;
  });

  beforeEach(async () => {
    await runtime.query('TRUNCATE "account", "session", "verification", "auth_allowlist", "user" CASCADE;');
  });

  afterAll(async () => {
    await routeRuntime?.close();
    await runtime?.end();
  });

  it('persists a whitelisted registration and resolves its Cookie Session', async () => {
    await runtime.query(
      `INSERT INTO "auth_allowlist" (id, normalized_identifier, channel, added_by)
       VALUES ('allowlist-1', 'demo@wildforce.local', 'email', 'integration-test')`,
    );

    const response = await auth.handler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Demo User',
          email: 'demo@wildforce.local',
          password: 'correct horse battery staple',
        }),
      }),
    );

    expect(response.status).toBe(200);
    const cookie = response.headers.get('set-cookie');
    expect(cookie).toContain('better-auth.session_token=');
    const session = await auth.api.getSession({
      headers: new Headers({ cookie: cookie ?? '' }),
    });
    expect(session?.user.email).toBe('demo@wildforce.local');

    const persisted = await runtime.query(
      'SELECT "email", "email_verified" FROM "user" WHERE "email" = $1',
      ['demo@wildforce.local'],
    );
    expect(persisted.rows).toEqual([{ email: 'demo@wildforce.local', email_verified: false }]);
  });

  it('rejects a non-whitelisted registration without writing a user', async () => {
    const response = await auth.handler(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Blocked User',
          email: 'blocked@wildforce.local',
          password: 'correct horse battery staple',
        }),
      }),
    );

    expect(response.status).toBe(400);
    const persisted = await runtime.query('SELECT count(*)::int AS count FROM "user"');
    expect(persisted.rows).toEqual([{ count: 0 }]);
  });

  it('serves the configured same-origin route, sets a Cookie Session and reads it back', async () => {
    await runtime.query(
      `INSERT INTO "auth_allowlist" (id, normalized_identifier, channel, added_by)
       VALUES ('allowlist-route-1', 'route@wildforce.local', 'email', 'integration-test')`,
    );

    const signUpResponse = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Route User',
          email: 'route@wildforce.local',
          password: 'correct horse battery staple',
        }),
      }),
      'POST',
      routeRuntime,
    );

    expect(signUpResponse.status).toBe(200);
    const cookie = signUpResponse.headers.get('set-cookie');
    expect(cookie).toContain('better-auth.session_token=');

    const sessionResponse = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/get-session', {
        headers: { cookie: cookie ?? '' },
      }),
      'GET',
      routeRuntime,
    );

    expect(sessionResponse.status).toBe(200);
    await expect(sessionResponse.json()).resolves.toMatchObject({
      user: { email: 'route@wildforce.local' },
    });

    const signOutResponse = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/sign-out', {
        method: 'POST',
        headers: { cookie: cookie ?? '' },
      }),
      'POST',
      routeRuntime,
    );
    expect(signOutResponse.status).toBe(200);

    const afterSignOutResponse = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/get-session', {
        headers: { cookie: cookie ?? '' },
      }),
      'GET',
      routeRuntime,
    );
    expect(afterSignOutResponse.status).toBe(200);
    await expect(afterSignOutResponse.json()).resolves.toBeNull();
  });

  it('reads account-scoped history through the configured Cookie Session boundary', async () => {
    await runtime.query(
      `INSERT INTO "auth_allowlist" (id, normalized_identifier, channel, added_by)
       VALUES ('allowlist-history-1', 'history@wildforce.local', 'email', 'integration-test')`,
    );

    const signUpResponse = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'History User',
          email: 'history@wildforce.local',
          password: 'correct horse battery staple',
        }),
      }),
      'POST',
      routeRuntime,
    );
    expect(signUpResponse.status).toBe(200);
    const cookie = signUpResponse.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('better-auth.session_token=');

    const sessionValue = await routeRuntime.sessionReader.api.getSession({
      headers: new Headers({ cookie }),
    });
    expect(sessionValue).toMatchObject({
      user: { email: 'history@wildforce.local' },
    });
    const resolved = sessionValue as {
      user: { id: string };
      session: { id: string; userId: string };
    };
    expect(resolved.session.userId).toBe(resolved.user.id);

    await routeRuntime.historyService.create({
      actor: {
        kind: 'account',
        accountId: resolved.user.id,
        sessionId: resolved.session.id,
      },
      conversationId: 'history-route-1',
      title: '账号历史读取',
      createdAt: '2026-08-11T10:00:00.000Z',
    });

    const response = await handleAccountHistoryList(
      new Request('http://localhost:3000/api/history?identity=other-account', {
        headers: { cookie, 'x-account-id': 'other-account' },
      }),
      routeRuntime,
      { now: () => '2026-08-11T10:01:00.000Z' },
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toMatchObject({
      conversations: [
        {
          conversationId: 'history-route-1',
          accountId: resolved.user.id,
          title: '账号历史读取',
          turns: [],
        },
      ],
    });

    const guestResponse = await handleAccountHistoryList(
      new Request('http://localhost:3000/api/history?identity=account'),
      routeRuntime,
      { now: () => '2026-08-11T10:01:00.000Z' },
    );
    expect(guestResponse.status).toBe(401);
    await expect(guestResponse.json()).resolves.toEqual({
      error: 'AUTH_REQUIRED',
      message: '请先登录后查看账号历史。',
    });
  });

  it('persists feedback and its audit through the configured Cookie Session boundary', async () => {
    await runtime.query(
      `INSERT INTO "auth_allowlist" (id, normalized_identifier, channel, added_by)
       VALUES ('allowlist-feedback-1', 'feedback@wildforce.local', 'email', 'integration-test')`,
    );
    const signUpResponse = await handleAuthRequest(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Feedback User',
          email: 'feedback@wildforce.local',
          password: 'correct horse battery staple',
        }),
      }),
      'POST',
      routeRuntime,
    );
    expect(signUpResponse.status).toBe(200);
    const cookie = signUpResponse.headers.get('set-cookie') ?? '';
    expect(cookie).toContain('better-auth.session_token=');

    const submission = {
      feedbackId: 'feedback-cookie-route-1',
      answerId: 'answer-cookie-route-1',
      conversationId: 'conversation-cookie-route-1',
      question: '新手一周练几次力量训练？',
      answer: '健康成年新手通常可以从每周 2 至 3 次开始。',
      vote: 'down',
      reasons: ['依据不足'],
      note: '希望补充训练量说明。',
      sources: [{
        sourceId: 'source-acsm',
        title: 'ACSM position stand',
        url: 'https://example.com/acsm',
      }],
      modelVersion: 'qwen-integration',
      knowledgeVersion: '2026-08-07.1',
      purposeAcknowledged: true,
      submittedAt: '2026-08-12T18:00:00+08:00',
    };
    const first = await handleAccountFeedbackSubmit(
      new Request('http://localhost:3000/api/feedback?identity=other-account', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie,
          'x-account-id': 'other-account',
        },
        body: JSON.stringify(submission),
      }),
      routeRuntime,
      { now: () => '2026-08-12T10:00:00.000Z' },
    );
    expect(first.status).toBe(201);
    await expect(first.json()).resolves.toEqual({
      feedbackId: submission.feedbackId,
      status: 'submitted',
    });

    const session = await routeRuntime.sessionReader.api.getSession({
      headers: new Headers({ cookie }),
    }) as { user: { id: string } };
    const feedbackRows = await runtime.query(
      'SELECT "account_id", "question", "submitted_at" FROM "feedback_submissions" WHERE "feedback_id" = $1',
      [submission.feedbackId],
    );
    expect(feedbackRows.rows).toHaveLength(1);
    expect(feedbackRows.rows[0]).toMatchObject({
      account_id: session.user.id,
      question: submission.question,
    });
    const auditRows = await runtime.query(
      'SELECT "account_id", "action" FROM "feedback_audits" WHERE "feedback_id" = $1',
      [submission.feedbackId],
    );
    expect(auditRows.rows).toEqual([{ account_id: session.user.id, action: 'submitted' }]);

    const repeated = await handleAccountFeedbackSubmit(
      new Request('http://localhost:3000/api/feedback', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ ...submission, submittedAt: '2026-08-12T10:00:00.000Z' }),
      }),
      routeRuntime,
      { now: () => '2026-08-12T10:00:01.000Z' },
    );
    expect(repeated.status).toBe(200);
    await expect(repeated.json()).resolves.toEqual({
      feedbackId: submission.feedbackId,
      status: 'already-submitted',
    });
  });
});
