import { handleAccountHistoryAppendTurn } from '../../../../../lib/account-history-runtime';
import { getAccountHistoryRouteRuntime } from '../../../../../lib/account-history-route-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ conversationId: string }>;
};

export async function POST(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { conversationId } = await context.params;
  return handleAccountHistoryAppendTurn(
    request,
    conversationId,
    getAccountHistoryRouteRuntime(),
  );
}
