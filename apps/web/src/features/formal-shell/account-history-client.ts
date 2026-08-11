import {
  historyApiErrorSchema,
  historyListResponseSchema,
  type ConversationRecord,
} from '@wild-force/contracts/history';

export type AccountHistoryReadResult =
  | {
      status: 'remote-readonly';
      conversations: readonly ConversationRecord[];
    }
  | { status: 'demo-fallback' }
  | { status: 'auth-required' }
  | { status: 'aborted' }
  | { status: 'error'; message: string };

export type AccountHistoryReadInput = {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
};

const HISTORY_READ_ERROR = '账号历史暂时无法读取，请稍后重试。';

function errorResult(): AccountHistoryReadResult {
  return { status: 'error', message: HISTORY_READ_ERROR };
}

export async function readAccountHistory(
  input: AccountHistoryReadInput = {},
): Promise<AccountHistoryReadResult> {
  const fetchImpl = input.fetchImpl ?? fetch;

  try {
    const response = await fetchImpl('/api/history', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json' },
      ...(input.signal ? { signal: input.signal } : {}),
    });

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return errorResult();
    }

    if (response.status === 200) {
      const parsed = historyListResponseSchema.safeParse(body);
      return parsed.success
        ? {
            status: 'remote-readonly',
            conversations: parsed.data.conversations,
          }
        : errorResult();
    }

    const parsedError = historyApiErrorSchema.safeParse(body);
    if (!parsedError.success) return errorResult();
    if (
      response.status === 503 &&
      parsedError.data.error === 'HISTORY_UNAVAILABLE'
    ) {
      return { status: 'demo-fallback' };
    }
    if (
      response.status === 401 &&
      parsedError.data.error === 'AUTH_REQUIRED'
    ) {
      return { status: 'auth-required' };
    }
    return errorResult();
  } catch {
    return input.signal?.aborted ? { status: 'aborted' } : errorResult();
  }
}
