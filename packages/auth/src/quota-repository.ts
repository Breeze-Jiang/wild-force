export type AuthQuotaRepositoryErrorCode = 'invalid-record' | 'transaction-conflict';

export type AuthQuotaRepositoryOperation = 'find' | 'upsert' | 'run-transaction';

export class AuthQuotaRepositoryError extends Error {
  readonly code: AuthQuotaRepositoryErrorCode;
  readonly operation: AuthQuotaRepositoryOperation;

  constructor(
    code: AuthQuotaRepositoryErrorCode,
    operation: AuthQuotaRepositoryOperation,
    message: string,
  ) {
    super(message);
    this.name = 'AuthQuotaRepositoryError';
    this.code = code;
    this.operation = operation;
  }
}

export type QuotaIdentity = 'guest' | 'account';

export type QuotaBucketRecord = {
  bucketId: string;
  identity: QuotaIdentity;
  limit: number;
  used: number;
  resetAt: string;
  seenIdempotencyKeys: ReadonlySet<string>;
  updatedAt: string;
};

export type QuotaRepositoryTransactionView = {
  find(bucketId: string): Promise<QuotaBucketRecord | null>;
  upsert(record: QuotaBucketRecord): Promise<QuotaBucketRecord>;
};

export type QuotaRepository = QuotaRepositoryTransactionView & {
  withTransaction<T>(operation: (transaction: QuotaRepositoryTransactionView) => Promise<T>): Promise<T>;
};

type QuotaState = Map<string, QuotaBucketRecord>;

function isTimestamp(value: string): boolean {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isNonBlank(value: string): boolean {
  return typeof value === 'string' && value.length > 0 && value.trim() === value;
}

function cloneRecord(record: QuotaBucketRecord): QuotaBucketRecord {
  return { ...record, seenIdempotencyKeys: new Set(record.seenIdempotencyKeys) };
}

export function validateQuotaBucketRecord(record: QuotaBucketRecord): void {
  const updatedAt = Date.parse(record.updatedAt);
  const resetAt = Date.parse(record.resetAt);
  const keys = [...record.seenIdempotencyKeys];
  if (
    !isNonBlank(record.bucketId) ||
    (record.identity !== 'guest' && record.identity !== 'account') ||
    !Number.isInteger(record.limit) ||
    record.limit <= 0 ||
    !Number.isInteger(record.used) ||
    record.used < 0 ||
    record.used > record.limit ||
    !isTimestamp(record.resetAt) ||
    !isTimestamp(record.updatedAt) ||
    resetAt <= updatedAt ||
    keys.some((key) => !isNonBlank(key)) ||
    new Set(keys).size !== keys.length ||
    keys.length > record.used
  ) {
    throw new AuthQuotaRepositoryError(
      'invalid-record',
      'upsert',
      'quota bucket record is invalid',
    );
  }
}

function cloneState(state: QuotaState): QuotaState {
  return new Map([...state].map(([bucketId, record]) => [bucketId, cloneRecord(record)]));
}

function createView(getState: () => QuotaState, onMutation: () => void): QuotaRepositoryTransactionView {
  return {
    async find(bucketId) {
      if (!isNonBlank(bucketId)) {
        throw new AuthQuotaRepositoryError('invalid-record', 'find', 'bucket id must not be blank');
      }
      const found = getState().get(bucketId);
      return found ? cloneRecord(found) : null;
    },
    async upsert(record) {
      validateQuotaBucketRecord(record);
      getState().set(record.bucketId, cloneRecord(record));
      onMutation();
      return cloneRecord(record);
    },
  };
}

export function createInMemoryQuotaRepository(
  initialRecords: readonly QuotaBucketRecord[] = [],
): QuotaRepository {
  const state: QuotaState = new Map();
  for (const record of initialRecords) {
    validateQuotaBucketRecord(record);
    if (state.has(record.bucketId)) {
      throw new AuthQuotaRepositoryError('invalid-record', 'upsert', 'duplicate quota bucket id');
    }
    state.set(record.bucketId, cloneRecord(record));
  }

  let revision = 0;
  let transactionTail = Promise.resolve();
  const repositories = createView(
    () => state,
    () => {
      revision += 1;
    },
  );

  async function withTransaction<T>(
    operation: (transaction: QuotaRepositoryTransactionView) => Promise<T>,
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
      const result = await operation(createView(() => transactionState, () => undefined));
      if (revision !== baselineRevision) {
        throw new AuthQuotaRepositoryError(
          'transaction-conflict',
          'run-transaction',
          'quota transaction base changed during operation',
        );
      }
      state.clear();
      for (const [bucketId, record] of transactionState) state.set(bucketId, cloneRecord(record));
      revision += 1;
      return result;
    } finally {
      release();
    }
  }

  return { ...repositories, withTransaction };
}
