import {
  feedbackApiErrorSchema,
  feedbackSubmissionSchema,
  feedbackSubmitResponseSchema,
  type FeedbackSubmission,
} from '@wild-force/contracts/feedback';

export type AccountFeedbackSubmitResult =
  | { status: 'success'; duplicate: boolean }
  | { status: 'auth-required'; message: string }
  | { status: 'invalid'; message: string }
  | { status: 'conflict'; message: string }
  | { status: 'unavailable'; message: string };

type SubmitOptions = { fetchImpl?: typeof fetch; signal?: AbortSignal };
const UNAVAILABLE = '反馈暂时无法提交，请稍后重试。';

export async function submitAccountFeedback(
  input: FeedbackSubmission,
  options: SubmitOptions = {},
): Promise<AccountFeedbackSubmitResult> {
  let submission: FeedbackSubmission;
  try {
    submission = feedbackSubmissionSchema.parse(input);
  } catch {
    return { status: 'invalid', message: '反馈内容无法验证，请检查后重试。' };
  }

  try {
    const response = await (options.fetchImpl ?? fetch)('/api/feedback', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(submission),
      ...(options.signal ? { signal: options.signal } : {}),
    });
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return { status: 'unavailable', message: UNAVAILABLE };
    }
    if (response.status === 200 || response.status === 201) {
      const parsed = feedbackSubmitResponseSchema.safeParse(body);
      if (!parsed.success || parsed.data.feedbackId !== submission.feedbackId) {
        return { status: 'unavailable', message: UNAVAILABLE };
      }
      return { status: 'success', duplicate: parsed.data.status === 'already-submitted' };
    }
    const parsed = feedbackApiErrorSchema.safeParse(body);
    if (!parsed.success) return { status: 'unavailable', message: UNAVAILABLE };
    if (response.status === 401 && parsed.data.error === 'AUTH_REQUIRED') {
      return { status: 'auth-required', message: parsed.data.message };
    }
    if (response.status === 400 && parsed.data.error === 'FEEDBACK_INVALID_REQUEST') {
      return { status: 'invalid', message: parsed.data.message };
    }
    if (response.status === 409 && parsed.data.error === 'FEEDBACK_CONFLICT') {
      return { status: 'conflict', message: parsed.data.message };
    }
    return { status: 'unavailable', message: parsed.data.message };
  } catch {
    return { status: 'unavailable', message: UNAVAILABLE };
  }
}

