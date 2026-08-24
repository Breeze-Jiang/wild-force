import {
  feedbackSubmissionSchema,
  type FeedbackSubmission,
} from '@wild-force/contracts/feedback';
import {
  type FeedbackRecord,
  type FeedbackRepositories,
  type FeedbackRepositoryErrorCode,
} from './repository';

export type FeedbackActor =
  | { kind: 'guest' }
  | { kind: 'account'; accountId: string; sessionId: string };

export type SubmitFeedbackInput = {
  actor: FeedbackActor;
  submission: FeedbackSubmission;
  submittedAt?: string;
};

export type FeedbackServiceErrorCode =
  | 'invalid-submission'
  | 'unauthorized'
  | FeedbackRepositoryErrorCode;

export class FeedbackServiceError extends Error {
  readonly code: FeedbackServiceErrorCode;

  constructor(code: FeedbackServiceErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'FeedbackServiceError';
    this.code = code;
  }
}

function normalizeTimestamp(value: string | undefined): string {
  const timestamp = value ?? new Date().toISOString();
  if (!Number.isFinite(Date.parse(timestamp))) {
    throw new FeedbackServiceError('invalid-submission', '反馈时间无效');
  }
  return timestamp;
}

export function createFeedbackService(
  repositories: FeedbackRepositories,
  now: () => string = () => new Date().toISOString(),
) {
  return {
    async submit(input: SubmitFeedbackInput): Promise<FeedbackRecord> {
      if (input.actor.kind !== 'account' || !input.actor.accountId || !input.actor.sessionId) {
        throw new FeedbackServiceError('unauthorized', '游客反馈不能进入持久化边界');
      }

      let submission: FeedbackSubmission;
      try {
        submission = feedbackSubmissionSchema.parse(input.submission);
      } catch (cause) {
        throw new FeedbackServiceError('invalid-submission', '反馈内容无法验证', { cause });
      }

      const submittedAt = normalizeTimestamp(input.submittedAt ?? now());
      const record: FeedbackRecord = {
        accountId: input.actor.accountId,
        createdAt: submittedAt,
        submission,
      };
      const audit = {
        auditId: `audit-${submission.feedbackId}`,
        feedbackId: submission.feedbackId,
        accountId: input.actor.accountId,
        action: 'submitted' as const,
        occurredAt: submittedAt,
      };

      try {
        return await repositories.withTransaction(async (transaction) => {
          const existing = await transaction.feedbacks.findById(submission.feedbackId);
          if (existing) {
            throw new FeedbackServiceError('feedback-exists', '这条反馈已经提交过');
          }
          const saved = await transaction.feedbacks.create(record);
          await transaction.audits.append(audit);
          return saved;
        });
      } catch (error) {
        if (error instanceof FeedbackServiceError) throw error;
        throw new FeedbackServiceError(
          error instanceof Error && 'code' in error
            ? (error as { code: FeedbackRepositoryErrorCode }).code
            : 'invalid-record',
          '反馈提交失败，请稍后重试',
          { cause: error },
        );
      }
    },
  };
}
