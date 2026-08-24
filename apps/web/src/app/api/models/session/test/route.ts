import { OpenAICompatibleModelClient } from '../../../../../lib/adapters/openai-compatible-model-client';
import { sessionModelRegistry } from '../../../../../lib/adapters/session-model-registry';
import { isTrustedSessionModelMutation, readSessionModelId, sessionModelSettingsEnabled } from '../../../../../lib/adapters/session-model-runtime';
import { validateSessionModelInput } from '../../../../../lib/adapters/session-model-validation';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (!sessionModelSettingsEnabled() || !isTrustedSessionModelMutation(request)) {
    return Response.json({ error: 'MODEL_SETTINGS_UNAVAILABLE', message: '网页模型配置仅用于本地运行。' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ error: 'MODEL_CONFIG_INVALID', message: '配置格式无效。' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const validated = validateSessionModelInput(input);
  if (!validated.ok) {
    return Response.json({ error: validated.code, field: validated.field, message: validated.message }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const client = new OpenAICompatibleModelClient({
    id: 'session-model',
    label: validated.value.label,
    provider: 'custom',
    environment: 'development',
    baseUrl: validated.value.baseUrl,
    model: validated.value.model,
    apiKey: validated.value.apiKey ?? sessionModelRegistry.get(readSessionModelId(request))?.apiKey ?? null,
    available: true,
  }, fetch, 10_000);
  const controller = new AbortController();
  try {
    for await (const event of client.stream({
      question: '请只回复：连接测试成功。',
      contexts: [],
      sourceKind: 'model-supplement',
      history: [],
    }, controller.signal)) {
      if (event.type === 'text') return Response.json({ ok: true, message: '连接测试成功。' }, { headers: { 'Cache-Control': 'no-store' } });
      if (event.type === 'error') {
        const status = event.code === 'MODEL_TIMEOUT' ? 504 : 502;
        return Response.json({ error: event.code === 'MODEL_TIMEOUT' ? 'MODEL_TEST_TIMEOUT' : 'MODEL_TEST_FAILED', message: event.code === 'MODEL_TIMEOUT' ? '模型连接超时，请稍后重试。' : '模型连接失败，请检查接口地址、模型标识和密钥。' }, { status, headers: { 'Cache-Control': 'no-store' } });
      }
    }
    return Response.json({ error: 'MODEL_TEST_FAILED', message: '模型未返回可用内容。' }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
  } finally {
    controller.abort();
  }
}
