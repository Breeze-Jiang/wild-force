import {
  historyApiErrorSchema,
  historyAppendTurnRequestSchema,
  historyAppendVersionRequestSchema,
  historyCreateRequestSchema,
  historyListResponseSchema,
  historyMutationResponseSchema,
  historyRenameRequestSchema,
  historySelectVersionRequestSchema,
  type ConversationRecord,
} from '@wild-force/contracts/history';
import {
  resolveBetterAuthContext,
  type BetterAuthSessionReader,
} from '@wild-force/auth/better-auth-context';
import {
  HistoryServiceError,
  type HistoryActor,
  type createHistoryService,
} from '@wild-force/history/service';

type HistoryService = Pick<
  ReturnType<typeof createHistoryService>,
  'list' | 'createIdempotent' | 'appendTurn' | 'appendVersion' | 'selectVersion' | 'rename' | 'remove'
>;

type AccountHistoryCapabilities = Partial<HistoryService>;

export type AccountHistoryRuntime =
  | { status: 'disabled' }
  | {
      status: 'ready';
      sessionReader: BetterAuthSessionReader;
      historyService: AccountHistoryCapabilities;
    };

export type AccountHistoryRuntimeOptions = {
  now?: () => string;
};

type PublicHistoryError =
  | 'HISTORY_INVALID_REQUEST'
  | 'AUTH_REQUIRED'
  | 'HISTORY_NOT_FOUND'
  | 'HISTORY_CONFLICT'
  | 'HISTORY_VERSION_LIMIT'
  | 'HISTORY_UNAVAILABLE';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

function errorResponse(
  status: 400 | 401 | 404 | 409 | 503,
  error: PublicHistoryError,
  message: string,
): Response {
  const body = historyApiErrorSchema.parse({ error, message });
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

function unavailableResponse(): Response {
  return errorResponse(503, 'HISTORY_UNAVAILABLE', '历史服务暂不可用。');
}

function invalidRequestResponse(): Response {
  return errorResponse(400, 'HISTORY_INVALID_REQUEST', '历史请求格式无效。');
}

function isJsonRequest(request: Request): boolean {
  return (
    request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ===
    'application/json'
  );
}

async function parseJsonBody<T>(
  request: Request,
  schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } },
): Promise<T | null> {
  if (!isJsonRequest(request)) return null;
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return null;
  }
  const parsed = schema.safeParse(input);
  return parsed.success ? parsed.data : null;
}

function serverNow(options: AccountHistoryRuntimeOptions): string {
  const value = (options.now ?? (() => new Date().toISOString()))();
  if (!Number.isFinite(Date.parse(value))) {
    throw new Error('history server clock is invalid');
  }
  return new Date(value).toISOString();
}

async function resolveActor(
  request: Request,
  runtime: Extract<AccountHistoryRuntime, { status: 'ready' }>,
  now: string,
): Promise<HistoryActor | null> {
  const context = await resolveBetterAuthContext(runtime.sessionReader, {
    headers: request.headers,
    guestBucketId: 'history:unauthenticated',
    now,
  });
  if (context.kind !== 'account') return null;
  return {
    kind: 'account',
    accountId: context.accountId,
    sessionId: context.sessionId,
  };
}

function mutationResponse(conversation: ConversationRecord, status = 200): Response {
  const body = historyMutationResponseSchema.parse({ conversation });
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

function serviceErrorResponse(error: unknown): Response {
  if (!(error instanceof HistoryServiceError)) return unavailableResponse();
  if (error.code === 'unauthorized') {
    return errorResponse(401, 'AUTH_REQUIRED', '请先登录后管理账号历史。');
  }
  if (error.code === 'invalid-input') return invalidRequestResponse();
  if (
    error.code === 'conversation-not-found' ||
    error.code === 'conversation-deleted'
  ) {
    return errorResponse(404, 'HISTORY_NOT_FOUND', '会话不存在或无法访问。');
  }
  if (error.code === 'version-limit') {
    return errorResponse(409, 'HISTORY_VERSION_LIMIT', '该问题已保留 10 个回答版本。');
  }
  if (
    error.code === 'idempotency-conflict' ||
    error.code === 'conversation-exists' ||
    error.code === 'turn-exists'
  ) {
    return errorResponse(409, 'HISTORY_CONFLICT', '历史请求与现有记录冲突。');
  }
  return unavailableResponse();
}

async function authorizeMutation(
  request: Request,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions,
): Promise<
  | { ok: true; actor: HistoryActor; now: string; runtime: Extract<AccountHistoryRuntime, { status: 'ready' }> }
  | { ok: false; response: Response }
> {
  if (!runtime || runtime.status !== 'ready') {
    return { ok: false, response: unavailableResponse() };
  }
  try {
    const now = serverNow(options);
    const actor = await resolveActor(request, runtime, now);
    if (!actor) {
      return {
        ok: false,
        response: errorResponse(401, 'AUTH_REQUIRED', '请先登录后管理账号历史。'),
      };
    }
    return { ok: true, actor, now, runtime };
  } catch {
    return { ok: false, response: unavailableResponse() };
  }
}

/**
 * Account history authorization is resolved only from the server-side Better
 * Auth Cookie Session. URL, body, and custom-header identity are ignored.
 */
export async function handleAccountHistoryList(
  request: Request,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'GET') {
    return unavailableResponse();
  }
  if (!runtime || runtime.status !== 'ready') return unavailableResponse();

  try {
    const now = serverNow(options);
    const actor = await resolveActor(request, runtime, now);
    if (!actor) {
      return errorResponse(401, 'AUTH_REQUIRED', '请先登录后查看账号历史。');
    }
    if (!runtime.historyService.list) return unavailableResponse();
    const conversations = await runtime.historyService.list(actor);
    const body = historyListResponseSchema.parse({ conversations });
    return Response.json(body, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    return unavailableResponse();
  }
}

export async function handleAccountHistoryCreate(
  request: Request,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'POST') {
    return unavailableResponse();
  }
  const input = await parseJsonBody(request, historyCreateRequestSchema);
  if (!input) return invalidRequestResponse();
  const authorization = await authorizeMutation(request, runtime, options);
  if (!authorization.ok) return authorization.response;

  try {
    const createIdempotent = authorization.runtime.historyService.createIdempotent;
    if (!createIdempotent) return unavailableResponse();
    const result = await createIdempotent({
      actor: authorization.actor,
      conversationId: input.conversationId,
      title: input.title,
      createdAt: authorization.now,
    });
    return mutationResponse(result.record, result.created ? 201 : 200);
  } catch (error) {
    return serviceErrorResponse(error);
  }
}

export async function handleAccountHistoryAppendTurn(
  request: Request,
  conversationId: string,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'POST') {
    return unavailableResponse();
  }
  if (!IDENTIFIER_PATTERN.test(conversationId)) return invalidRequestResponse();
  const input = await parseJsonBody(request, historyAppendTurnRequestSchema);
  if (!input) return invalidRequestResponse();
  const authorization = await authorizeMutation(request, runtime, options);
  if (!authorization.ok) return authorization.response;

  try {
    const appendTurn = authorization.runtime.historyService.appendTurn;
    if (!appendTurn) return unavailableResponse();
    const conversation = await appendTurn(
      authorization.actor,
      conversationId,
      {
        turnId: input.turn.turnId,
        question: input.turn.question,
        answerVersions: [{
          ...input.turn.answerVersion,
          ordinal: 0,
          createdAt: authorization.now,
        }],
        selectedAnswerVersionId: input.turn.answerVersion.answerVersionId,
        createdAt: authorization.now,
      },
      authorization.now,
    );
    return mutationResponse(conversation);
  } catch (error) {
    return serviceErrorResponse(error);
  }
}

export async function handleAccountHistoryAppendVersion(
  request: Request,
  conversationId: string,
  turnId: string,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'POST') return unavailableResponse();
  if (!IDENTIFIER_PATTERN.test(conversationId) || !IDENTIFIER_PATTERN.test(turnId)) return invalidRequestResponse();
  const input = await parseJsonBody(request, historyAppendVersionRequestSchema);
  if (!input) return invalidRequestResponse();
  const authorization = await authorizeMutation(request, runtime, options);
  if (!authorization.ok) return authorization.response;
  try {
    const appendVersion = authorization.runtime.historyService.appendVersion;
    if (!appendVersion) return unavailableResponse();
    const conversation = await appendVersion(
      authorization.actor, conversationId, turnId,
      { ...input.answerVersion, createdAt: authorization.now }, authorization.now,
    );
    return mutationResponse(conversation);
  } catch (error) {
    return serviceErrorResponse(error);
  }
}

export async function handleAccountHistorySelectVersion(
  request: Request,
  conversationId: string,
  turnId: string,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'PATCH') return unavailableResponse();
  if (!IDENTIFIER_PATTERN.test(conversationId) || !IDENTIFIER_PATTERN.test(turnId)) return invalidRequestResponse();
  const input = await parseJsonBody(request, historySelectVersionRequestSchema);
  if (!input) return invalidRequestResponse();
  const authorization = await authorizeMutation(request, runtime, options);
  if (!authorization.ok) return authorization.response;
  try {
    const selectVersion = authorization.runtime.historyService.selectVersion;
    if (!selectVersion) return unavailableResponse();
    const conversation = await selectVersion(
      authorization.actor, conversationId, turnId, input.answerVersionId, authorization.now,
    );
    return mutationResponse(conversation);
  } catch (error) {
    return serviceErrorResponse(error);
  }
}

export async function handleAccountHistoryRename(
  request: Request,
  conversationId: string,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'PATCH') {
    return unavailableResponse();
  }
  if (!IDENTIFIER_PATTERN.test(conversationId)) return invalidRequestResponse();
  const input = await parseJsonBody(request, historyRenameRequestSchema);
  if (!input) return invalidRequestResponse();
  const authorization = await authorizeMutation(request, runtime, options);
  if (!authorization.ok) return authorization.response;

  try {
    const rename = authorization.runtime.historyService.rename;
    if (!rename) return unavailableResponse();
    const conversation = await rename(
      authorization.actor,
      conversationId,
      input.title,
      authorization.now,
    );
    return mutationResponse(conversation);
  } catch (error) {
    return serviceErrorResponse(error);
  }
}

export async function handleAccountHistoryDelete(
  request: Request,
  conversationId: string,
  runtime: AccountHistoryRuntime,
  options: AccountHistoryRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'DELETE') {
    return unavailableResponse();
  }
  if (!IDENTIFIER_PATTERN.test(conversationId)) return invalidRequestResponse();
  if (request.body !== null) return invalidRequestResponse();
  const authorization = await authorizeMutation(request, runtime, options);
  if (!authorization.ok) return authorization.response;

  try {
    const remove = authorization.runtime.historyService.remove;
    if (!remove) return unavailableResponse();
    await remove(
      authorization.actor,
      conversationId,
      authorization.now,
    );
    return new Response(null, { status: 204, headers: NO_STORE_HEADERS });
  } catch (error) {
    return serviceErrorResponse(error);
  }
}
