import { describe, expect, it, vi } from 'vitest';
import {
  DEMO_CHAT_QUESTION,
  demoChatEventSchema,
} from '@wild-force/contracts/demo-chat';
import {
  createDemoChatResponse,
  POST,
} from '../../apps/web/src/app/api/chat/demo/route';

function request(body: string, signal?: AbortSignal) {
  return new Request('http://localhost/api/chat/demo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    signal,
  });
}

async function events(response: Response) {
  return (await response.text())
    .trim()
    .split('\n')
    .map((line) => demoChatEventSchema.parse(JSON.parse(line)));
}

describe('demo chat route', () => {
  it('streams three ordered blocks, two sources and completion', async () => {
    const response = createDemoChatResponse(
      { question: DEMO_CHAT_QUESTION, scenario: 'success' },
      new AbortController().signal,
      async () => true,
    );

    expect(response.headers.get('content-type')).toBe(
      'application/x-ndjson; charset=utf-8',
    );
    expect(response.headers.get('cache-control')).toBe('no-store');

    const output = await events(response);
    expect(output.map((event) => event.type)).toEqual([
      'answer-start',
      'answer-block',
      'answer-block',
      'answer-block',
      'answer-sources',
      'answer-complete',
    ]);
    expect(
      output
        .filter((event) => event.type === 'answer-block')
        .map((event) => event.index),
    ).toEqual([0, 1, 2]);
    const sourceEvent = output.at(-2);
    expect(sourceEvent?.type).toBe('answer-sources');
    if (sourceEvent?.type !== 'answer-sources') {
      throw new Error('expected answer-sources before completion');
    }
    expect(sourceEvent.sources).toHaveLength(2);
  });

  it('ends the controlled failure after block zero', async () => {
    const output = await events(
      createDemoChatResponse(
        { question: DEMO_CHAT_QUESTION, scenario: 'failure' },
        new AbortController().signal,
        async () => true,
      ),
    );

    expect(
      output.map((event) => [
        event.type,
        event.type === 'answer-block' ? event.index : undefined,
      ]),
    ).toEqual([
      ['answer-start', undefined],
      ['answer-block', 0],
      ['answer-error', undefined],
    ]);
  });

  it('returns 400 for malformed JSON and strict-shape failures', async () => {
    const malformed = await POST(request('{'));
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({
      error: 'INVALID_REQUEST',
      message: '请求格式无效。',
    });

    const unknownField = await POST(
      request(
        JSON.stringify({
          question: DEMO_CHAT_QUESTION,
          scenario: 'success',
          extra: true,
        }),
      ),
    );
    expect(unknownField.status).toBe(400);

    const wrongContentType = await POST(
      new Request('http://localhost/api/chat/demo', {
        method: 'POST',
        headers: { 'content-type': 'text/plain' },
        body: JSON.stringify({
          question: DEMO_CHAT_QUESTION,
          scenario: 'success',
        }),
      }),
    );
    expect(wrongContentType.status).toBe(400);
  });

  it('returns 422 without answer content for an unsupported question', async () => {
    const response = await POST(
      request(
        JSON.stringify({
          question: '��一个合法问题',
          scenario: 'success',
        }),
      ),
    );

    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({
      error: 'UNSUPPORTED_QUESTION',
      message: '当前本地演示仅支持指定问题。',
    });
  });

  it('stops scheduling writes when the reader cancels', async () => {
    let observedSignal: AbortSignal | undefined;
    const delay = vi.fn(
      (_milliseconds: number, signal: AbortSignal) =>
        new Promise<boolean>((resolve) => {
          observedSignal = signal;
          signal.addEventListener('abort', () => resolve(false), {
            once: true,
          });
        }),
    );
    const response = createDemoChatResponse(
      { question: DEMO_CHAT_QUESTION, scenario: 'success' },
      new AbortController().signal,
      delay,
    );
    const reader = response.body?.getReader();
    expect(reader).toBeDefined();

    const first = await reader?.read();
    expect(first?.done).toBe(false);
    await reader?.cancel();
    await Promise.resolve();

    expect(observedSignal?.aborted).toBe(true);
    expect(delay).toHaveBeenCalledTimes(1);
  });
});
