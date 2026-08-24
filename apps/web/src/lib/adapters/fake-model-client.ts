import type { ModelClient, ModelInput, ModelEvent } from '@wild-force/answer/types';

const socialInputs = new Set([
  '你好',
  '您好',
  '嗨',
  '哈喽',
  'hello',
  'hi',
  '谢谢',
  '感谢',
  '再见',
  '拜拜',
  '在吗',
  '早上好',
  '晚上好',
]);

function isSocialInput(question: string) {
  const normalized = question
    .trim()
    .toLocaleLowerCase()
    .replace(/[!！?？,.，。;；:：、\s]/gu, '');
  return socialInputs.has(normalized);
}

export class FakeModelClient implements ModelClient {
  readonly modelVersion = 'fake-model-1';

  async *stream(input: ModelInput): AsyncIterable<ModelEvent> {
    if (isSocialInput(input.question)) {
      yield {
        type: 'text',
        text: '你好！我是阿野，可以帮你解答训练、饮食和恢复问题。',
      };
      return;
    }

    if (input.contexts.length > 0) {
      const context = input.contexts[0]!;
      yield { type: 'citation', sourceId: context.sourceId };
      yield {
        type: 'text',
        text: `${input.history.length > 0 ? '已结合当前页面中的上轮对话理解本次追问。\n\n' : ''}根据已审核资料，${context.supportedClaim}\n\n阿野知识补充：具体安排应结合你的训练经验、时间和恢复情况逐步调整。`,
      };
      return;
    }
    yield {
      type: 'text',
      text: '阿野知识补充：当前已审核资料没有覆盖这个问题。可以先提供你的训练目标、经验和限制，我会给出一般性建议；如涉及疼痛、伤病、疾病或用药，请咨询正规医疗机构。',
    };
  }
}
