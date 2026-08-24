import { describe, expect, it } from 'vitest';
import { createPostgresFeedbackRepositories } from './postgres-repository';

const submission = {
  feedbackId: 'feedback-1',
  answerId: 'answer-1',
  conversationId: 'conversation-1',
  question: '一周练几次？',
  answer: '根据当前证据，先从每周两次开始。',
  vote: 'up' as const,
  reasons: [],
  note: '',
  sources: [{ sourceId: 'source-1', title: '官方指南', url: 'https://example.com/source' }],
  modelVersion: 'fake-model-v1',
  knowledgeVersion: '2026-08-07.1',
  purposeAcknowledged: true as const,
  submittedAt: '2026-08-12T00:00:00.000Z',
};

function createFakePool() {
  const queries: Array<{ sql: string; values: readonly unknown[] }> = [];
  const rows = new Map<string, Record<string, unknown>>();
  const clients = {
    async query(sql: string, values: readonly unknown[] = []) {
      queries.push({ sql, values });
      if (sql.includes('SELECT') && sql.includes('feedback_submissions')) {
        const id = values[values.length - 1] as string;
        const row = rows.get(id);
        if (sql.includes('"account_id" = $1') && row?.account_id !== values[0]) {
          return { rows: [] };
        }
        return { rows: row ? [row] : [] };
      }
      if (sql.startsWith('INSERT INTO "feedback_submissions"')) {
        if (rows.has(values[0] as string)) {
          throw Object.assign(new Error('duplicate'), { code: '23505' });
        }
        rows.set(values[0] as string, {
          feedback_id: values[0],
          account_id: values[1],
          answer_id: values[2],
          conversation_id: values[3],
          question: values[4],
          answer: values[5],
          vote: values[6],
          reasons: JSON.parse(values[7] as string),
          note: values[8],
          sources: JSON.parse(values[9] as string),
          model_version: values[10],
          knowledge_version: values[11],
          purpose_acknowledged: values[12],
          submitted_at: values[13],
          created_at: values[14],
        });
      }
      return { rows: [] };
    },
    release() {},
  };
  return {
    queries,
    rows,
    async query(sql: string, values: readonly unknown[] = []) {
      return clients.query(sql, values);
    },
    async connect() {
      return clients;
    },
  };
}

describe('postgres feedback repository', () => {
  it('writes parameterized feedback and scopes reads by account', async () => {
    const pool = createFakePool();
    const repositories = createPostgresFeedbackRepositories(pool);
    await repositories.withTransaction(async ({ feedbacks, audits }) => {
      await feedbacks.create({ accountId: 'account-1', createdAt: submission.submittedAt, submission });
      await audits.append({
        auditId: 'audit-feedback-1',
        feedbackId: submission.feedbackId,
        accountId: 'account-1',
        action: 'submitted',
        occurredAt: submission.submittedAt,
      });
    });
    expect(await repositories.feedbacks.findByIdForAccount('account-1', submission.feedbackId)).not.toBeNull();
    expect(await repositories.feedbacks.findByIdForAccount('account-2', submission.feedbackId)).toBeNull();
    expect(pool.queries.some(({ sql }) => sql.includes('$1'))).toBe(true);
    expect(pool.queries.some(({ sql }) => sql.includes('pg_advisory_xact_lock'))).toBe(true);
  });

  it('maps duplicate feedback to a stable repository error', async () => {
    const pool = createFakePool();
    const repositories = createPostgresFeedbackRepositories(pool);
    await repositories.feedbacks.create({ accountId: 'account-1', createdAt: submission.submittedAt, submission });
    await expect(
      repositories.feedbacks.create({ accountId: 'account-1', createdAt: submission.submittedAt, submission }),
    ).rejects.toMatchObject({ code: 'feedback-exists' });
  });

  it('rolls back the transaction when the callback fails', async () => {
    const pool = createFakePool();
    const repositories = createPostgresFeedbackRepositories(pool);
    await expect(
      repositories.withTransaction(async ({ feedbacks }) => {
        await feedbacks.create({ accountId: 'account-1', createdAt: submission.submittedAt, submission });
        throw new Error('audit failure');
      }),
    ).rejects.toThrow('audit failure');
    expect(pool.queries.some(({ sql }) => sql === 'ROLLBACK')).toBe(true);
  });

  it('fails closed for malformed rows', async () => {
    const pool = createFakePool();
    pool.rows.set('feedback-1', {
      feedback_id: 'feedback-1',
      account_id: 'account-1',
      answer_id: 'answer-1',
      question: 'bad',
      answer: 'bad',
      vote: 'up',
      reasons: 'not-json-array',
      note: '',
      sources: [],
      model_version: 'fake',
      knowledge_version: '2026-08-07.1',
      purpose_acknowledged: true,
      submitted_at: '2026-08-12T00:00:00.000Z',
      created_at: '2026-08-12T00:00:00.000Z',
    });
    const repositories = createPostgresFeedbackRepositories(pool);
    await expect(repositories.feedbacks.findById('feedback-1')).rejects.toMatchObject({ code: 'invalid-record' });
  });
});
