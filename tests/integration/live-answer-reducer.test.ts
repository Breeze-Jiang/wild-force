import { describe, expect, it } from 'vitest';
import {
  INITIAL_LIVE_ANSWER_STATE,
  liveAnswerReducer,
} from '../../apps/web/src/features/formal-shell/live-answer-reducer';
import {
  EMPTY_PAGE_ANSWER_VERSIONS,
  appendPageAnswerVersion,
  selectPageAnswerVersion,
  selectedPageAnswerVersion,
} from '../../apps/web/src/features/formal-shell/answer-version-state';

const mediaEvent = {
  type: 'reference-media' as const,
  answerId: 'answer-1',
  clientRequestId: 'req-1',
  media: {
    mediaId: 'demo-squat-001',
    creatorName: '示例教练',
    title: '深蹲动作学习示例',
    summaryZh: '演示动作要点。',
    purpose: '动作学习',
    originalUrl: 'https://www.douyin.com/video/123',
    playbackMode: 'external-original' as const,
    conflictState: 'aligned' as const,
  },
};

describe('liveAnswerReducer media state', () => {
  it('stores the answer id and completion metadata from the stream', () => {
    let state = liveAnswerReducer(INITIAL_LIVE_ANSWER_STATE, {
      type: 'begin', generation: 1, question: '新手一周练几次？',
    });
    state = liveAnswerReducer(state, {
      type: 'event', generation: 1,
      event: { type: 'status', answerId: 'answer-1', clientRequestId: 'req-1', kind: 'retrieving', message: '检索中' },
    });
    expect(state).toMatchObject({ answerId: 'answer-1' });
    state = liveAnswerReducer(state, {
      type: 'event', generation: 1,
      event: {
        type: 'done', answerId: 'answer-1', clientRequestId: 'req-1', outcome: 'answered',
        metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
      },
    });
    expect(state).toMatchObject({
      status: 'complete',
      answerId: 'answer-1',
      metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
    });
  });

  it('stores a reference media event and deduplicates it', () => {
    let state = liveAnswerReducer(INITIAL_LIVE_ANSWER_STATE, {
      type: 'begin', generation: 1, question: '如何学习深蹲？',
    });
    state = liveAnswerReducer(state, {
      type: 'event', generation: 1,
      event: { type: 'delta', answerId: 'answer-1', clientRequestId: 'req-1', sequence: 0, text: '先学习动作。', sourceKind: 'reviewed-knowledge' },
    });
    state = liveAnswerReducer(state, { type: 'event', generation: 1, event: mediaEvent });
    const duplicate = liveAnswerReducer(state, { type: 'event', generation: 1, event: mediaEvent });
    expect(duplicate).toBe(state);
    expect(duplicate).toMatchObject({ media: [mediaEvent.media] });
  });

  it('does not accept media after completion or from an older generation', () => {
    let state = liveAnswerReducer(INITIAL_LIVE_ANSWER_STATE, {
      type: 'begin', generation: 2, question: '如何学习深蹲？',
    });
    state = liveAnswerReducer(state, {
      type: 'event', generation: 2,
      event: { type: 'done', answerId: 'answer-1', clientRequestId: 'req-1', outcome: 'answered' },
    });
    const complete = state;
    state = liveAnswerReducer(state, { type: 'event', generation: 2, event: mediaEvent });
    expect(state).toBe(complete);
    state = liveAnswerReducer(state, { type: 'event', generation: 1, event: mediaEvent });
    expect(state).toBe(complete);
  });
});

describe('page answer version state', () => {
  const complete = {
    status: 'complete' as const, generation: 1, answerId: 'answer-1', question: '一周练几次？',
    text: '每周两到三次。', citations: [], media: [], sourceKinds: new Set<'reviewed-knowledge' | 'model-supplement' | 'safety-boundary'>(), outcome: 'answered' as const,
  };

  it('appends, selects and deduplicates complete versions', () => {
    const first = appendPageAnswerVersion(EMPTY_PAGE_ANSWER_VERSIONS, complete);
    expect(selectedPageAnswerVersion(first)?.answerId).toBe('answer-1');
    expect(appendPageAnswerVersion(first, complete)).toBe(first);
    const second = appendPageAnswerVersion(first, { ...complete, generation: 2, answerId: 'answer-2', text: '按恢复调整。' });
    expect(selectedPageAnswerVersion(second)?.answerId).toBe('answer-2');
    expect(selectedPageAnswerVersion(selectPageAnswerVersion(second, 'answer-1'))?.text).toBe('每周两到三次。');
    expect(selectPageAnswerVersion(second, 'missing')).toBe(second);
  });

  it('keeps at most ten versions', () => {
    let state = EMPTY_PAGE_ANSWER_VERSIONS;
    for (let index = 0; index < 11; index += 1) {
      state = appendPageAnswerVersion(state, { ...complete, generation: index + 1, answerId: `answer-${index}` });
    }
    expect(state.versions).toHaveLength(10);
  });
});
