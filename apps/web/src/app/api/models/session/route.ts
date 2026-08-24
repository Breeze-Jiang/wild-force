import {
  clearSessionModelCookie,
  isLoopbackSessionRequest,
  isTrustedSessionModelMutation,
  publicSessionModelSettings,
  readSessionModelId,
  saveSessionModel,
  sessionModelSettingsEnabled,
} from '../../../../lib/adapters/session-model-runtime';
import { sessionModelRegistry } from '../../../../lib/adapters/session-model-registry';

export const runtime = 'nodejs';

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

function unavailable() {
  return noStore(Response.json({ error: 'MODEL_SETTINGS_UNAVAILABLE', message: '网页模型配置仅用于本地运行。' }, { status: 404 }));
}

export function GET(request: Request) {
  if (!sessionModelSettingsEnabled() || !isLoopbackSessionRequest(request)) return unavailable();
  return noStore(Response.json({ model: publicSessionModelSettings(request) }));
}

export async function PUT(request: Request) {
  if (!sessionModelSettingsEnabled() || !isTrustedSessionModelMutation(request)) return unavailable();
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return noStore(Response.json({ error: 'MODEL_CONFIG_INVALID', message: '配置格式无效。' }, { status: 400 }));
  }
  const result = saveSessionModel(request, input);
  if (!result.ok) return noStore(Response.json({ error: result.code, field: result.field, message: result.message }, { status: 400 }));
  const response = noStore(Response.json({ model: {
    ...sessionModelRegistry.toPublic(result.value),
    baseUrl: result.value.baseUrl,
    hasApiKey: Boolean(result.value.apiKey),
  } }));
  response.headers.set('Set-Cookie', result.cookie);
  return response;
}

export function DELETE(request: Request) {
  if (!sessionModelSettingsEnabled() || !isTrustedSessionModelMutation(request)) return unavailable();
  sessionModelRegistry.delete(readSessionModelId(request));
  const response = noStore(Response.json({ deleted: true }));
  response.headers.set('Set-Cookie', clearSessionModelCookie(request));
  return response;
}
