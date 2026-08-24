import { liveChatErrorSchema, liveChatEventSchema, liveChatRequestSchema } from '@wild-force/contracts/live-chat';
import type { LiveChatEvent, LiveChatRequest } from '@wild-force/contracts/live-chat';
import { AnswerOrchestrator } from '@wild-force/answer/orchestrator';
import { createKnowledgeContextProvider } from '@wild-force/answer/knowledge-context';
import type { KnowledgeContextProvider, ModelClient } from '@wild-force/answer/types';
import { loadActiveSnapshot } from '@wild-force/knowledge/load';
import { findRepositoryRoot, resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import type { VectorRetriever } from '@wild-force/knowledge/hybrid-search';
import { FakeModelClient } from '../../../lib/adapters/fake-model-client';
import { OpenAICompatibleModelClient } from '../../../lib/adapters/openai-compatible-model-client';
import { getModelConfig } from '../../../lib/adapters/model-config';
import { SESSION_MODEL_ID } from '../../../lib/adapters/session-model-registry';
import { isLoopbackSessionRequest, sessionModelConfig, sessionModelSettingsEnabled } from '../../../lib/adapters/session-model-runtime';
import { createKnowledgeRetrievalRuntime } from '../../../lib/adapters/knowledge-retrieval-runtime';
import {
  createChatAuthQuotaGate,
  type ChatAuthQuotaGate,
} from '@wild-force/auth/chat-auth-quota';
import type { BetterAuthSessionReader } from '@wild-force/auth/better-auth-context';
import { resolveBetterAuthContext } from '@wild-force/auth/better-auth-context';
import type { QuotaService } from '@wild-force/auth/quota-service';
import type { AnswerVersion } from '@wild-force/contracts/history';
import type { HistoryActor, createHistoryService } from '@wild-force/history/service';
import { parseAuthRuntimeConfig } from '../../../lib/auth-runtime';
import { getServerAuthRuntime } from '../../../lib/account-history-route-runtime';
import {
  resolveGuestQuotaCookie,
  type GuestQuotaCookieOptions,
} from '../../../lib/guest-quota-cookie';

export const runtime = 'nodejs';

const encoder = new TextEncoder();

type LiveChatDependencies = {
  knowledge: KnowledgeContextProvider;
  model: ModelClient;
};

type AnswerVersionReservation = {
  actor: HistoryActor;
  conversationId: string;
  turnId: string;
  clientRequestId: string;
};

export type AnswerVersionReservationGate = {
  reserve(request: Request, payload: LiveChatRequest): Promise<AnswerVersionReservation>;
  release(reservation: AnswerVersionReservation): Promise<void>;
  finalize(reservation: AnswerVersionReservation, version: Omit<AnswerVersion, 'ordinal'>): Promise<void>;
};

function errorResponse(
  error: 'INVALID_REQUEST' | 'KNOWLEDGE_UNAVAILABLE' | 'MODEL_UNAVAILABLE' | 'AUTH_UNAVAILABLE' | 'AUTH_REQUIRED' | 'QUOTA_EXCEEDED' | 'HISTORY_VERSION_LIMIT',
  message: string,
  status: 400 | 401 | 409 | 429 | 503,
  headers: Record<string, string> = {},
) {
  return Response.json(liveChatErrorSchema.parse({ error, message }), {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

export function createLiveChatResponse(
  payload: LiveChatRequest,
  requestSignal: AbortSignal,
  dependencies: LiveChatDependencies,
  reservationLifecycle?: {
    reservation: AnswerVersionReservation;
    gate: AnswerVersionReservationGate;
    completedAt: () => string;
  },
): Response {
  const lifecycle = new AbortController();
  let readerCancelled = false;
  const abortFromRequest = () => lifecycle.abort();
  if (requestSignal.aborted) lifecycle.abort();
  else requestSignal.addEventListener('abort', abortFromRequest, { once: true });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (event: LiveChatEvent) => {
        if (lifecycle.signal.aborted || readerCancelled) return false;
        controller.enqueue(encoder.encode(`${JSON.stringify(liveChatEventSchema.parse(event))}\n`));
        return true;
      };
      void (async () => {
        let answerText = '';
        const citations: AnswerVersion['citations'] = [];
        let done: Extract<LiveChatEvent, { type: 'done' }> | undefined;
        let answerId: string | undefined;
        try {
          const orchestrator = new AnswerOrchestrator(dependencies);
          const answerInput = { ...payload, history: payload.history ?? [] };
          for await (const event of orchestrator.answer(answerInput, lifecycle.signal)) {
            answerId ??= event.answerId;
            if (event.type === 'delta') answerText += event.text;
            if (event.type === 'citation' && !citations.some((item) => item.sourceId === event.source.sourceId)) citations.push(event.source);
            if (event.type === 'done') done = event;
            if (!send(event)) break;
          }
          // A producer may finish its async iterator without emitting `done`.
          // Treat that as an incomplete generation and release the reserved
          // version slot; otherwise a quiet EOF leaks quota until TTL expiry.
          if (reservationLifecycle && !done) {
            await reservationLifecycle.gate.release(reservationLifecycle.reservation).catch(() => undefined);
          }
          if (reservationLifecycle && done && answerId && !lifecycle.signal.aborted && !readerCancelled) {
            const createdAt = reservationLifecycle.completedAt();
            await reservationLifecycle.gate.finalize(reservationLifecycle.reservation, {
              answerVersionId: answerId,
              answer: answerText,
              citations,
              outcome: done.outcome,
              ...(done.metadata ? { metadata: done.metadata } : {}),
              createdAt,
            });
          }
          if (!readerCancelled) controller.close();
        } catch {
          if (reservationLifecycle && !done) {
            await reservationLifecycle.gate.release(reservationLifecycle.reservation).catch(() => undefined);
          }
          if (!readerCancelled && !lifecycle.signal.aborted) controller.error(new Error('Answer stream failed'));
        } finally {
          if (reservationLifecycle && (lifecycle.signal.aborted || readerCancelled)) {
            await reservationLifecycle.gate.release(reservationLifecycle.reservation).catch(() => undefined);
          }
          requestSignal.removeEventListener('abort', abortFromRequest);
        }
      })();
    },
    cancel() {
      readerCancelled = true;
      lifecycle.abort();
      requestSignal.removeEventListener('abort', abortFromRequest);
    },
  });

  return new Response(stream, {
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'application/x-ndjson; charset=utf-8',
    },
  });
}

export type RuntimeDependencyOptions = {
  env?: Record<string, string | undefined>;
  vectorRetriever?: VectorRetriever;
  modelId?: string;
  request?: Request;
};

export async function createRuntimeDependencies(
  options: RuntimeDependencyOptions = {},
): Promise<LiveChatDependencies> {
  const env = options.env ?? process.env;
  const repositoryRoot = findRepositoryRoot(process.cwd());
  const { publishedRoot } = resolveKnowledgePaths(repositoryRoot);
  const snapshot = await loadActiveSnapshot(publishedRoot);
  const creatorNames = new Map(
    snapshot.creators.map((creator) => [creator.id, creator.displayedName]),
  );
  const retrieval = createKnowledgeRetrievalRuntime({
    env,
    ...(options.vectorRetriever ? { vectorRetriever: options.vectorRetriever } : {}),
  });
  const knowledge = createKnowledgeContextProvider(async (question, signal) => {
    return retrieval.search(snapshot, {
      query: question.slice(0, 200),
      limit: 8,
    }, signal);
  }, { creatorNames, snapshotVersion: snapshot.manifest.version });
  if (env.APP_ENV === 'test' || env.APP_ENV === 'demo') {
    return { knowledge, model: new FakeModelClient() };
  }
  const modelConfig = options.modelId === SESSION_MODEL_ID
    ? (options.request
      && sessionModelSettingsEnabled(env)
      && isLoopbackSessionRequest(options.request)
        ? sessionModelConfig(options.request)
        : null)
    : getModelConfig(env as NodeJS.ProcessEnv, options.modelId);
  if (!modelConfig) throw new Error('MODEL_UNAVAILABLE');
  return { knowledge, model: new OpenAICompatibleModelClient(modelConfig) };
}

export type LiveChatPostHandlerOptions = {
  /** Optional server-only gate; omitted handlers remain an explicit local/test seam. */
  authQuotaGate?: ChatAuthQuotaGate;
  /** Explicitly scoped local development seam; never use for production authorization. */
  allowUnauthenticated?: (request: Request) => boolean;
  reservationGate?: AnswerVersionReservationGate;
  resolveAuthQuotaGate?: (
    request: Request,
  ) => Promise<{ gate: ChatAuthQuotaGate; setCookie?: string }>;
  loadDependencies?: (modelId?: string, request?: Request) => Promise<LiveChatDependencies>;
};

type ConfiguredChatRuntime =
  | { status: 'disabled' }
  | {
      status: 'ready';
      sessionReader: BetterAuthSessionReader;
      quotaService: QuotaService;
      historyService: ReturnType<typeof createHistoryService>;
    };

export type ConfiguredLiveChatPostHandlerOptions = {
  env?: Record<string, string | undefined>;
  runtimeProvider?: () => ConfiguredChatRuntime;
  cookieOptions?: Omit<GuestQuotaCookieOptions, 'secret' | 'production'>;
  vectorRetriever?: VectorRetriever;
  loadDependencies?: (modelId?: string, request?: Request) => Promise<LiveChatDependencies>;
};

function retryAfterSeconds(resetAt: string): string {
  const remaining = Date.parse(resetAt) - Date.now();
  return String(Math.max(1, Math.ceil(remaining / 1000)));
}

export function createLiveChatPostHandler(
  options: LiveChatPostHandlerOptions = {},
): (request: Request) => Promise<Response> {
  const loadDependencies = options.loadDependencies ?? ((modelId?: string, request?: Request) => createRuntimeDependencies({
    ...(modelId ? { modelId } : {}),
    ...(request ? { request } : {}),
  }));
  return async function post(request: Request): Promise<Response> {
    const contentType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (contentType !== 'application/json') return errorResponse('INVALID_REQUEST', '请求格式无效。', 400);
    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return errorResponse('INVALID_REQUEST', '请求格式无效。', 400);
    }
    const parsed = liveChatRequestSchema.safeParse(input);
    if (!parsed.success) return errorResponse('INVALID_REQUEST', '请求格式无效。', 400);

    const allowUnauthenticated = options.allowUnauthenticated?.(request) === true;
    let authQuotaGate = options.authQuotaGate;
    let setCookie: string | undefined;
    if (options.resolveAuthQuotaGate && !allowUnauthenticated) {
      try {
        const resolved = await options.resolveAuthQuotaGate(request);
        authQuotaGate = resolved.gate;
        setCookie = resolved.setCookie;
      } catch {
        return authUnavailableResponse();
      }
    }
    const finalize = (response: Response): Response => appendSetCookie(response, setCookie);

    let reservation: AnswerVersionReservation | undefined;
    if (parsed.data.regeneration) {
      if (!options.reservationGate) return finalize(authUnavailableResponse());
      try {
        reservation = await options.reservationGate.reserve(request, parsed.data);
      } catch (error) {
        const code = error instanceof Error && 'code' in error ? (error as Error & { code: unknown }).code : undefined;
        if (code === 'version-limit') return finalize(errorResponse('HISTORY_VERSION_LIMIT', '该问题已保留 10 个回答版本。', 409));
        if (code === 'unauthorized') return finalize(errorResponse('AUTH_REQUIRED', '请先登录后重新生成云端回答。', 401));
        return finalize(authUnavailableResponse());
      }
    }

    if (authQuotaGate) {
      let authorization: Awaited<ReturnType<ChatAuthQuotaGate['authorize']>>;
      try {
        authorization = await authQuotaGate.authorize(request, parsed.data.clientRequestId);
      } catch {
        if (reservation && options.reservationGate) await options.reservationGate.release(reservation).catch(() => undefined);
        return finalize(errorResponse('AUTH_UNAVAILABLE', '认证服务暂时不可用，请稍后重试。', 503));
      }
      if (authorization.quota.decision.status === 'blocked') {
        if (reservation && options.reservationGate) await options.reservationGate.release(reservation).catch(() => undefined);
        return finalize(errorResponse(
          'QUOTA_EXCEEDED',
          '当前配额已用尽，请稍后重试。',
          429,
          { 'Retry-After': retryAfterSeconds(authorization.quota.status.resetAt) },
        ));
      }
    }

    let dependencies: LiveChatDependencies;
    try {
      dependencies = await loadDependencies(parsed.data.modelId, request);
    } catch (error) {
      if (reservation && options.reservationGate) await options.reservationGate.release(reservation).catch(() => undefined);
      const message = error instanceof Error && error.message === 'MODEL_UNAVAILABLE'
        ? '回答模型尚未配置，请稍后重试。'
        : '已审核知识库尚未发布或暂时不可用，请稍后重试。';
      return finalize(errorResponse(
        error instanceof Error && error.message === 'MODEL_UNAVAILABLE' ? 'MODEL_UNAVAILABLE' : 'KNOWLEDGE_UNAVAILABLE',
        message,
        503,
      ));
    }
    return finalize(createLiveChatResponse(
      parsed.data,
      request.signal,
      dependencies,
      reservation && options.reservationGate ? {
        reservation,
        gate: options.reservationGate,
        completedAt: () => new Date().toISOString(),
      } : undefined,
    ));
  };
}

function authUnavailableResponse(): Response {
  return errorResponse(
    'AUTH_UNAVAILABLE',
    '认证服务暂时不可用，请稍后重试。',
    503,
  );
}

function appendSetCookie(response: Response, value: string | undefined): Response {
  if (!value) return response;
  response.headers.append('Set-Cookie', value);
  return response;
}

function isLoopbackRequest(request: Request): boolean {
  try {
    const hostname = new URL(request.url).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

function allowsLocalLiveModel(env: Record<string, string | undefined>, request: Request): boolean {
  return env.APP_ENV === 'development'
    && env.LOCAL_LIVE_MODEL_ENABLED === 'true'
    && isLoopbackRequest(request);
}

export function createConfiguredLiveChatPostHandler(
  options: ConfiguredLiveChatPostHandlerOptions = {},
): (request: Request) => Promise<Response> {
  const env = options.env ?? process.env;
  const loadDependencies = options.loadDependencies ?? ((modelId?: string, request?: Request) => createRuntimeDependencies({
    env,
    ...(options.vectorRetriever ? { vectorRetriever: options.vectorRetriever } : {}),
    ...(modelId ? { modelId } : {}),
    ...(request ? { request } : {}),
  }));
  if (env.APP_ENV === 'test' || env.APP_ENV === 'demo') {
    return createLiveChatPostHandler({
      loadDependencies,
    });
  }
  const config = parseAuthRuntimeConfig(env);
  const runtimeProvider = options.runtimeProvider ?? getServerAuthRuntime;
  const production = env.APP_ENV === 'production';
  const reservationGate = createConfiguredReservationGate(runtimeProvider);
  return createLiveChatPostHandler({
    loadDependencies,
    allowUnauthenticated: (request) => allowsLocalLiveModel(env, request),
    async resolveAuthQuotaGate(request) {
      if (env.CHAT_AUTH_QUOTA_ENABLED !== 'true' || config.status !== 'ready') {
        throw new Error('chat auth quota runtime is disabled');
      }
      const runtime: ConfiguredChatRuntime = runtimeProvider();
      if (runtime.status !== 'ready') throw new Error('chat auth quota runtime is unavailable');
      const guestCookie = resolveGuestQuotaCookie(request.headers, {
        secret: config.secret,
        production,
        ...options.cookieOptions,
      });
      return {
        gate: createChatAuthQuotaGate({
          sessionReader: runtime.sessionReader,
          quotaService: runtime.quotaService,
          guestBucketId: () => guestCookie.bucketId,
        }),
        ...(guestCookie.setCookie ? { setCookie: guestCookie.setCookie } : {}),
      };
    },
    reservationGate,
  });
}

function createConfiguredReservationGate(
  runtimeProvider: () => ConfiguredChatRuntime,
): AnswerVersionReservationGate {
  const requireRuntime = (): Extract<ConfiguredChatRuntime, { status: 'ready' }> => {
    const runtime = runtimeProvider();
    if (runtime.status !== 'ready') throw new Error('history runtime unavailable');
    return runtime;
  };
  return {
    async reserve(request, payload) {
      if (!payload.regeneration) throw new Error('regeneration intent missing');
      const runtime = requireRuntime();
      const reservedAt = new Date().toISOString();
      const context = await resolveBetterAuthContext(runtime.sessionReader, {
        headers: request.headers,
        guestBucketId: 'chat:guest',
        now: reservedAt,
      });
      if (context.kind !== 'account') {
        const error = new Error('account session required') as Error & { code: string };
        error.code = 'unauthorized';
        throw error;
      }
      const actor = {
        kind: 'account' as const,
        accountId: context.accountId,
        sessionId: context.sessionId,
      };
      await runtime.historyService.reserveVersion({
        actor,
        conversationId: payload.regeneration.conversationId,
        turnId: payload.regeneration.turnId,
        clientRequestId: payload.clientRequestId,
        reservedAt,
      });
      return {
        actor,
        conversationId: payload.regeneration.conversationId,
        turnId: payload.regeneration.turnId,
        clientRequestId: payload.clientRequestId,
      };
    },
    async release(reservation) {
      await requireRuntime().historyService.releaseVersionReservation(
        reservation.actor,
        reservation.conversationId,
        reservation.turnId,
        reservation.clientRequestId,
      );
    },
    async finalize(reservation, version) {
      await requireRuntime().historyService.finalizeVersion({
        ...reservation,
        version,
        completedAt: version.createdAt,
      });
    },
  };
}

export const POST = createConfiguredLiveChatPostHandler();
