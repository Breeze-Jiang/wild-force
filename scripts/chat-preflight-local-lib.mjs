import { randomUUID } from 'node:crypto';
import {
  liveChatErrorSchema,
  liveChatEventSchema,
} from '@wild-force/contracts/live-chat';

const REQUIRED_KEYS = [
  'DATABASE_URL',
  'DATABASE_SSL_MODE',
  'DATABASE_POOL_MAX',
  'AUTH_SECRET',
  'AUTH_BASE_URL',
  'CHAT_AUTH_QUOTA_ENABLED',
  'BAILIAN_BASE_URL',
  'BAILIAN_MODEL',
  'BAILIAN_API_KEY',
];

export class LocalChatPreflightError extends Error {
  constructor(stage, code, exitCode) {
    super(code);
    this.name = 'LocalChatPreflightError';
    this.stage = stage;
    this.code = code;
    this.exitCode = exitCode;
  }
}

function configurationError(code) {
  return new LocalChatPreflightError('configuration', code, 2);
}

function parseUrl(value, key) {
  try {
    return new URL(value);
  } catch {
    throw configurationError(`${key}_INVALID`);
  }
}

function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

export function validateLocalChatPreflightEnv(env) {
  const missing = REQUIRED_KEYS.filter((key) => !env[key]?.trim());
  if (missing.length > 0) throw configurationError(`MISSING:${missing.join(',')}`);
  if (env.APP_ENV !== 'development') throw configurationError('APP_ENV_MUST_BE_DEVELOPMENT');
  if (env.CHAT_AUTH_QUOTA_ENABLED !== 'true') {
    throw configurationError('CHAT_AUTH_QUOTA_ENABLED_MUST_BE_TRUE');
  }

  const databaseUrl = parseUrl(env.DATABASE_URL, 'DATABASE_URL');
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol)) {
    throw configurationError('DATABASE_URL_PROTOCOL_INVALID');
  }
  if (!isLocalHost(databaseUrl.hostname)) throw configurationError('DATABASE_HOST_NOT_LOCAL');
  if (decodeURIComponent(databaseUrl.pathname.slice(1)) !== 'wild_force_adapter_test') {
    throw configurationError('DATABASE_NAME_NOT_ALLOWED');
  }
  if (!databaseUrl.username || !databaseUrl.password) {
    throw configurationError('DATABASE_CREDENTIALS_MISSING');
  }
  if (env.DATABASE_SSL_MODE !== 'disable') throw configurationError('DATABASE_SSL_MODE_MUST_BE_DISABLE');
  if (!/^[12]$/.test(env.DATABASE_POOL_MAX)) throw configurationError('DATABASE_POOL_MAX_MUST_BE_1_OR_2');

  if (
    env.AUTH_SECRET.trim().length < 16 ||
    env.AUTH_SECRET.trim() !== env.AUTH_SECRET ||
    /CHANGE_ME|[<>]/.test(env.AUTH_SECRET)
  ) {
    throw configurationError('AUTH_SECRET_INVALID');
  }
  const authBaseUrl = parseUrl(env.AUTH_BASE_URL, 'AUTH_BASE_URL');
  if (authBaseUrl.protocol !== 'http:' || !isLocalHost(authBaseUrl.hostname)) {
    throw configurationError('AUTH_BASE_URL_NOT_LOCAL');
  }
  const modelUrl = parseUrl(env.BAILIAN_BASE_URL, 'BAILIAN_BASE_URL');
  if (modelUrl.protocol !== 'https:') throw configurationError('BAILIAN_BASE_URL_MUST_BE_HTTPS');
  if (modelUrl.hostname !== 'dashscope.aliyuncs.com') {
    throw configurationError('BAILIAN_HOST_NOT_ALLOWED');
  }

  return {
    databaseHost: databaseUrl.hostname,
    databaseName: 'wild_force_adapter_test',
    modelHost: modelUrl.hostname,
    model: env.BAILIAN_MODEL.trim(),
  };
}

function parseEvents(text, expectedRequestId) {
  if (text.length > 1_000_000) throw new LocalChatPreflightError('chat-stream', 'RESPONSE_TOO_LARGE', 1);
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length === 0 || lines.length > 1_000) {
    throw new LocalChatPreflightError('chat-stream', 'EVENT_COUNT_INVALID', 1);
  }
  const events = lines.map((line) => {
    try {
      return liveChatEventSchema.parse(JSON.parse(line));
    } catch {
      throw new LocalChatPreflightError('chat-stream', 'INVALID_EVENT', 1);
    }
  });
  let answerId;
  let terminal = false;
  let nextSequence = 0;
  for (const event of events) {
    if (terminal) throw new LocalChatPreflightError('chat-stream', 'EVENT_AFTER_TERMINAL', 1);
    if (event.clientRequestId !== expectedRequestId) {
      throw new LocalChatPreflightError('chat-stream', 'REQUEST_ID_MISMATCH', 1);
    }
    answerId ??= event.answerId;
    if (event.answerId !== answerId) throw new LocalChatPreflightError('chat-stream', 'ANSWER_ID_MISMATCH', 1);
    if (event.type === 'delta') {
      if (event.sequence !== nextSequence) throw new LocalChatPreflightError('chat-stream', 'DELTA_SEQUENCE_INVALID', 1);
      nextSequence += 1;
    }
    if (event.type === 'error') throw new LocalChatPreflightError('chat-stream', event.code, 1);
    if (event.type === 'done') terminal = true;
  }
  const done = events.find((event) => event.type === 'done');
  if (!done || !done.metadata) throw new LocalChatPreflightError('chat-stream', 'DONE_METADATA_MISSING', 1);
  const statusCount = events.filter((event) => event.type === 'status').length;
  const deltaCount = events.filter((event) => event.type === 'delta').length;
  if (statusCount === 0 || deltaCount === 0) {
    throw new LocalChatPreflightError('chat-stream', 'REQUIRED_EVENTS_MISSING', 1);
  }
  return { events, done };
}

export async function runLocalChatPreflight({ env, post, timeoutMs = 60_000 }) {
  validateLocalChatPreflightEnv(env);
  if (typeof post !== 'function') throw new TypeError('preflight post adapter is required');
  const clientRequestId = `preflight-${randomUUID()}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await post(new Request('http://127.0.0.1/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: '健康成年新手每周进行几次力量训练比较合适？',
        clientRequestId,
      }),
      signal: controller.signal,
    }));
    if (!(response instanceof Response)) throw new LocalChatPreflightError('chat-http', 'INVALID_RESPONSE', 1);
    if (!response.ok) {
      let code = `HTTP_${response.status}`;
      try {
        code = liveChatErrorSchema.parse(await response.json()).error;
      } catch {
        // The stable status code is sufficient and avoids exposing an untrusted body.
      }
      throw new LocalChatPreflightError('chat-http', code, 1);
    }
    if (!response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
      throw new LocalChatPreflightError('chat-http', 'CONTENT_TYPE_INVALID', 1);
    }
    const { events, done } = parseEvents(await response.text(), clientRequestId);
    return {
      status: 'passed',
      mode: 'localhost-live-chat',
      eventCounts: {
        status: events.filter((event) => event.type === 'status').length,
        delta: events.filter((event) => event.type === 'delta').length,
        citation: events.filter((event) => event.type === 'citation').length,
        referenceMedia: events.filter((event) => event.type === 'reference-media').length,
        done: events.filter((event) => event.type === 'done').length,
      },
      knowledgeVersion: done.metadata.knowledgeVersion,
      modelVersion: done.metadata.modelVersion,
      outcome: done.outcome,
    };
  } catch (error) {
    if (error instanceof LocalChatPreflightError) throw error;
    throw new LocalChatPreflightError('chat-http', controller.signal.aborted ? 'TIMEOUT' : 'REQUEST_FAILED', 1);
  } finally {
    clearTimeout(timeout);
  }
}
