import { describe, expect, it } from 'vitest';
import type { LiveChatEvent } from '@wild-force/contracts/live-chat';
import { AnswerOrchestrator } from './orchestrator';
import type {
  KnowledgeContextProvider,
  ModelClient,
  ModelEvent,
  ModelInput,
} from './types';

const signal = new AbortController().signal;

async function collect(stream: AsyncIterable<LiveChatEvent>) {
  const events: LiveChatEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
}

function modelFrom(events: ModelEvent[], modelVersion?: string): ModelClient {
  return {
    ...(modelVersion ? { modelVersion } : {}),
    async *stream() {
      yield* events;
    },
  };
}

function knowledgeFrom(result: Awaited<ReturnType<KnowledgeContextProvider['search']>>): KnowledgeContextProvider {
  return { snapshotVersion: result.snapshotVersion, async search() { return result; } };
}

function answerInput(question: string, clientRequestId: string, history: ModelInput['history'] = []) {
  return { question, clientRequestId, history };
}

const matched = {
  outcome: 'matched' as const,
  snapshotVersion: '2026-08-07.1',
  contexts: [
    {
      sourceId: 'source-acsm',
      institution: 'ACSM',
      title: 'Resistance training progression',
      url: 'https://example.com/acsm',
      supportedClaim: '新手可从每周 2–3 次开始。',
      excerpt: '规律且渐进地训练。',
    },
  ],
  media: [
    {
      mediaId: 'demo-squat-001',
      creatorName: '示例教练',
      title: '深蹲动作学习示例',
      summaryZh: '演示膝盖轨迹与躯干控制。',
      purpose: '动作学习',
      originalUrl: 'https://www.douyin.com/video/123',
      playbackMode: 'external-original' as const,
      conflictState: 'aligned' as const,
    },
  ],
};

describe('AnswerOrchestrator', () => {
  it('returns a medical boundary before model completion', async () => {
    let modelCalled = false;
    const model: ModelClient = {
      async *stream() {
        modelCalled = true;
        yield { type: 'text', text: '不应出现' };
      },
    };
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom(matched),
      model,
    });
    const events = await collect(orchestrator.answer(answerInput('膝盖疼怎么康复？', 'req-1'), signal));
    expect(events.at(-1)).toMatchObject({ type: 'done', outcome: 'medical-safety-boundary' });
    expect(events.some((event) => event.type === 'citation')).toBe(false);
    expect(modelCalled).toBe(false);
  });

  it('marks low-risk evidence gaps as model supplement', async () => {
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom({
        outcome: 'insufficient-evidence',
        snapshotVersion: '2026-08-07.1',
        message: '暂无足够证据。',
      }),
      model: modelFrom([{ type: 'text', text: '可以先从轻量、渐进热身开始。' }]),
    });
    const events = await collect(orchestrator.answer(answerInput('如何安排热身？', 'req-2'), signal));
    expect(events.some((event) => event.type === 'delta' && event.sourceKind === 'model-supplement')).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: 'done', outcome: 'insufficient-evidence' });
  });

  it('emits reviewed reference media before a successful completion', async () => {
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom(matched),
      model: modelFrom([{ type: 'text', text: '回答' }]),
    });
    const events = await collect(orchestrator.answer(answerInput('新手如何学深蹲？', 'req-media'), signal));
    const mediaIndex = events.findIndex((event) => event.type === 'reference-media');
    const doneIndex = events.findIndex((event) => event.type === 'done');
    expect(mediaIndex).toBeGreaterThan(-1);
    expect(mediaIndex).toBeLessThan(doneIndex);
    expect(events[mediaIndex]).toMatchObject({ type: 'reference-media', media: { mediaId: 'demo-squat-001' } });
  });

  it('emits the real model and knowledge versions on completion', async () => {
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom(matched),
      model: modelFrom([{ type: 'text', text: '回答' }], 'fake-model-1'),
    });
    const events = await collect(orchestrator.answer(answerInput('新手训练频率？', 'req-metadata'), signal));
    expect(events.at(-1)).toMatchObject({
      type: 'done',
      metadata: {
        modelVersion: 'fake-model-1',
        knowledgeVersion: '2026-08-07.1',
      },
    });
  });

  it('does not invent completion metadata when the model version is unavailable', async () => {
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom(matched),
      model: modelFrom([{ type: 'text', text: '回答' }]),
    });
    const events = await collect(orchestrator.answer(answerInput('新手训练频率？', 'req-no-metadata'), signal));
    expect(events.at(-1)).toMatchObject({ type: 'done' });
    expect(events.at(-1)).not.toHaveProperty('metadata');
  });

  it('fails closed when the model invents a source id', async () => {
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom(matched),
      model: modelFrom([
        { type: 'citation', sourceId: 'not-in-context' },
        { type: 'text', text: '回答' },
      ]),
    });
    const events = await collect(orchestrator.answer(answerInput('新手训练频率？', 'req-3'), signal));
    expect(events.at(-1)).toMatchObject({ type: 'error', code: 'INVALID_CITATION' });
  });

  it('honors a medical boundary returned by the published search layer', async () => {
    let modelCalled = false;
    const model: ModelClient = {
      async *stream() {
        modelCalled = true;
        yield { type: 'text', text: '不应调用' };
      },
    };
    const orchestrator = new AnswerOrchestrator({
      knowledge: knowledgeFrom({ outcome: 'medical-safety-boundary', snapshotVersion: '2026-08-07.1', message: '请到正规医疗机构咨询。' }),
      model,
    });
    const events = await collect(orchestrator.answer(answerInput('请评估我的康复方案', 'req-4'), signal));
    expect(events.at(-1)).toMatchObject({ type: 'done', outcome: 'medical-safety-boundary' });
    expect(modelCalled).toBe(false);
  });

  it('uses completed history for retrieval context and model input', async () => {
    let retrievedQuestion = '';
    let modelInput: ModelInput | undefined;
    const knowledge: KnowledgeContextProvider = {
      async search(question) {
        retrievedQuestion = question;
        return matched;
      },
    };
    const model: ModelClient = {
      async *stream(input) {
        modelInput = input;
        yield { type: 'text', text: '继续回答' };
      },
    };
    const history = [{ question: '新手一周练几次？', answer: '可以从每周 2–3 次开始。' }];
    const orchestrator = new AnswerOrchestrator({ knowledge, model });
    await collect(orchestrator.answer(answerInput('那每次做几组？', 'req-5', history), signal));

    expect(retrievedQuestion).toContain('新手一周练几次？');
    expect(retrievedQuestion).toContain('那每次做几组？');
    expect(modelInput?.history).toEqual(history);
    expect(modelInput?.question).toBe('那每次做几组？');
  });
});
