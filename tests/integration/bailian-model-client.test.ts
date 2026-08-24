import { describe, expect, it } from 'vitest';
import { BailianModelClient } from '../../apps/web/src/lib/adapters/bailian-model-client';
import { getModelConfig } from '../../apps/web/src/lib/adapters/model-config';

const input = {
  question: '新手一周练几次？',
  sourceKind: 'reviewed-knowledge' as const,
  history: [],
  contexts: [{
    sourceId: 'source-acsm', institution: 'ACSM', title: 'Progression',
    url: 'https://example.com/acsm', supportedClaim: '每周 2–3 次。', excerpt: '规律训练。',
  }],
};

function sse(lines: string[]) {
  return new Response(lines.map((line) => `data: ${line}\n\n`).join(''), {
    headers: { 'content-type': 'text/event-stream' },
  });
}

async function collect(client: BailianModelClient, modelInput = input) {
  const events = [] as unknown[];
  for await (const event of client.stream(modelInput, new AbortController().signal)) events.push(event);
  return events;
}

describe('BailianModelClient', () => {
  it('keeps demo mode offline and accepts explicit production overrides', () => {
    expect(getModelConfig({ APP_ENV: 'demo', BAILIAN_API_KEY: 'ignored' }).available).toBe(false);
    expect(getModelConfig({
      APP_ENV: 'production',
      BAILIAN_API_KEY: 'secret',
      BAILIAN_BASE_URL: 'https://example.com/chat',
      BAILIAN_MODEL: 'approved-model',
    })).toMatchObject({
      available: true,
      baseUrl: 'https://example.com/chat',
      model: 'approved-model',
    });
  });

  it('does not call the network without a key', async () => {
    let called = false;
    const client = new BailianModelClient(getModelConfig({ APP_ENV: 'production' }), async () => {
      called = true;
      return new Response();
    });
    const events = await collect(client);
    expect(events).toEqual([{ type: 'error', code: 'MODEL_UNAVAILABLE', message: '回答模型尚未配置。' }]);
    expect(called).toBe(false);
  });

  it('parses text and declared citation ids from an OpenAI-compatible stream', async () => {
    const config = getModelConfig({ APP_ENV: 'production', BAILIAN_API_KEY: 'test-key' });
    let requestBody: string | undefined;
    const client = new BailianModelClient(config, async (_url, init) => {
      requestBody = String(init?.body);
      return sse([
        JSON.stringify({ choices: [{ delta: { citation_ids: ['source-acsm'] } }] }),
        JSON.stringify({ choices: [{ delta: { content: '每周 2–3 次。' } }] }),
        '[DONE]',
      ]);
    });
    const events = await collect(client);
    expect(events).toEqual([
      { type: 'citation', sourceId: 'source-acsm' },
      { type: 'text', text: '每周 2–3 次。' },
    ]);
    expect(requestBody).toContain('新手一周练几次？');
    expect(requestBody).not.toContain('test-key');
  });

  it('maps bounded conversation history before the current user prompt', async () => {
    const config = getModelConfig({ APP_ENV: 'production', BAILIAN_API_KEY: 'test-key' });
    let requestBody: Record<string, unknown> | undefined;
    const client = new BailianModelClient({ ...config }, async (_url, init) => {
      requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return sse([
        JSON.stringify({ choices: [{ delta: { content: '继续回答。' } }] }),
        '[DONE]',
      ]);
    });
    await expect(collect(client, {
      ...input,
      history: [{ question: '上一轮问题', answer: '上一轮回答' }],
    })).resolves.toEqual([{ type: 'text', text: '继续回答。' }]);

    const messages = requestBody?.messages as Array<{ role: string; content: string }>;
    expect(messages.map(({ role }) => role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(messages[1]?.content).toBe('上一轮问题');
    expect(messages[2]?.content).toBe('上一轮回答');
    expect(messages[3]?.content).toContain('用户问题：新手一周练几次？');
  });

  it('ignores legal empty role and finish chunks in a provider stream', async () => {
    const config = getModelConfig({ APP_ENV: 'production', BAILIAN_API_KEY: 'test-key' });
    const client = new BailianModelClient(config, async () => sse([
      JSON.stringify({ choices: [{ delta: { role: 'assistant', content: '' }, finish_reason: null }] }),
      JSON.stringify({ choices: [{ delta: { content: '每周 2–3 次。' }, finish_reason: null }] }),
      JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] }),
      '[DONE]',
    ]));
    await expect(collect(client)).resolves.toEqual([{ type: 'text', text: '每周 2–3 次。' }]);
  });

  it('fails closed on malformed provider events and non-2xx responses', async () => {
    const config = getModelConfig({ APP_ENV: 'production', BAILIAN_API_KEY: 'test-key' });
    const malformed = new BailianModelClient(config, async () => sse(['not-json']));
    await expect(collect(malformed)).resolves.toContainEqual(expect.objectContaining({ code: 'MODEL_INVALID_RESPONSE' }));
    const unavailable = new BailianModelClient(config, async () => new Response('no', { status: 429 }));
    await expect(collect(unavailable)).resolves.toEqual([{ type: 'error', code: 'MODEL_UNAVAILABLE', message: '回答模型暂时不可用。' }]);
  });

  it('maps an aborted provider request to a timeout only when the client timeout fires', async () => {
    const config = getModelConfig({ APP_ENV: 'production', BAILIAN_API_KEY: 'test-key' });
    const client = new BailianModelClient(config, async (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }), 1);
    await expect(collect(client)).resolves.toEqual([{ type: 'error', code: 'MODEL_TIMEOUT', message: '回答模型响应超时。' }]);
  });
});
