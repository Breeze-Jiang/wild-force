import { handleAccountFeedbackSubmit } from '../../../lib/account-feedback-runtime';
import { getAccountFeedbackRouteRuntime } from '../../../lib/account-history-route-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request): Promise<Response> {
  return handleAccountFeedbackSubmit(request, getAccountFeedbackRouteRuntime());
}

