import {
  handleAccountHistoryCreate,
  handleAccountHistoryList,
} from '../../../lib/account-history-runtime';
import { getAccountHistoryRouteRuntime } from '../../../lib/account-history-route-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request): Promise<Response> {
  return handleAccountHistoryList(request, getAccountHistoryRouteRuntime());
}

export function POST(request: Request): Promise<Response> {
  return handleAccountHistoryCreate(request, getAccountHistoryRouteRuntime());
}
