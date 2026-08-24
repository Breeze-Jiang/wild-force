import {
  handleAccountHistoryDelete,
  handleAccountHistoryRename,
} from '../../../../lib/account-history-runtime';
import { getAccountHistoryRouteRuntime } from '../../../../lib/account-history-route-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ conversationId: string }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { conversationId } = await context.params;
  return handleAccountHistoryRename(
    request,
    conversationId,
    getAccountHistoryRouteRuntime(),
  );
}

export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { conversationId } = await context.params;
  return handleAccountHistoryDelete(
    request,
    conversationId,
    getAccountHistoryRouteRuntime(),
  );
}
