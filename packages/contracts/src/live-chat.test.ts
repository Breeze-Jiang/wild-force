import { describe, expect, it } from 'vitest';
import {
  liveChatErrorSchema,
  liveChatEventSchema,
  liveChatRequestSchema,
} from './live-chat';

const request = {
  question: '新手一周练几次力量训练？',
  clientRequestId: 'req-001',
} as const;

const source = {
  sourceId: 'source-acsm-2009-progression-models',
  institution: 'American College of Sports Medicine',
  title: 'Progression models in resistance training for healthy adults',
  url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
  supportedClaim: '健康成年新手可以从规律、渐进的力量训练开始。',
} as const;

describe('liveChatRequestSchema', () => {
  it('trims a bounded free-form question', () => {
    expect(
      liveChatRequestSchema.parse({
        ...request,
        question: ` ${request.question} `,
      }),
    ).toEqual(request);
  });

  it('accepts only a bounded history of completed question-answer turns', () => {
    const parsed = liveChatRequestSchema.parse({
      ...request,
      history: [{ question: '上一问', answer: '上一轮回答' }],
    });
    expect(parsed.history).toEqual([{ question: '上一问', answer: '上一轮回答' }]);
  });

  it.each([
    {},
    { question: '', clientRequestId: 'req-001' },
    { question: '深蹲怎么学？', clientRequestId: 'bad id' },
    { ...request, extra: true },
    { ...request, history: Array.from({ length: 7 }, () => ({ question: '问', answer: '答' })) },
    { ...request, history: [{ question: '问', answer: '' }] },
  ])('rejects invalid or unknown request fields: %j', (value) => {
    expect(liveChatRequestSchema.safeParse(value).success).toBe(false);
  });
});

describe('liveChatEventSchema', () => {
  it.each([
    {
      type: 'status',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      kind: 'retrieving',
      message: '正在检索已审核资料。',
    },
    {
      type: 'delta',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      sequence: 0,
      text: '大多数健康成年新手可以从每周 2–3 次开始。',
      sourceKind: 'reviewed-knowledge',
    },
    {
      type: 'citation',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      source,
    },
    {
      type: 'reference-media',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      media: {
        mediaId: 'demo-squat-001',
        creatorName: '示例教练',
        title: '深蹲动作学习示例',
        summaryZh: '演示膝盖轨迹和躯干控制。',
        purpose: '动作学习',
        originalUrl: 'https://www.douyin.com/video/123',
        playbackMode: 'external-original',
        conflictState: 'aligned',
      },
    },
    {
      type: 'done',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      outcome: 'answered',
      metadata: {
        modelVersion: 'qwen-plus-runtime',
        knowledgeVersion: '2026-08-07.1',
      },
    },
    {
      type: 'error',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      code: 'MODEL_UNAVAILABLE',
      message: '回答服务暂时不可用，请稍后重试。',
    },
  ])('accepts event variant %j', (event) => {
    expect(liveChatEventSchema.safeParse(event).success).toBe(true);
  });

  it('rejects unknown fields and unsupported event types', () => {
    expect(
      liveChatEventSchema.safeParse({
        type: 'done',
        answerId: 'answer-001',
        clientRequestId: request.clientRequestId,
        outcome: 'answered',
        html: '<script>alert(1)</script>',
      }).success,
    ).toBe(false);
    expect(liveChatEventSchema.safeParse({ type: 'token' }).success).toBe(
      false,
    );
    expect(
      liveChatEventSchema.safeParse({
        type: 'reference-media',
        answerId: 'answer-001',
        clientRequestId: request.clientRequestId,
        media: {
          mediaId: 'demo-squat-001',
          creatorName: '示例教练',
          title: '深蹲动作学习示例',
          summaryZh: '演示膝盖轨迹和躯干控制。',
          purpose: '动作学习',
          originalUrl: 'javascript:alert(1)',
          playbackMode: 'external-original',
          conflictState: 'aligned',
        },
      }).success,
    ).toBe(false);
  });

  it('rejects incomplete or malformed answer metadata', () => {
    const base = {
      type: 'done',
      answerId: 'answer-001',
      clientRequestId: request.clientRequestId,
      outcome: 'answered',
    };
    expect(
      liveChatEventSchema.safeParse({
        ...base,
        metadata: { modelVersion: 'qwen-plus-runtime' },
      }).success,
    ).toBe(false);
    expect(
      liveChatEventSchema.safeParse({
        ...base,
        metadata: {
          modelVersion: 'qwen-plus-runtime',
          knowledgeVersion: 'latest',
        },
      }).success,
    ).toBe(false);
  });
});

describe('liveChatErrorSchema', () => {
  it('keeps public errors separate from provider details', () => {
    expect(
      liveChatErrorSchema.safeParse({
        error: 'INVALID_REQUEST',
        message: '请求格式无效。',
      }).success,
    ).toBe(true);
    expect(
      liveChatErrorSchema.safeParse({
        error: 'INVALID_REQUEST',
        message: 'C:\\secret\\stack-trace',
        providerError: 'token leaked',
      }).success,
    ).toBe(false);
    expect(
      liveChatErrorSchema.safeParse({
        error: 'AUTH_UNAVAILABLE',
        message: '认证服务暂时不可用，请稍后重试。',
      }).success,
    ).toBe(true);
    expect(
      liveChatErrorSchema.safeParse({
        error: 'QUOTA_EXCEEDED',
        message: '当前配额已用尽，请稍后重试。',
      }).success,
    ).toBe(true);
  });
});
