import { describe, expect, it } from 'vitest';
import type { LiveChatEvent } from '@wild-force/contracts/live-chat';
import { LiveStreamProtocolError, parseLiveChatResponse } from '../../apps/web/src/features/formal-shell/live-ndjson-parser';

const ids = { answerId: 'answer-1', clientRequestId: 'req-1' } as const;

function responseFor(events: unknown[]) {
  return new Response(`${events.map((event) => JSON.stringify(event)).join('\n')}\n`, {
    headers: { 'content-type': 'application/x-ndjson' },
  });
}

function validEvents(): LiveChatEvent[] {
  return [
    { type: 'status', ...ids, kind: 'retrieving', message: '正在检索已审核资料。' },
    { type: 'status', ...ids, kind: 'composing', message: '正在依据资料组织回答。' },
    { type: 'delta', ...ids, sequence: 0, text: '结论', sourceKind: 'reviewed-knowledge' },
    {
      type: 'reference-media',
      ...ids,
      media: {
        mediaId: 'demo-squat-001',
        creatorName: '示例教练',
        title: '深蹲动作学习示例',
        summaryZh: '演示动作要点。',
        purpose: '动作学习',
        originalUrl: 'https://www.douyin.com/video/123',
        playbackMode: 'external-original',
        conflictState: 'aligned',
      },
    },
    { type: 'done', ...ids, outcome: 'answered' },
  ];
}

describe('parseLiveChatResponse', () => {
  it('accepts a valid stream and forwards each event', async () => {
    const events: LiveChatEvent[] = [];
    await parseLiveChatResponse(responseFor(validEvents()), (event) => events.push(event));
    expect(events).toEqual(validEvents());
  });

  it('fails when the stream ends without a terminal event', async () => {
    const events = validEvents().slice(0, 3);
    await expect(parseLiveChatResponse(responseFor(events), () => undefined)).rejects.toBeInstanceOf(LiveStreamProtocolError);
  });

  it('fails when delta sequences are not contiguous', async () => {
    const events = validEvents();
    events[2] = { ...events[2]!, sequence: 2 };
    await expect(parseLiveChatResponse(responseFor(events), () => undefined)).rejects.toBeInstanceOf(LiveStreamProtocolError);
  });

  it('fails when an event arrives after a terminal event', async () => {
    const events = [...validEvents(), { type: 'delta', ...ids, sequence: 1, text: '迟到', sourceKind: 'reviewed-knowledge' }];
    await expect(parseLiveChatResponse(responseFor(events), () => undefined)).rejects.toBeInstanceOf(LiveStreamProtocolError);
  });

  it('fails when media arrives before any answer body', async () => {
    const events = [
      validEvents()[0]!,
      validEvents()[1]!,
      validEvents()[3]!,
    ];
    await expect(parseLiveChatResponse(responseFor(events), () => undefined)).rejects.toBeInstanceOf(LiveStreamProtocolError);
  });
});
