import {
  historyAppendTurnRequestSchema,
  historyAppendVersionRequestSchema,
  historyApiErrorSchema,
  historyCreateRequestSchema,
  historyListResponseSchema,
  historyMutationResponseSchema,
  historyRenameRequestSchema,
  historySelectVersionRequestSchema,
  type ConversationRecord,
} from '@wild-force/contracts/history';
import type { z } from 'zod';

export type AccountHistoryReadResult =
  | {
      status: 'remote-writable';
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
const HISTORY_WRITE_ERROR = '云端历史保存失败，请重试。';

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
            status: 'remote-writable',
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

export type AccountHistoryMutationResult =
  | { status: 'success'; conversation: ConversationRecord }
  | { status: 'success' }
  | { status: 'auth-required' }
  | { status: 'aborted' }
  | { status: 'error'; message: string };

type MutationOptions = {
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
};

type JsonMutationInput = MutationOptions & {
  path: string;
  method: 'POST' | 'PATCH';
  body: unknown;
};

function writeError(): AccountHistoryMutationResult {
  return { status: 'error', message: HISTORY_WRITE_ERROR };
}

async function parseMutationError(response: Response): Promise<AccountHistoryMutationResult> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return writeError();
  }
  const parsed = historyApiErrorSchema.safeParse(body);
  if (!parsed.success) return writeError();
  return response.status === 401 && parsed.data.error === 'AUTH_REQUIRED'
    ? { status: 'auth-required' }
    : writeError();
}

async function sendJsonMutation(
  input: JsonMutationInput,
): Promise<AccountHistoryMutationResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(input.path, {
      method: input.method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
      },
      body: JSON.stringify(input.body),
      ...(input.signal ? { signal: input.signal } : {}),
    });
    if (response.status !== 200 && response.status !== 201) {
      return parseMutationError(response);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return writeError();
    }
    const parsed = historyMutationResponseSchema.safeParse(body);
    return parsed.success
      ? { status: 'success', conversation: parsed.data.conversation }
      : writeError();
  } catch {
    return input.signal?.aborted ? { status: 'aborted' } : writeError();
  }
}

export function createAccountHistoryConversation(
  input: MutationOptions & z.input<typeof historyCreateRequestSchema>,
): Promise<AccountHistoryMutationResult> {
  const body = historyCreateRequestSchema.parse({
    conversationId: input.conversationId,
    title: input.title,
  });
  return sendJsonMutation({
    path: '/api/history',
    method: 'POST',
    body,
    ...(input.fetchImpl ? { fetchImpl: input.fetchImpl } : {}),
    ...(input.signal ? { signal: input.signal } : {}),
  });
}

export function appendAccountHistoryTurn(
  input: MutationOptions &
    z.input<typeof historyAppendTurnRequestSchema> & { conversationId: string },
): Promise<AccountHistoryMutationResult> {
  const body = historyAppendTurnRequestSchema.parse({ turn: input.turn });
  return sendJsonMutation({
    path: `/api/history/${encodeURIComponent(input.conversationId)}/turns`,
    method: 'POST',
    body,
    ...(input.fetchImpl ? { fetchImpl: input.fetchImpl } : {}),
    ...(input.signal ? { signal: input.signal } : {}),
  });
}

export function appendAccountHistoryAnswerVersion(
  input: MutationOptions & z.input<typeof historyAppendVersionRequestSchema> & {
    conversationId: string;
    turnId: string;
  },
): Promise<AccountHistoryMutationResult> {
  const body = historyAppendVersionRequestSchema.parse({ answerVersion: input.answerVersion });
  return sendJsonMutation({
    path: `/api/history/${encodeURIComponent(input.conversationId)}/turns/${encodeURIComponent(input.turnId)}/versions`,
    method: 'POST', body,
    ...(input.fetchImpl ? { fetchImpl: input.fetchImpl } : {}),
    ...(input.signal ? { signal: input.signal } : {}),
  });
}

export function selectAccountHistoryAnswerVersion(
  input: MutationOptions & z.input<typeof historySelectVersionRequestSchema> & {
    conversationId: string;
    turnId: string;
  },
): Promise<AccountHistoryMutationResult> {
  const body = historySelectVersionRequestSchema.parse({ answerVersionId: input.answerVersionId });
  return sendJsonMutation({
    path: `/api/history/${encodeURIComponent(input.conversationId)}/turns/${encodeURIComponent(input.turnId)}/selection`,
    method: 'PATCH', body,
    ...(input.fetchImpl ? { fetchImpl: input.fetchImpl } : {}),
    ...(input.signal ? { signal: input.signal } : {}),
  });
}

export function renameAccountHistoryConversation(
  input: MutationOptions &
    z.input<typeof historyRenameRequestSchema> & { conversationId: string },
): Promise<AccountHistoryMutationResult> {
  const body = historyRenameRequestSchema.parse({ title: input.title });
  return sendJsonMutation({
    path: `/api/history/${encodeURIComponent(input.conversationId)}`,
    method: 'PATCH',
    body,
    ...(input.fetchImpl ? { fetchImpl: input.fetchImpl } : {}),
    ...(input.signal ? { signal: input.signal } : {}),
  });
}

export async function deleteAccountHistoryConversation(
  input: MutationOptions & { conversationId: string },
): Promise<AccountHistoryMutationResult> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl(
      `/api/history/${encodeURIComponent(input.conversationId)}`,
      {
        method: 'DELETE',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
        ...(input.signal ? { signal: input.signal } : {}),
      },
    );
    if (response.status === 204) return { status: 'success' };
    return parseMutationError(response);
  } catch {
    return input.signal?.aborted ? { status: 'aborted' } : writeError();
  }
}
