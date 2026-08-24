import {
  authUnavailableResponse,
  handleAuthRequest,
} from '../../../../lib/auth-runtime';
import { getServerAuthRuntime } from '../../../../lib/account-history-route-runtime';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function dispatch(
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  request: Request,
): Promise<Response> {
  try {
    return await handleAuthRequest(request, method, getServerAuthRuntime());
  } catch {
    return authUnavailableResponse();
  }
}

export function GET(request: Request): Promise<Response> {
  return dispatch('GET', request);
}

export function POST(request: Request): Promise<Response> {
  return dispatch('POST', request);
}

export function PATCH(request: Request): Promise<Response> {
  return dispatch('PATCH', request);
}

export function PUT(request: Request): Promise<Response> {
  return dispatch('PUT', request);
}

export function DELETE(request: Request): Promise<Response> {
  return dispatch('DELETE', request);
}
