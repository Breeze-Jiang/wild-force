import { describe, expect, it, vi } from 'vitest';
import type { ModelInput } from '@wild-force/answer/types';
import { OpenAICompatibleModelClient } from './openai-compatible-model-client';

const input: ModelInput = {
  question: '测试',
  contexts: [],
  sourceKind: 'model-supplement',
  history: [],
};

describe('OpenAICompatibleModelClient', () => {
  it('does not send an Authorization header when a local model has no key', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      'data: {"choices":[{"delta":{"content":"成功"}}]}\n\ndata: [DONE]\n\n',
      { status: 200, headers: { 'content-type': 'text/event-stream' } },
    ));
    const client = new OpenAICompatibleModelClient({
      id: 'session-model',
      label: '本地模型',
      provider: 'custom',
      environment: 'development',
      baseUrl: 'http://localhost:11434/v1/chat/completions',
      model: 'test-model',
      apiKey: null,
      available: true,
    }, fetchImpl);

    const events = [];
    for await (const event of client.stream(input, new AbortController().signal)) events.push(event);

    expect(events).toEqual([{ type: 'text', text: '成功' }]);
    const init = fetchImpl.mock.calls[0]?.[1];
    expect(init?.headers).toEqual({ 'content-type': 'application/json' });
  });
});
