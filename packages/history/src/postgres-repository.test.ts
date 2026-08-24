import { describe, expect, it } from 'vitest';
import {
  createPostgresHistoryRepositories,
  type PostgresHistoryPool,
} from './postgres-repository';

const conversationRow = {
  conversation_id: 'conversation-1',
  account_id: 'account-1',
  title: '力量训练入门',
  status: 'active',
  created_at: '2026-08-12T00:00:00.000Z',
  updated_at: '2026-08-12T00:01:00.000Z',
  deleted_at: null,
};

const turnRow = {
  turn_id: 'turn-1',
  question: '新手一周练几次？',
  selected_answer_version_id: 'answer-1',
  created_at: '2026-08-12T00:01:00.000Z',
  ordinal: 0,
};

const versionRow = {
  turn_id: 'turn-1',
  answer_version_id: 'answer-1',
  answer: '通常从每周两到三次开始。',
  citations: [],
  outcome: 'answered',
  metadata: null,
  created_at: '2026-08-12T00:01:00.000Z',
  ordinal: 0,
};

function createFakePool(options: { malformedJson?: boolean } = {}): PostgresHistoryPool & {
  statements: string[];
  values: unknown[][];
} {
  const statements: string[] = [];
  const values: unknown[][] = [];
  const query = async (sql: string, parameters?: readonly unknown[]) => {
    statements.push(sql);
    values.push(parameters ? [...parameters] : []);
    if (sql.includes('FROM "history_conversations"')) return { rows: [conversationRow] };
    if (sql.includes('FROM "history_answer_versions"')) {
      return { rows: [{ ...versionRow, citations: options.malformedJson ? '{invalid' : versionRow.citations }] };
    }
    if (sql.includes('FROM "history_turns"')) return { rows: [turnRow] };
    return { rows: [] };
  };
  return {
    statements,
    values,
    query,
    async connect() {
      return { query, release() {} };
    },
  };
}

describe('PostgreSQL history repository', () => {
  it('rejects malformed pools at construction time', () => {
    expect(() => createPostgresHistoryRepositories({} as never)).toThrow('pool is invalid');
  });

  it('maps turns and preserves account-scoped query parameters', async () => {
    const pool = createFakePool();
    const repositories = createPostgresHistoryRepositories(pool);
    await expect(repositories.conversations.findByIdForAccount('account-1', 'conversation-1')).resolves.toEqual({
      conversationId: 'conversation-1',
      accountId: 'account-1',
      title: '力量训练入门',
      status: 'active',
      createdAt: '2026-08-12T00:00:00.000Z',
      updatedAt: '2026-08-12T00:01:00.000Z',
      deletedAt: null,
      turns: [{
        turnId: 'turn-1',
        question: '新手一周练几次？',
        answerVersions: [{
          answerVersionId: 'answer-1',
          ordinal: 0,
          answer: '通常从每周两到三次开始。',
          citations: [],
          outcome: 'answered',
          createdAt: '2026-08-12T00:01:00.000Z',
        }],
        selectedAnswerVersionId: 'answer-1',
        createdAt: '2026-08-12T00:01:00.000Z',
      }],
    });
    expect(pool.values.some((parameters) => parameters.includes('account-1'))).toBe(true);
  });

  it('uses parameterized writes and commits the transaction', async () => {
    const pool = createFakePool();
    const repositories = createPostgresHistoryRepositories(pool);
    await repositories.conversations.create({
      conversationId: 'conversation-1',
      accountId: 'account-1',
      title: '力量训练入门',
      status: 'active',
      createdAt: '2026-08-12T00:00:00.000Z',
      updatedAt: '2026-08-12T00:00:00.000Z',
      deletedAt: null,
      turns: [],
    });
    expect(pool.statements[0]).toBe('BEGIN');
    expect(pool.statements.some((statement) => statement.includes('INSERT INTO "history_conversations"'))).toBe(true);
    expect(pool.values.some((parameters) => parameters.includes('account-1'))).toBe(true);
    expect(pool.statements.at(-1)).toBe('COMMIT');
  });

  it('fails closed on malformed JSON rows', async () => {
    const repositories = createPostgresHistoryRepositories(createFakePool({ malformedJson: true }));
    await expect(repositories.conversations.findById('conversation-1')).rejects.toMatchObject({
      code: 'invalid-record',
    });
  });

  it('rolls back all statements when the transaction callback fails', async () => {
    const pool = createFakePool();
    const repositories = createPostgresHistoryRepositories(pool);
    await expect(
      repositories.withTransaction(async () => {
        throw new Error('abort history transaction');
      }),
    ).rejects.toThrow('abort history transaction');
    expect(pool.statements[0]).toBe('BEGIN');
    expect(pool.statements.at(-1)).toBe('ROLLBACK');
    expect(pool.statements).not.toContain('COMMIT');
  });
});
