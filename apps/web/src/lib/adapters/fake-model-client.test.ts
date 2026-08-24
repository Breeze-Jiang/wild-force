import { describe, expect, it } from 'vitest';
import type { ModelInput } from '@wild-force/answer/types';
import { FakeModelClient } from './fake-model-client';

const matchedContext = {
  sourceId: 'source-training-frequency',
  institution: 'ACSM',
  title: 'Resistance training frequency',
  url: 'https://example.com/training-frequency',
  supportedClaim: '健康成年新手可以从每周 2-3 次力量训练开始。',
  excerpt: '健康成年新手可以从每周 2-3 次力量训练开始。',
};

function input(question: string): ModelInput {
  return {
    question,
    contexts: [matchedContext],
    sourceKind: 'reviewed-knowledge',
    history: [{
      question: '新手一周练几次力量训练？',
      answer: '健康成年新手可以从每周 2-3 次力量训练开始。',
    }],
  };
}

async function collect(inputValue: ModelInput) {
  const events = [];
  for await (const event of new FakeModelClient().stream(inputValue)) {
    events.push(event);
  }
  return events;
}

describe('FakeModelClient', () => {
  it('does not reuse retrieved fitness context for a social greeting', async () => {
    const events = await collect(input('你好'));

    expect(events.some((event) => event.type === 'citation')).toBe(false);
    expect(events).toEqual([
      {
        type: 'text',
        text: '你好！我是阿野，可以帮你解答训练、饮食和恢复问题。',
      },
    ]);
  });
});
