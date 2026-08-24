import { describe, expect, it } from 'vitest';
import type { KnowledgeSearchResponse } from '@wild-force/contracts/knowledge';
import { createKnowledgeContextProvider } from './knowledge-context';

const source = {
  id: 'source-acsm',
  kind: 'guideline',
  tier: 'A',
  authorsOrInstitution: ['ACSM'],
  title: 'Resistance training progression',
  originalUrl: 'https://example.com/acsm',
  language: 'en',
  publisherDomain: 'example.com',
  retrievedAt: '2026-08-06T00:00:00.000Z',
  contentFingerprint: `sha256:${'a'.repeat(64)}`,
  lastVerifiedAt: '2026-08-06T00:00:00.000Z',
  licenseUseNote: 'link only',
  fullContentStoragePermitted: false,
  reviewState: 'admitted',
  population: ['healthy-adult-beginners'],
  geography: ['global'],
  applicability: ['general'],
  topicTags: ['training-frequency'],
} as const;

const response = {
  outcome: 'matched',
  snapshotVersion: 'snapshot-1',
  query: '训练频率',
  interpretation: {
    normalizedTerms: ['训练频率'],
    topics: ['training-frequency'],
    movements: [],
  },
  results: [
    {
      claim: {
        id: 'claim-frequency',
        topic: 'training-frequency',
        statementZh: '健康成年新手可从每周 2–3 次开始。',
        population: ['healthy-adult-beginners'],
        conditions: [],
        exclusions: [],
        risk: 'ordinary',
        claimType: 'recommendation',
        evidenceStrength: 'high',
        publicationState: 'published',
        reviewerDecision: 'approve',
        relatedMovementIds: [],
        searchKeywords: ['训练频率'],
        synonyms: ['每周练几次'],
      },
      score: 10,
      sources: [source],
        relations: [],
      creatorViewpoints: [
        {
          id: 'creator-work-squat-001',
          title: '深蹲动作学习',
          originalUrl: 'https://www.douyin.com/video/123',
          availability: 'available',
          summaryZh: '演示深蹲时膝盖轨迹与躯干控制。',
          contentFingerprint: `sha256:${'b'.repeat(64)}`,
          extractionMethod: 'public-caption',
          commercialContent: false,
          risk: 'ordinary',
          reviewState: 'published',
          origin: { kind: 'creator', creatorId: 'creator-coach' },
          contentKind: 'creator-work',
        },
      ],
      actionDemos: [
        {
          id: 'demo-squat-001',
          movementId: 'squat',
          creatorWorkId: 'creator-work-squat-001',
          creatorId: 'creator-coach',
          visibleTitle: '深蹲动作学习示例',
          purpose: '帮助新手观察膝盖轨迹。',
          targetArea: '下肢',
          stepSummary: ['建立稳定站姿', '控制下蹲与起身'],
          verifiedTechniquePoints: ['保持足底稳定'],
          commonErrors: ['脚跟离地'],
          safetyNotes: ['出现疼痛时停止练习'],
          originalUrl: 'https://www.douyin.com/video/123',
          lastCheckedAt: '2026-08-06T00:00:00.000Z',
          publicationState: 'published',
          playbackMode: 'external-original',
          availability: 'available',
        },
      ],
      creatorSupplements: [
        {
          id: 'creator-supplement-frequency-001', creatorWorkId: 'creator-work-squat-001', creatorId: 'creator-coach',
          visibleTitle: '训练频率经验补充', summaryZh: '用于理解训练安排的补充视频。',
          purpose: '只作权威回答后的补充参考。', topicIds: ['training-frequency'], restrictionNotes: ['不作为个体处方'],
          originalUrl: 'https://www.douyin.com/video/123', lastCheckedAt: '2026-08-06T00:00:00.000Z',
          publicationState: 'published', playbackMode: 'external-original', availability: 'available',
        },
      ],
    },
  ],
} as unknown as KnowledgeSearchResponse;

const matchedResponse = response as Extract<KnowledgeSearchResponse, { outcome: 'matched' }>;

describe('createKnowledgeContextProvider', () => {
  it('exposes only published source-backed contexts', async () => {
    const provider = createKnowledgeContextProvider(async () => response, {
      creatorNames: new Map([['creator-coach', '示例教练']]),
    });
    const result = await provider.search('训练频率', new AbortController().signal);
    expect(result).toMatchObject({ outcome: 'matched', snapshotVersion: 'snapshot-1' });
    if (result.outcome !== 'matched') return;
    expect(result.contexts).toEqual([
      {
        sourceId: 'source-acsm',
        institution: 'ACSM',
        title: 'Resistance training progression',
        url: 'https://example.com/acsm',
        supportedClaim: '健康成年新手可从每周 2–3 次开始。',
        excerpt: '健康成年新手可从每周 2–3 次开始。',
      },
    ]);
    expect(result.media).toEqual([
      {
        mediaId: 'creator-supplement-frequency-001',
        creatorName: '示例教练',
        title: '训练频率经验补充',
        summaryZh: '用于理解训练安排的补充视频。',
        purpose: '只作权威回答后的补充参考。',
        originalUrl: 'https://www.douyin.com/video/123',
        playbackMode: 'external-original',
        conflictState: 'not-applicable',
      },
      {
        mediaId: 'demo-squat-001',
        creatorName: '示例教练',
        title: '深蹲动作学习示例',
        summaryZh: '演示深蹲时膝盖轨迹与躯干控制。',
        purpose: '帮助新手观察膝盖轨迹。',
        originalUrl: 'https://www.douyin.com/video/123',
        playbackMode: 'external-original',
        conflictState: 'not-applicable',
      },
    ]);
  });

  it('drops media that does not have an admitted creator display name', async () => {
    const provider = createKnowledgeContextProvider(async () => response);
    const result = await provider.search('训练频率', new AbortController().signal);
    expect(result.outcome).toBe('matched');
    if (result.outcome === 'matched') expect(result.media).toEqual([]);
  });

  it('drops action demos that are not published', async () => {
    const unpublishedResponse = {
      ...matchedResponse,
      results: matchedResponse.results.map((item) => ({
        ...item,
        actionDemos: item.actionDemos.map((demo) => ({
          ...demo,
          publicationState: 'candidate',
        })),
      })),
    } as unknown as KnowledgeSearchResponse;
    const provider = createKnowledgeContextProvider(async () => unpublishedResponse, {
      creatorNames: new Map([['creator-coach', '示例教练']]),
    });
    await expect(
      provider.search('训练频率', new AbortController().signal),
    ).rejects.toThrow(/publicationState/);
  });
});
