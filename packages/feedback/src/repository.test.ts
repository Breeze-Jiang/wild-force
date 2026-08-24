import { describe, expect, it } from 'vitest';
import type { FeedbackSubmission } from '@wild-force/contracts/feedback';
import { createInMemoryFeedbackRepositories } from './repository';

const baseSubmission: FeedbackSubmission = {
  feedbackId: 'feedback-1',
  answerId: 'answer-1',
  question: '新手一周练几次？',
  answer: '可以从每周 2–3 次开始。',
  vote: 'down',
  reasons: ['依据不足'],
  note: '',
  sources: [],
  modelVersion: 'fake-model-1',
  knowledgeVersion: '2026-08-07.1',
  purposeAcknowledged: true,
  submittedAt: '2026-08-10T10:00:00.000Z',
};

function record(accountId = 'account-1') {
  return { accountId, createdAt: baseSubmission.submittedAt, submission: baseSubmission };
}

function audit(feedbackId = 'feedback-1', accountId = 'account-1') {
  return {
    auditId: `audit-${feedbackId}`,
    feedbackId,
    accountId,
    action: 'submitted' as const,
    occurredAt: baseSubmission.submittedAt,
  };
}

describe('in-memory feedback repositories', () => {
  it('commits feedback and audit atomically', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    await repositories.withTransaction(async (transaction) => {
      await transaction.feedbacks.create(record());
      await transaction.audits.append(audit());
    });
    expect(await repositories.feedbacks.findById('feedback-1')).toMatchObject(record());
    expect(await repositories.audits.findByFeedbackId('feedback-1')).toMatchObject(audit());
  });

  it('rolls back feedback when audit append fails', async () => {
    const repositories = createInMemoryFeedbackRepositories({ failAuditForFeedbackId: 'feedback-1' });
    await expect(repositories.withTransaction(async (transaction) => {
      await transaction.feedbacks.create(record());
      await transaction.audits.append(audit());
    })).rejects.toMatchObject({ code: 'audit-failure' });
    expect(await repositories.feedbacks.findById('feedback-1')).toBeNull();
    expect(await repositories.audits.findByFeedbackId('feedback-1')).toBeNull();
  });

  it('rejects duplicate feedback ids and does not overwrite the first record', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    await repositories.withTransaction(async (transaction) => {
      await transaction.feedbacks.create(record());
      await transaction.audits.append(audit());
    });
    await expect(repositories.withTransaction(async (transaction) => {
      await transaction.feedbacks.create(record('account-2'));
    })).rejects.toMatchObject({ code: 'feedback-exists' });
    expect((await repositories.feedbacks.findById('feedback-1'))?.accountId).toBe('account-1');
  });

  it('detects an outside write during a transaction', async () => {
    const repositories = createInMemoryFeedbackRepositories();
    let release!: () => void;
    const pause = new Promise<void>((resolve) => { release = resolve; });
    const transaction = repositories.withTransaction(async (view) => {
      await view.feedbacks.findById('missing');
      await pause;
      await view.feedbacks.create(record());
    });
    await Promise.resolve();
    await repositories.feedbacks.create({
      ...record('outside-account'),
      submission: { ...baseSubmission, feedbackId: 'feedback-outside', answerId: 'answer-outside' },
    });
    release();
    await expect(transaction).rejects.toMatchObject({ code: 'transaction-conflict' });
    expect(await repositories.feedbacks.findById('feedback-1')).toBeNull();
    expect(await repositories.feedbacks.findById('feedback-outside')).not.toBeNull();
  });
});
