import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createPostgresMigrationDriver,
  createPostgresPool,
  type ManagedPostgresPool,
} from '../../packages/db/src/pg-driver';
import {
  applyMigrations,
  MigrationExecutionError,
  type MigrationDefinition,
} from '../../packages/db/src/migrator';
import { parseDatabaseRuntimeConfig } from '../../packages/db/src/runtime';
import { knowledgeSnapshotSchema } from '../../packages/contracts/src/knowledge';
import {
  createPostgresAuthorityCoreKnowledgeStore,
  loadActiveSnapshotFromPostgres,
  projectAuthorityCoreSnapshot,
} from '../../packages/knowledge/src/postgres-store';
import { projectAuthorityCoreClaimSegments } from '../../packages/knowledge/src/postgres-knowledge-index';
import { createPostgresQuotaRepository } from '../../packages/auth/src/postgres-quota-repository';
import { createQuotaService } from '../../packages/auth/src/quota-service';
import { createPostgresHistoryRepositories } from '../../packages/history/src/postgres-repository';
import { createHistoryService } from '../../packages/history/src/service';
import { createPostgresFeedbackRepositories } from '../../packages/feedback/src/postgres-repository';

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
  if (!integrationUrl) {
    throw new Error('WILD_FORCE_DATABASE_INTEGRATION_URL is required for the database integration test');
  }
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

function runLocalProjectionCommand(): Promise<{ code: number; stdout: string; stderr: string }> {
  const environment = { ...process.env, WILD_FORCE_DATABASE_INTEGRATION_URL: integrationUrl };
  delete environment.DATABASE_URL;
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        path.join(process.cwd(), 'scripts', 'knowledge-project-local.mjs'),
        '--version',
        '2026-08-07.1',
      ],
      {
        cwd: process.cwd(),
        env: environment,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.once('error', reject);
    child.once('close', (code) => resolve({ code: code ?? -1, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}

describe('PostgreSQL migration driver against local pgvector', () => {
  let pool: ManagedPostgresPool;

  beforeAll(async () => {
    const config = parseDatabaseRuntimeConfig({
      DATABASE_URL: requireLocalIntegrationUrl(),
      DATABASE_SSL_MODE: 'disable',
      DATABASE_POOL_MAX: '2',
    });
    if (config.status !== 'ready') throw new Error('local integration database config is disabled');
    pool = createPostgresPool(config);
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('applies real migrations, rolls back a failed migration and skips an applied rerun', async () => {
    const driver = createPostgresMigrationDriver(pool);
    const migrations = await loadMigrations();
    const failureProbe = {
      id: '0009_failure_probe',
      sql: 'CREATE TABLE migration_failure_probe (id integer); SELECT 1 / 0;',
    } as const;

    await expect(applyMigrations(driver, [...migrations, failureProbe])).rejects.toMatchObject({
      name: 'MigrationExecutionError',
      migrationId: failureProbe.id,
    } satisfies Partial<MigrationExecutionError>);

    const rolledBack = await pool.query(
      "SELECT to_regclass('public.migration_failure_probe') AS table_name;",
    );
    expect(rolledBack.rows).toEqual([{ table_name: null }]);
    await expect(driver.getAppliedMigrations()).resolves.toHaveLength(9);

    await expect(applyMigrations(driver, migrations)).resolves.toEqual({
      applied: [],
      skipped: migrations.map(({ id }) => id),
    });

    const vectorContract = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM pg_extension WHERE extname = 'vector') AS vector_extension,
        format_type(attribute.atttypid, attribute.atttypmod) AS embedding_type,
        (SELECT count(*)::int FROM pg_indexes
          WHERE schemaname = 'public'
            AND tablename = 'knowledge_embeddings'
            AND indexdef LIKE '%USING hnsw%'
            AND indexdef LIKE '%vector_cosine_ops%') AS hnsw_index
      FROM pg_attribute attribute
      JOIN pg_class relation ON relation.oid = attribute.attrelid
      JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
      WHERE namespace.nspname = 'public'
        AND relation.relname = 'knowledge_embeddings'
        AND attribute.attname = 'embedding'
        AND NOT attribute.attisdropped;
    `);
    expect(vectorContract.rows).toEqual([
      { vector_extension: 1, embedding_type: 'vector(1536)', hnsw_index: 1 },
    ]);
  });

  it('enforces Better Auth foreign keys and allowlist uniqueness', async () => {
    await pool.query(`
      INSERT INTO "user" (id, name, email)
      VALUES ('auth-user-1', 'Auth User', 'demo@wildforce.local');
      INSERT INTO "account" (id, account_id, provider_id, user_id, password)
      VALUES ('auth-account-1', 'demo@wildforce.local', 'credential', 'auth-user-1', 'hashed-password');
      INSERT INTO "session" (id, expires_at, token, user_id)
      VALUES ('auth-session-1', now() + interval '7 days', 'session-token-1', 'auth-user-1');
      INSERT INTO "verification" (id, identifier, value, expires_at)
      VALUES ('auth-verification-1', 'demo@wildforce.local', 'otp-digest', now() + interval '5 minutes');
      INSERT INTO "auth_allowlist" (id, normalized_identifier, channel, added_by)
      VALUES ('allowlist-1', 'demo@wildforce.local', 'email', 'integration-test');
    `);

    await expect(
      pool.query(`
        INSERT INTO "auth_allowlist" (id, normalized_identifier, channel, added_by)
        VALUES ('allowlist-2', 'demo@wildforce.local', 'email', 'integration-test');
      `),
    ).rejects.toMatchObject({ code: '23505' });
    await expect(
      pool.query(`
        INSERT INTO "session" (id, expires_at, token, user_id)
        VALUES ('auth-session-2', now() + interval '7 days', 'session-token-2', 'missing-user');
      `),
    ).rejects.toMatchObject({ code: '23503' });

    await pool.query(`DELETE FROM "user" WHERE id = 'auth-user-1';`);
    const cascaded = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM "account" WHERE user_id = 'auth-user-1') AS accounts,
        (SELECT count(*)::int FROM "session" WHERE user_id = 'auth-user-1') AS sessions;
    `);
    expect(cascaded.rows).toEqual([{ accounts: 0, sessions: 0 }]);
  });

  it('persists quota windows, idempotency, rollback and identity boundaries', async () => {
    const service = createQuotaService(createPostgresQuotaRepository(pool));
    const bucketId = 'guest:quota-window';
    const first = await service.consume({
      identity: 'guest',
      bucketId,
      idempotencyKey: 'request-1',
      now: '2026-08-11T00:00:00.000Z',
    });
    const duplicate = await service.consume({
      identity: 'guest',
      bucketId,
      idempotencyKey: 'request-1',
      now: '2026-08-11T00:00:01.000Z',
    });
    expect(first.decision).toMatchObject({ status: 'allowed', counted: true });
    expect(duplicate.decision).toMatchObject({ status: 'allowed', counted: false });
    expect(duplicate.status.used).toBe(1);

    const afterReset = await service.consume({
      identity: 'guest',
      bucketId,
      idempotencyKey: 'request-after-reset',
      now: '2026-08-11T01:00:00.000Z',
    });
    expect(afterReset.decision).toMatchObject({ status: 'allowed', counted: true });
    expect(afterReset.status.used).toBe(1);

    await expect(
      service.consume({
        identity: 'account',
        bucketId,
        idempotencyKey: 'wrong-identity',
        now: '2026-08-11T01:00:01.000Z',
      }),
    ).rejects.toMatchObject({ code: 'bucket-mismatch' });

    const rollbackBucket = 'guest:quota-rollback';
    const repository = createPostgresQuotaRepository(pool);
    await expect(
      repository.withTransaction(async (transaction) => {
        await transaction.upsert({
          bucketId: rollbackBucket,
          identity: 'guest',
          limit: 10,
          used: 1,
          resetAt: '2026-08-11T02:00:00.000Z',
          updatedAt: '2026-08-11T01:00:00.000Z',
          seenIdempotencyKeys: new Set(['rollback-request']),
        });
        throw new Error('rollback quota transaction');
      }),
    ).rejects.toThrow('rollback quota transaction');
    const residue = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM "auth_quota_buckets" WHERE bucket_id = $1) AS buckets,
         (SELECT count(*)::int FROM "auth_quota_idempotency_keys" WHERE bucket_id = $1) AS keys;`,
      [rollbackBucket],
    );
    expect(residue.rows).toEqual([{ buckets: 0, keys: 0 }]);
  });

  it('serializes concurrent last-slot quota consumption', async () => {
    const service = createQuotaService(createPostgresQuotaRepository(pool));
    const bucketId = 'guest:quota-concurrency';
    const now = '2026-08-11T03:00:00.000Z';
    for (let index = 0; index < 9; index += 1) {
      await service.consume({
        identity: 'guest',
        bucketId,
        idempotencyKey: `warmup-${index}`,
        now,
      });
    }

    const results = await Promise.all([
      service.consume({ identity: 'guest', bucketId, idempotencyKey: 'last-slot-a', now }),
      service.consume({ identity: 'guest', bucketId, idempotencyKey: 'last-slot-b', now }),
    ]);
    expect(results.map((result) => result.decision.status).sort()).toEqual(['allowed', 'blocked']);
    await expect(service.getStatus({ identity: 'guest', bucketId, now })).resolves.toMatchObject({
      used: 10,
      remaining: 0,
    });
  });

  it('persists account history with isolation, rollback, cascade and concurrent appends', async () => {
    await pool.query(`
      INSERT INTO "user" (id, name, email)
      VALUES
        ('history-user-1', 'History User One', 'history-one@wildforce.local'),
        ('history-user-2', 'History User Two', 'history-two@wildforce.local');
    `);
    const repositories = createPostgresHistoryRepositories(pool);
    const service = createHistoryService(repositories);
    const actorOne = { kind: 'account', accountId: 'history-user-1', sessionId: 'history-session-1' } as const;
    const actorTwo = { kind: 'account', accountId: 'history-user-2', sessionId: 'history-session-2' } as const;
    const conversationId = 'history-conversation-1';

    await service.create({
      actor: actorOne,
      conversationId,
      title: '力量训练入门',
      createdAt: '2026-08-12T00:00:00.000Z',
    });
    const initialTurn = {
      turnId: 'history-turn-1',
      question: '新手一周练几次？',
      answerVersions: [{
        answerVersionId: 'history-turn-1',
        ordinal: 0,
        answer: '通常从每周两到三次开始。',
        citations: [],
        outcome: 'answered' as const,
        metadata: { modelVersion: 'integration-model-1', knowledgeVersion: '2026-08-07.1' },
        createdAt: '2026-08-12T00:01:00.000Z',
      }],
      selectedAnswerVersionId: 'history-turn-1',
      createdAt: '2026-08-12T00:01:00.000Z',
    };
    await service.appendTurn(actorOne, conversationId, initialTurn, '2026-08-12T00:01:00.000Z');
    const replayedInitialTurn = await service.appendTurn(actorOne, conversationId, initialTurn, '2026-08-12T00:01:01.000Z');
    expect(replayedInitialTurn.turns).toHaveLength(1);
    expect(replayedInitialTurn.updatedAt).toBe('2026-08-12T00:01:00.000Z');
    await service.reserveVersion({
      actor: actorOne,
      conversationId,
      turnId: initialTurn.turnId,
      clientRequestId: 'history-regenerate-1',
      reservedAt: '2026-08-12T00:01:10.000Z',
    });
    await service.finalizeVersion({
      actor: actorOne,
      conversationId,
      turnId: initialTurn.turnId,
      clientRequestId: 'history-regenerate-1',
      version: {
        answerVersionId: 'history-answer-2',
        answer: '可以先保持每周两到三次，并逐步增加训练量。',
        citations: [],
        outcome: 'answered',
        metadata: { modelVersion: 'integration-model-2', knowledgeVersion: '2026-08-07.1' },
        createdAt: '2026-08-12T00:01:20.000Z',
      },
      completedAt: '2026-08-12T00:01:20.000Z',
    });
    const mirroredVersion = await pool.query(
      'SELECT answer, selected_answer_version_id FROM history_turns WHERE conversation_id = $1 AND turn_id = $2;',
      [conversationId, initialTurn.turnId],
    );
    expect(mirroredVersion.rows).toEqual([{
      answer: '可以先保持每周两到三次，并逐步增加训练量。',
      selected_answer_version_id: 'history-answer-2',
    }]);
    const replayedReservation = await service.reserveVersion({
      actor: actorOne, conversationId, turnId: initialTurn.turnId,
      clientRequestId: 'history-replay', reservedAt: '2026-08-12T00:02:00.000Z',
    });
    await expect(service.reserveVersion({
      actor: actorOne, conversationId, turnId: initialTurn.turnId,
      clientRequestId: 'history-replay', reservedAt: '2026-08-12T00:02:01.000Z',
    })).resolves.toMatchObject({ replayed: true });
    expect(replayedReservation.replayed).toBe(false);
    await service.releaseVersionReservation(actorOne, conversationId, initialTurn.turnId, 'history-replay');
    await service.reserveVersion({
      actor: actorOne, conversationId, turnId: initialTurn.turnId,
      clientRequestId: 'history-expired', reservedAt: '2026-08-12T00:03:00.000Z',
    });
    await expect(service.reserveVersion({
      actor: actorOne, conversationId, turnId: initialTurn.turnId,
      clientRequestId: 'history-after-expiry', reservedAt: '2026-08-12T00:06:00.000Z',
    })).resolves.toMatchObject({ replayed: false });
    await service.releaseVersionReservation(actorOne, conversationId, initialTurn.turnId, 'history-after-expiry');
    await service.reserveVersion({
      actor: actorOne, conversationId, turnId: initialTurn.turnId,
      clientRequestId: 'history-rollback-version', reservedAt: '2026-08-12T00:07:00.000Z',
    });
    await expect(repositories.withTransaction(async ({ answerVersionReservations }) => {
      await answerVersionReservations.finalize({
        conversationId, turnId: initialTurn.turnId, clientRequestId: 'history-rollback-version', accountId: actorOne.accountId,
        version: { answerVersionId: 'history-rollback-answer', answer: '应回滚的回答', citations: [], outcome: 'answered', createdAt: '2026-08-12T00:07:10.000Z' },
        completedAt: '2026-08-12T00:07:10.000Z',
      });
      throw new Error('rollback answer version transaction');
    })).rejects.toThrow('rollback answer version transaction');
    await expect(pool.query('SELECT count(*)::int AS count FROM history_answer_versions WHERE answer_version_id = $1;', ['history-rollback-answer']))
      .resolves.toMatchObject({ rows: [{ count: 0 }] });
    await expect(pool.query('SELECT count(*)::int AS count FROM history_answer_version_reservations WHERE client_request_id = $1;', ['history-rollback-version']))
      .resolves.toMatchObject({ rows: [{ count: 1 }] });
    await service.releaseVersionReservation(actorOne, conversationId, initialTurn.turnId, 'history-rollback-version');
    for (let ordinal = 2; ordinal < 9; ordinal += 1) {
      const requestId = `history-fill-${ordinal}`;
      const timestamp = `2026-08-12T00:08:${String(ordinal).padStart(2, '0')}.000Z`;
      await service.reserveVersion({ actor: actorOne, conversationId, turnId: initialTurn.turnId, clientRequestId: requestId, reservedAt: timestamp });
      await service.finalizeVersion({ actor: actorOne, conversationId, turnId: initialTurn.turnId, clientRequestId: requestId, version: { answerVersionId: `history-answer-${ordinal + 2}`, answer: `版本 ${ordinal}`, citations: [], outcome: 'answered', createdAt: timestamp }, completedAt: timestamp });
    }
    const race = await Promise.allSettled(['history-last-a', 'history-last-b'].map((clientRequestId) => service.reserveVersion({ actor: actorOne, conversationId, turnId: initialTurn.turnId, clientRequestId, reservedAt: '2026-08-12T00:09:00.000Z' })));
    expect(race.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(race.filter((result) => result.status === 'rejected')).toHaveLength(1);
    await expect(service.list(actorOne)).resolves.toHaveLength(1);
    await expect(service.get(actorTwo, conversationId)).rejects.toMatchObject({
      code: 'conversation-not-found',
    });
    await expect(
      service.rename(actorOne, conversationId, '训练频率基础', '2026-08-12T00:10:00.000Z'),
    ).resolves.toMatchObject({ title: '训练频率基础' });

    const rollbackConversationId = 'history-rollback';
    await expect(
      repositories.withTransaction(async ({ conversations }) => {
        await conversations.create({
          conversationId: rollbackConversationId,
          accountId: actorOne.accountId,
          title: '回滚测试',
          status: 'active',
          createdAt: '2026-08-12T00:00:00.000Z',
          updatedAt: '2026-08-12T00:00:00.000Z',
          deletedAt: null,
          turns: [],
        });
        throw new Error('rollback history transaction');
      }),
    ).rejects.toThrow('rollback history transaction');
    const rollbackResidue = await pool.query(
      'SELECT count(*)::int AS count FROM "history_conversations" WHERE "conversation_id" = $1;',
      [rollbackConversationId],
    );
    expect(rollbackResidue.rows).toEqual([{ count: 0 }]);

    const appendAt = '2026-08-12T00:11:00.000Z';
    await Promise.all([
      service.appendTurn(actorOne, conversationId, {
        ...initialTurn,
        turnId: 'history-turn-a',
        question: '并发问题 A',
        answerVersions: [{ ...initialTurn.answerVersions[0], answerVersionId: 'history-turn-a', createdAt: appendAt }],
        selectedAnswerVersionId: 'history-turn-a',
        createdAt: appendAt,
      }, appendAt),
      service.appendTurn(actorOne, conversationId, {
        ...initialTurn,
        turnId: 'history-turn-b',
        question: '并发问题 B',
        answerVersions: [{ ...initialTurn.answerVersions[0], answerVersionId: 'history-turn-b', createdAt: appendAt }],
        selectedAnswerVersionId: 'history-turn-b',
        createdAt: appendAt,
      }, appendAt),
    ]);
    const afterConcurrent = await service.get(actorOne, conversationId);
    expect(afterConcurrent.turns).toHaveLength(3);
    expect(afterConcurrent.turns.map((turn) => turn.turnId).sort()).toEqual([
      'history-turn-1',
      'history-turn-a',
      'history-turn-b',
    ]);

    await service.remove(actorOne, conversationId, '2026-08-12T00:12:00.000Z');
    await expect(service.list(actorOne)).resolves.toEqual([]);
    await pool.query('DELETE FROM "user" WHERE id = $1;', [actorOne.accountId]);
    const cascade = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM "history_conversations" WHERE "account_id" = $1) AS conversations,
         (SELECT count(*)::int FROM "history_turns" turns JOIN "history_conversations" conversations ON conversations.conversation_id = turns.conversation_id WHERE conversations.account_id = $1) AS turns;`,
      [actorOne.accountId],
    );
    expect(cascade.rows).toEqual([{ conversations: 0, turns: 0 }]);
    await pool.query('DELETE FROM "user" WHERE id = $1;', [actorTwo.accountId]);
  });

  it('persists feedback with account isolation, audit atomicity and user-delete cascade', async () => {
    const accountId = 'feedback-user-1';
    await pool.query(
      `INSERT INTO "user" (id, name, email) VALUES ($1, 'Feedback User', 'feedback-user@wildforce.local');`,
      [accountId],
    );
    const repositories = createPostgresFeedbackRepositories(pool);
    const submittedAt = '2026-08-12T00:10:00.000Z';
    const record = {
      accountId,
      createdAt: submittedAt,
      submission: {
        feedbackId: 'feedback-integration-1',
        answerId: 'answer-integration-1',
        conversationId: 'conversation-integration-1',
        question: '一周练几次？',
        answer: '从每周两次开始。',
        vote: 'down' as const,
        reasons: ['依据不足'] as const,
        note: '需要更多依据',
        sources: [],
        modelVersion: 'integration-model-1',
        knowledgeVersion: '2026-08-07.1',
        purposeAcknowledged: true as const,
        submittedAt,
      },
    };
    await repositories.withTransaction(async ({ feedbacks, audits }) => {
      await feedbacks.create(record);
      await audits.append({
        auditId: 'audit-feedback-integration-1',
        feedbackId: record.submission.feedbackId,
        accountId,
        action: 'submitted',
        occurredAt: submittedAt,
      });
    });
    await expect(repositories.feedbacks.findByIdForAccount(accountId, record.submission.feedbackId)).resolves.toMatchObject({
      accountId,
      submission: { feedbackId: record.submission.feedbackId },
    });
    await expect(repositories.feedbacks.findByIdForAccount('other-account', record.submission.feedbackId)).resolves.toBeNull();
    await expect(
      repositories.withTransaction(async ({ feedbacks }) => {
        await feedbacks.create({ ...record, submission: { ...record.submission, feedbackId: 'feedback-rollback' } });
        throw new Error('rollback feedback transaction');
      }),
    ).rejects.toThrow('rollback feedback transaction');
    await expect(
      pool.query('SELECT count(*)::int AS count FROM "feedback_submissions" WHERE "feedback_id" = $1;', ['feedback-rollback']),
    ).resolves.toEqual({ rows: [{ count: 0 }] });
    await expect(
      repositories.feedbacks.create(record),
    ).rejects.toMatchObject({ code: 'feedback-exists' });
    await pool.query('DELETE FROM "user" WHERE id = $1;', [accountId]);
    const cascade = await pool.query(
      `SELECT
         (SELECT count(*)::int FROM "feedback_submissions" WHERE "account_id" = $1) AS feedback,
         (SELECT count(*)::int FROM "feedback_audits" WHERE "account_id" = $1) AS audits;`,
      [accountId],
    );
    expect(cascade.rows).toEqual([{ feedback: 0, audits: 0 }]);
  });

  it('projects and reads the authority-core snapshot idempotently', async () => {
    const snapshot = knowledgeSnapshotSchema.parse(
      JSON.parse(
        await readFile(
          path.join(
            process.cwd(),
            'content',
            'knowledge',
            'published',
            '2026-08-07.1',
            'snapshot.json',
          ),
          'utf8',
        ),
      ) as unknown,
    );

    const commandResult = await runLocalProjectionCommand();
    expect(commandResult.code).toBe(0);
    expect(commandResult.stderr).toBe('');
    expect(JSON.parse(commandResult.stdout)).toEqual({
      counts: { claims: 13, contentItems: 25, evidenceRelations: 37, reviews: 39, sources: 25 },
      mode: 'postgres-local',
      snapshotVersion: '2026-08-07.1',
      status: 'projected',
    });

    await expect(projectAuthorityCoreSnapshot(pool, snapshot)).resolves.toMatchObject({
      snapshotVersion: '2026-08-07.1',
      counts: { sources: 25, contentItems: 25, claims: 13, evidenceRelations: 37, reviews: 39 },
    });
    await expect(projectAuthorityCoreSnapshot(pool, snapshot)).resolves.toMatchObject({
      snapshotVersion: '2026-08-07.1',
    });
    await expect(projectAuthorityCoreClaimSegments(pool, snapshot)).resolves.toEqual({
      snapshotVersion: '2026-08-07.1',
      segmentCount: 13,
    });

    const counts = await pool.query(`
      SELECT
        (SELECT count(*)::int FROM knowledge_sources) AS sources,
        (SELECT count(*)::int FROM knowledge_content_items) AS content_items,
        (SELECT count(*)::int FROM knowledge_claims) AS claims,
        (SELECT count(*)::int FROM knowledge_evidence_relations) AS evidence_relations,
        (SELECT count(*)::int FROM knowledge_reviews) AS reviews;
    `);
    expect(counts.rows).toEqual([
      { sources: 25, content_items: 25, claims: 13, evidence_relations: 37, reviews: 39 },
    ]);
    const segmentCounts = await pool.query(`
      SELECT count(*)::int AS segments
      FROM knowledge_segments
      WHERE snapshot_version = '2026-08-07.1' AND parent_type = 'claim' AND segmenter_version = 'claim-v1';
    `);
    expect(segmentCounts.rows).toEqual([{ segments: 13 }]);

    const loaded = await loadActiveSnapshotFromPostgres(pool);
    expect(loaded.manifest.version).toBe(snapshot.manifest.version);
    expect(loaded.manifest.snapshotFingerprint).toBe(snapshot.manifest.snapshotFingerprint);
    expect(loaded).toEqual(snapshot);
    expect(loaded.claims).toEqual(snapshot.claims);
    expect(loaded.contentItems).toEqual(snapshot.contentItems);

    let vectorRetrievalCalls = 0;
    const store = createPostgresAuthorityCoreKnowledgeStore(pool, {
      vectorRetriever: {
        async retrieve(input) {
          vectorRetrievalCalls += 1;
          expect(input.snapshotVersion).toBe(snapshot.manifest.version);
          expect(input.allowedClaimIds).toContain('claim-training-frequency');
          return [{ claimId: 'claim-training-frequency', similarity: 1 }];
        },
      },
    });
    expect(store.mode).toBe('postgres-local');
    const result = await store.search({ query: '每周练几次', limit: 3 });
    expect(result.outcome).toBe('matched');
    if (result.outcome === 'matched') {
      expect(result.snapshotVersion).toBe('2026-08-07.1');
      expect(result.results[0]?.claim.id).toBe('claim-training-frequency');
    }
    expect(vectorRetrievalCalls).toBe(1);

    await pool.query(
      `UPDATE knowledge_snapshots SET snapshot_fingerprint = $1 WHERE version = $2`,
      [`sha256:${'0'.repeat(64)}`, snapshot.manifest.version],
    );
    await expect(projectAuthorityCoreSnapshot(pool, snapshot)).rejects.toThrow(
      `snapshot version ${snapshot.manifest.version} is immutable`,
    );
    await expect(loadActiveSnapshotFromPostgres(pool)).rejects.toThrow(
      'projected knowledge snapshot fingerprint does not match',
    );
  });
});
