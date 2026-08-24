import { handleAccountHistoryAppendVersion } from '../../../../../../../lib/account-history-runtime';
import { getAccountHistoryRouteRuntime } from '../../../../../../../lib/account-history-route-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: {
  params: Promise<{ conversationId: string; turnId: string }>;
}): Promise<Response> {
  const { conversationId, turnId } = await context.params;
  return handleAccountHistoryAppendVersion(request, conversationId, turnId, getAccountHistoryRouteRuntime());
}
