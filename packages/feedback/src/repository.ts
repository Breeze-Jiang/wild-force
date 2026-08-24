import {
  feedbackSubmissionSchema,
  type FeedbackSubmission,
} from '@wild-force/contracts/feedback';

export type FeedbackRecord = {
  accountId: string;
  createdAt: string;
  submission: FeedbackSubmission;
};

export type FeedbackAuditRecord = {
  auditId: string;
  feedbackId: string;
  accountId: string;
  action: 'submitted';
  occurredAt: string;
};

export type FeedbackRepositoryErrorCode =
  | 'invalid-record'
  | 'feedback-exists'
  | 'feedback-not-found'
  | 'audit-exists'
  | 'audit-failure'
  | 'transaction-conflict';

export type FeedbackRepositoryOperation =
  | 'create-feedback'
  | 'find-feedback'
  | 'append-audit'
  | 'find-audit'
  | 'run-transaction';

export class FeedbackRepositoryError extends Error {
  readonly code: FeedbackRepositoryErrorCode;
  readonly operation: FeedbackRepositoryOperation;

  constructor(
    code: FeedbackRepositoryErrorCode,
    operation: FeedbackRepositoryOperation,
    message: string,
  ) {
    super(message);
    this.name = 'FeedbackRepositoryError';
    this.code = code;
    this.operation = operation;
  }
}

export type FeedbackSubmissionRepository = {
  findById(feedbackId: string): Promise<FeedbackRecord | null>;
  findByIdForAccount(accountId: string, feedbackId: string): Promise<FeedbackRecord | null>;
  create(record: FeedbackRecord): Promise<FeedbackRecord>;
};

export type FeedbackAuditRepository = {
  findByFeedbackId(feedbackId: string): Promise<FeedbackAuditRecord | null>;
  append(record: FeedbackAuditRecord): Promise<FeedbackAuditRecord>;
};

export type FeedbackRepositoryTransactionView = {
  feedbacks: FeedbackSubmissionRepository;
  audits: FeedbackAuditRepository;
};

export type FeedbackRepositories = FeedbackRepositoryTransactionView & {
  withTransaction<T>(
    operation: (repositories: FeedbackRepositoryTransactionView) => Promise<T>,
  ): Promise<T>;
};

export type InMemoryFeedbackRepositoryOptions = {
  failAuditForFeedbackId?: string;
};

function isNonBlank(value: string): boolean {
  return value.length > 0 && value.trim() === value;
}

function isTimestamp(value: string): boolean {
  return Number.isFinite(Date.parse(value));
}

function cloneFeedback(record: FeedbackRecord): FeedbackRecord {
  return {
    accountId: record.accountId,
    createdAt: record.createdAt,
    submission: {
      ...record.submission,
      reasons: [...record.submission.reasons],
      sources: record.submission.sources.map((source) => ({ ...source })),
    },
  };
}

function cloneAudit(record: FeedbackAuditRecord): FeedbackAuditRecord {
  return { ...record };
}

function validateFeedback(record: FeedbackRecord): void {
  try {
    feedbackSubmissionSchema.parse(record.submission);
  } catch {
    throw new FeedbackRepositoryError(
      'invalid-record',
      'create-feedback',
      'feedback submission is invalid',
    );
  }
  if (!isNonBlank(record.accountId) || !isTimestamp(record.createdAt)) {
    throw new FeedbackRepositoryError(
      'invalid-record',
      'create-feedback',
      'feedback record metadata is invalid',
    );
  }
}

function validateAudit(record: FeedbackAuditRecord): void {
  if (
    !isNonBlank(record.auditId) ||
    !isNonBlank(record.feedbackId) ||
    !isNonBlank(record.accountId) ||
    record.action !== 'submitted' ||
    !isTimestamp(record.occurredAt)
  ) {
    throw new FeedbackRepositoryError(
      'invalid-record',
      'append-audit',
      'feedback audit record is invalid',
    );
  }
}

type InMemoryFeedbackState = {
  feedbackById: Map<string, FeedbackRecord>;
  auditByFeedbackId: Map<string, FeedbackAuditRecord>;
  auditIdToFeedbackId: Map<string, string>;
};

function cloneState(state: InMemoryFeedbackState): InMemoryFeedbackState {
  return {
    feedbackById: new Map(
      [...state.feedbackById].map(([id, record]) => [id, cloneFeedback(record)]),
    ),
    auditByFeedbackId: new Map(
      [...state.auditByFeedbackId].map(([id, record]) => [id, cloneAudit(record)]),
    ),
    auditIdToFeedbackId: new Map(state.auditIdToFeedbackId),
  };
}

function createView(
  getState: () => InMemoryFeedbackState,
  options: InMemoryFeedbackRepositoryOptions,
  onMutation: () => void,
): FeedbackRepositoryTransactionView {
  const feedbacks: FeedbackSubmissionRepository = {
    async findById(feedbackId) {
      const record = getState().feedbackById.get(feedbackId);
      return record ? cloneFeedback(record) : null;
    },
    async findByIdForAccount(accountId, feedbackId) {
      const record = getState().feedbackById.get(feedbackId);
      return record && record.accountId === accountId ? cloneFeedback(record) : null;
    },
    async create(record) {
      validateFeedback(record);
      const state = getState();
      const feedbackId = record.submission.feedbackId;
      if (state.feedbackById.has(feedbackId)) {
        throw new FeedbackRepositoryError(
          'feedback-exists',
          'create-feedback',
          'feedback already exists',
        );
      }
      state.feedbackById.set(feedbackId, cloneFeedback(record));
      onMutation();
      return cloneFeedback(record);
    },
  };

  const audits: FeedbackAuditRepository = {
    async findByFeedbackId(feedbackId) {
      const record = getState().auditByFeedbackId.get(feedbackId);
      return record ? cloneAudit(record) : null;
    },
    async append(record) {
      validateAudit(record);
      const state = getState();
      if (!state.feedbackById.has(record.feedbackId)) {
        throw new FeedbackRepositoryError(
          'feedback-not-found',
          'append-audit',
          'feedback does not exist',
        );
      }
      if (options.failAuditForFeedbackId === record.feedbackId) {
        throw new FeedbackRepositoryError(
          'audit-failure',
          'append-audit',
          'audit write failed',
        );
      }
      if (
        state.auditByFeedbackId.has(record.feedbackId) ||
        state.auditIdToFeedbackId.has(record.auditId)
      ) {
        throw new FeedbackRepositoryError(
          'audit-exists',
          'append-audit',
          'feedback audit already exists',
        );
      }
      state.auditByFeedbackId.set(record.feedbackId, cloneAudit(record));
      state.auditIdToFeedbackId.set(record.auditId, record.feedbackId);
      onMutation();
      return cloneAudit(record);
    },
  };

  return { feedbacks, audits };
}

export function createInMemoryFeedbackRepositories(
  options: InMemoryFeedbackRepositoryOptions = {},
): FeedbackRepositories {
  let state: InMemoryFeedbackState = {
    feedbackById: new Map(),
    auditByFeedbackId: new Map(),
    auditIdToFeedbackId: new Map(),
  };
  let revision = 0;
  let transactionTail = Promise.resolve();
  const repositories = createView(() => state, options, () => { revision += 1; });

  async function withTransaction<T>(
    operation: (repositories: FeedbackRepositoryTransactionView) => Promise<T>,
  ): Promise<T> {
    const previous = transactionTail;
    let release!: () => void;
    transactionTail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;

    const baselineRevision = revision;
    const transactionState = cloneState(state);
    try {
      const result = await operation(createView(() => transactionState, options, () => undefined));
      if (revision !== baselineRevision) {
        throw new FeedbackRepositoryError(
          'transaction-conflict',
          'run-transaction',
          'transaction base changed during operation',
        );
      }
      state = transactionState;
      revision += 1;
      return result;
    } finally {
      release();
    }
  }

  return { ...repositories, withTransaction };
}
