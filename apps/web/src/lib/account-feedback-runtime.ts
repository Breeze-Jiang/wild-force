import {
  feedbackApiErrorSchema,
  feedbackSubmissionSchema,
  feedbackSubmitResponseSchema,
  type FeedbackSubmission,
} from '@wild-force/contracts/feedback';
import {
  resolveBetterAuthContext,
  type BetterAuthSessionReader,
} from '@wild-force/auth/better-auth-context';
import type { FeedbackSubmissionRepository } from '@wild-force/feedback/repository';
import {
  FeedbackServiceError,
  type FeedbackActor,
  type createFeedbackService,
} from '@wild-force/feedback/service';

type FeedbackService = Pick<ReturnType<typeof createFeedbackService>, 'submit'>;

export type AccountFeedbackRuntime =
  | { status: 'disabled' }
  | {
      status: 'ready';
      sessionReader: BetterAuthSessionReader;
      feedbackService: FeedbackService;
      feedbackRepository: Pick<FeedbackSubmissionRepository, 'findByIdForAccount'>;
    };

export type AccountFeedbackRuntimeOptions = { now?: () => string };

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const;

function errorResponse(
  status: 400 | 401 | 409 | 503,
  error: 'FEEDBACK_INVALID_REQUEST' | 'AUTH_REQUIRED' | 'FEEDBACK_CONFLICT' | 'FEEDBACK_UNAVAILABLE',
  message: string,
): Response {
  return Response.json(feedbackApiErrorSchema.parse({ error, message }), {
    status,
    headers: NO_STORE_HEADERS,
  });
}

function unavailableResponse(): Response {
  return errorResponse(503, 'FEEDBACK_UNAVAILABLE', '反馈服务暂不可用。');
}

function invalidRequestResponse(): Response {
  return errorResponse(400, 'FEEDBACK_INVALID_REQUEST', '反馈请求格式无效。');
}

function isJsonRequest(request: Request): boolean {
  return request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() === 'application/json';
}

async function parseSubmission(request: Request): Promise<FeedbackSubmission | null> {
  if (!isJsonRequest(request)) return null;
  try {
    const parsed = feedbackSubmissionSchema.safeParse(await request.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function serverNow(options: AccountFeedbackRuntimeOptions): string {
  const value = (options.now ?? (() => new Date().toISOString()))();
  if (!Number.isFinite(Date.parse(value))) throw new Error('feedback server clock is invalid');
  return new Date(value).toISOString();
}

async function resolveActor(
  request: Request,
  runtime: Extract<AccountFeedbackRuntime, { status: 'ready' }>,
  now: string,
): Promise<FeedbackActor | null> {
  const context = await resolveBetterAuthContext(runtime.sessionReader, {
    headers: request.headers,
    guestBucketId: 'feedback:unauthenticated',
    now,
  });
  return context.kind === 'account'
    ? { kind: 'account', accountId: context.accountId, sessionId: context.sessionId }
    : null;
}

function sameSubmission(left: FeedbackSubmission, right: FeedbackSubmission): boolean {
  return JSON.stringify({ ...left, submittedAt: new Date(left.submittedAt).toISOString() }) ===
    JSON.stringify({ ...right, submittedAt: new Date(right.submittedAt).toISOString() });
}

/** Persistent feedback identity is resolved only from the Better Auth Cookie Session. */
export async function handleAccountFeedbackSubmit(
  request: Request,
  runtime: AccountFeedbackRuntime,
  options: AccountFeedbackRuntimeOptions = {},
): Promise<Response> {
  if (!(request instanceof Request) || request.method !== 'POST') return unavailableResponse();
  const submission = await parseSubmission(request);
  if (!submission) return invalidRequestResponse();
  if (!runtime || runtime.status !== 'ready') return unavailableResponse();

  try {
    const now = serverNow(options);
    const actor = await resolveActor(request, runtime, now);
    if (!actor || actor.kind !== 'account') {
      return errorResponse(401, 'AUTH_REQUIRED', '请先登录后提交反馈。');
    }
    try {
      await runtime.feedbackService.submit({ actor, submission, submittedAt: now });
      return Response.json(
        feedbackSubmitResponseSchema.parse({ feedbackId: submission.feedbackId, status: 'submitted' }),
        { status: 201, headers: NO_STORE_HEADERS },
      );
    } catch (error) {
      if (!(error instanceof FeedbackServiceError) || error.code !== 'feedback-exists') {
        if (error instanceof FeedbackServiceError && error.code === 'invalid-submission') {
          return invalidRequestResponse();
        }
        return unavailableResponse();
      }
      const existing = await runtime.feedbackRepository.findByIdForAccount(
        actor.accountId,
        submission.feedbackId,
      );
      if (!existing || !sameSubmission(existing.submission, submission)) {
        return errorResponse(409, 'FEEDBACK_CONFLICT', '反馈标识与现有记录冲突。');
      }
      return Response.json(
        feedbackSubmitResponseSchema.parse({ feedbackId: submission.feedbackId, status: 'already-submitted' }),
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }
  } catch {
    return unavailableResponse();
  }
}
