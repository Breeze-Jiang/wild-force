import { describe, expect, it } from 'vitest';
import {
  DEMO_ANSWER_ID,
  DEMO_CHAT_QUESTION,
  demoChatEventSchema,
} from '@wild-force/contracts/demo-chat';
import type { DemoChatEvent } from '@wild-force/contracts/demo-chat';
import { DEMO_ANSWER_BLOCKS, DEMO_SOURCES } from '../../apps/web/src/features/formal-shell/demo-answer-content';
import {
  INITIAL_DEMO_ANSWER_STATE,
  demoAnswerReducer,
} from '../../apps/web/src/features/formal-shell/demo-answer-reducer';
import {
  DemoStreamProtocolError,
  parseDemoChatResponse,
} from '../../apps/web/src/features/formal-shell/demo-ndjson-parser';

const successEvents = [
  demoChatEventSchema.parse({
    type: 'answer-start',
    answerId: DEMO_ANSWER_ID,
    evidenceKind: 'static-demo',
  }),
  ...DEMO_ANSWER_BLOCKS.map((block, index) =>
    demoChatEventSchema.parse({
      type: 'answer-block',
      answerId: DEMO_ANSWER_ID,
      index,
      block,
    }),
  ),
  demoChatEventSchema.parse({
    type: 'answer-sources',
    answerId: DEMO_ANSWER_ID,
    sources: DEMO_SOURCES,
  }),
  demoChatEventSchema.parse({
    type: 'answer-complete',
    answerId: DEMO_ANSWER_ID,
  }),
] satisfies DemoChatEvent[];

function ndjson(events: DemoChatEvent[]) {
  return new Response(
    `${events.map((event) => JSON.stringify(event)).join('\n')}\n`,
    { headers: { 'content-type': 'application/x-ndjson; charset=utf-8' } },
  );
}

describe('demo answer reducer', () => {
  it('reaches complete only after three blocks and two sources', async () => {
    const accepted: DemoChatEvent[] = [];
    await parseDemoChatResponse(ndjson(successEvents), (event) =>
      accepted.push(event),
    );

    const state = accepted.reduce(
      (current, event) =>
        demoAnswerReducer(current, { type: 'event', generation: 1, event }),
      demoAnswerReducer(INITIAL_DEMO_ANSWER_STATE, {
        type: 'begin',
        generation: 1,
        question: DEMO_CHAT_QUESTION,
      }),
    );

    expect(state.status).toBe('complete');
    if (state.status !== 'complete') throw new Error('expected complete state');
    expect(state.blocks).toHaveLength(3);
    expect(state.sources).toHaveLength(2);
  });

  it('retains a partial block after stop and ignores later events', () => {
    const begun = demoAnswerReducer(INITIAL_DEMO_ANSWER_STATE, {
      type: 'begin',
      generation: 3,
      question: DEMO_CHAT_QUESTION,
    });
    const started = demoAnswerReducer(begun, {
      type: 'event',
      generation: 3,
      event: successEvents[0]!,
    });
    const partial = demoAnswerReducer(started, {
      type: 'event',
      generation: 3,
      event: successEvents[1]!,
    });
    const stopped = demoAnswerReducer(partial, {
      type: 'stop',
      generation: 3,
    });

    expect(stopped.status).toBe('stopped');
    if (stopped.status !== 'stopped') throw new Error('expected stopped state');
    expect(stopped.blocks).toHaveLength(1);
    expect(
      demoAnswerReducer(stopped, {
        type: 'event',
        generation: 3,
        event: successEvents[2]!,
      }),
    ).toBe(stopped);
    expect(
      demoAnswerReducer(stopped, {
        type: 'event',
        generation: 2,
        event: successEvents[2]!,
      }),
    ).toBe(stopped);
  });

  it('retains the first block in the controlled failed state', () => {
    const failed = [
      successEvents[0]!,
      successEvents[1]!,
      demoChatEventSchema.parse({
        type: 'answer-error',
        answerId: DEMO_ANSWER_ID,
        code: 'DEMO_STREAM_INTERRUPTED',
        message: '本地演示流已中断，请重试。',
      }),
    ].reduce(
      (state, event) =>
        demoAnswerReducer(state, { type: 'event', generation: 4, event }),
      demoAnswerReducer(INITIAL_DEMO_ANSWER_STATE, {
        type: 'begin',
        generation: 4,
        question: DEMO_CHAT_QUESTION,
      }),
    );

    expect(failed.status).toBe('failed');
    if (failed.status !== 'failed') throw new Error('expected failed state');
    expect(failed.blocks).toHaveLength(1);
    expect(failed.sources).toEqual([]);
  });

  it('rejects duplicate or out-of-order block actions defensively', () => {
    const begun = demoAnswerReducer(INITIAL_DEMO_ANSWER_STATE, {
      type: 'begin',
      generation: 8,
      question: DEMO_CHAT_QUESTION,
    });
    const started = demoAnswerReducer(begun, {
      type: 'event',
      generation: 8,
      event: successEvents[0]!,
    });
    const outOfOrder = demoAnswerReducer(started, {
      type: 'event',
      generation: 8,
      event: successEvents[2]!,
    });
    expect(outOfOrder).toBe(started);
  });
});

describe('demo NDJSON parser', () => {
  it('decodes a Chinese event split inside a UTF-8 code point', async () => {
    const bytes = new TextEncoder().encode(
      `${successEvents.map((event) => JSON.stringify(event)).join('\n')}\n`,
    );
    const split = bytes.findIndex((byte) => byte > 0x7f) + 1;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, split));
        controller.enqueue(bytes.slice(split));
        controller.close();
      },
    });
    const accepted: DemoChatEvent[] = [];
    await parseDemoChatResponse(
      new Response(body, {
        headers: { 'content-type': 'application/x-ndjson; charset=utf-8' },
      }),
      (event) => accepted.push(event),
    );
    expect(accepted).toEqual(successEvents);
  });

  it.each([
    ['sources before blocks', [successEvents[0]!, successEvents[4]!]],
    [
      'duplicate block index',
      [successEvents[0]!, successEvents[1]!, successEvents[1]!],
    ],
    [
      'completion without sources',
      [...successEvents.slice(0, 4), successEvents[5]!],
    ],
    ['premature eof', successEvents.slice(0, 2)],
    ['event after completion', [...successEvents, successEvents[5]!]],
  ])('rejects %s', async (_name, streamEvents) => {
    await expect(
      parseDemoChatResponse(ndjson(streamEvents), () => undefined),
    ).rejects.toBeInstanceOf(DemoStreamProtocolError);
  });

  it('rejects invalid content type, unknown fields and oversized lines', async () => {
    await expect(
      parseDemoChatResponse(new Response('text'), () => undefined),
    ).rejects.toBeInstanceOf(DemoStreamProtocolError);

    const unknown = `${JSON.stringify({ ...successEvents[0], extra: true })}\n`;
    await expect(
      parseDemoChatResponse(
        new Response(unknown, {
          headers: { 'content-type': 'application/x-ndjson' },
        }),
        () => undefined,
      ),
    ).rejects.toBeInstanceOf(DemoStreamProtocolError);

    const oversized = `${JSON.stringify({ value: 'x'.repeat(33 * 1024) })}\n`;
    await expect(
      parseDemoChatResponse(
        new Response(oversized, {
          headers: { 'content-type': 'application/x-ndjson' },
        }),
        () => undefined,
      ),
    ).rejects.toBeInstanceOf(DemoStreamProtocolError);
  });
});
