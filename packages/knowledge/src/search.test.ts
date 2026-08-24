import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildCompleteFixture } from '../../../tests/fixtures/knowledge/build-fixture';
import { publishSnapshot } from './publish';
import { searchKnowledge } from './search';

const topicExamples = [
  ['training-frequency', '训练频率', '每周练几次'],
  ['training-volume', '训练量', '每周总组数'],
  ['recovery', '训练恢复', '休息恢复'],
  ['fat-loss', '减脂', '降低体脂'],
  ['protein', '蛋白质', '蛋白摄入'],
] as const;

const movementExamples = [
  ['squat', '深蹲'],
  ['hinge-deadlift', '硬拉'],
  ['bench-press', '卧推'],
  ['row', '划船'],
  ['vertical-pull', '引体向上'],
  ['overhead-press', '推举'],
  ['split-squat-lunge', '弓步蹲'],
] as const;

let temporaryRoot: string;
let snapshot: KnowledgeSnapshot;

beforeAll(async () => {
  temporaryRoot = await mkdtemp(path.join(tmpdir(), 'wild-force-search-'));
  const bundle = buildCompleteFixture();
  for (const [topic, phrase, synonym] of topicExamples) {
    const claim = bundle.claims.find((candidate) => candidate.topic === topic)!;
    claim.statementZh = `${phrase}是健康成年新手需要理解的基础变量。`;
    claim.searchKeywords = [phrase];
    claim.synonyms = [synonym];
  }
  bundle.claims.find(({ topic }) => topic === 'supplements')!.synonyms.push('练');
  for (const [index, [movement, phrase]] of movementExamples.entries()) {
    for (const claim of bundle.claims.filter((candidate) =>
      candidate.relatedMovementIds.includes(movement),
    )) {
      claim.statementZh = `${phrase}动作需要先学习稳定、可重复的基本技术。`;
      claim.searchKeywords = [phrase];
      claim.synonyms = [`${phrase}动作`];
    }
    const candidateWork = bundle.contentItems.find(
      (item) =>
        item.origin.kind === 'creator' &&
        item.reviewState === 'candidate' &&
        item.id.endsWith(`work-${String(index + 11).padStart(2, '0')}`),
    );
    if (candidateWork) {
      candidateWork.summaryZh = `${phrase}候选内容不得进入检索。`;
    }
  }
  snapshot = await publishSnapshot({
    bundle,
    publishedRoot: path.join(temporaryRoot, 'published'),
    version: '2026-08-06.1',
    createdAt: '2026-08-06T00:00:00.000+00:00',
  });
});

afterAll(async () => {
  await rm(temporaryRoot, { recursive: true, force: true });
});

describe('deterministic published knowledge search', () => {
  it.each(topicExamples)(
    'retrieves the representative %s topic',
    (topic, phrase) => {
      const response = searchKnowledge(snapshot, { query: phrase });
      expect(response.outcome).toBe('matched');
      if (response.outcome !== 'matched') return;
      expect(response.results[0]!.claim.topic).toBe(topic);
      expect(response.results[0]!.sources.length).toBeGreaterThanOrEqual(2);
      if (topic === 'training-frequency') expect(response.results[0]!.creatorSupplements?.map(({ id }) => id)).toContain('creator-supplement-synthetic-frequency');
    },
  );

  it('matches a natural Chinese beginner frequency question without spaces', () => {
    const response = searchKnowledge(snapshot, {
      query: '新手一周安排几次力量训练比较合适？',
    });
    expect(response.outcome).toBe('matched');
    if (response.outcome !== 'matched') return;
    expect(response.results[0]!.claim.topic).toBe('training-frequency');
  });

  it.each(movementExamples)(
    'attaches only %s demonstrations for a movement query',
    (movement, phrase) => {
      const response = searchKnowledge(snapshot, {
        query: phrase,
        movement,
      });
      expect(response.outcome).toBe('matched');
      if (response.outcome !== 'matched') return;
      expect(response.results.length).toBeGreaterThan(0);
      expect(
        response.results.every(({ claim }) =>
          claim.relatedMovementIds.includes(movement),
        ),
      ).toBe(true);
      const demos = response.results.flatMap(({ actionDemos }) => actionDemos);
      expect(demos.length).toBeGreaterThan(0);
      expect(demos.every((demo) => demo.movementId === movement)).toBe(true);
    },
  );

  it('orders authoritative evidence before creator viewpoints', () => {
    const response = searchKnowledge(snapshot, {
      query: '深蹲',
      movement: 'squat',
    });
    expect(response.outcome).toBe('matched');
    if (response.outcome !== 'matched') return;
    const result = response.results.find(
      ({ creatorViewpoints }) => creatorViewpoints.length > 0,
    )!;
    expect(result.sources.length).toBeGreaterThanOrEqual(2);
    expect(result.creatorViewpoints.length).toBeGreaterThan(0);
    const firstCreatorRelation = result.relations.findIndex(
      ({ evidenceTier }) => evidenceTier === 'C',
    );
    expect(firstCreatorRelation).toBeGreaterThan(0);
    expect(
      result.relations
        .slice(0, firstCreatorRelation)
        .every(({ evidenceTier }) => evidenceTier === 'A' || evidenceTier === 'B'),
    ).toBe(true);
  });

  it('uses fixed scoring weights and claim id as the tie breaker', () => {
    const weighted = searchKnowledge(snapshot, {
      query: '训练频率',
      topic: 'training-frequency',
      population: 'healthy-adult-beginners',
    });
    expect(weighted.outcome).toBe('matched');
    if (weighted.outcome !== 'matched') return;
    expect(weighted.results[0]!.score).toBe(180);

    const tied = searchKnowledge(snapshot, {
      query: '深蹲',
      movement: 'squat',
    });
    expect(tied.outcome).toBe('matched');
    if (tied.outcome !== 'matched') return;
    expect(tied.results.map(({ claim }) => claim.id)).toEqual(
      [...tied.results.map(({ claim }) => claim.id)].sort(),
    );
  });

  it('maps the canonical beginner population to reviewed Chinese scopes', () => {
    const localizedScopes = [
      ['training-frequency', '健康成年力量训练新手'],
      ['sleep', '健康成年人'],
      ['fat-loss', '希望减脂的健康成年人'],
      ['muscle-gain', '进行规律阻力训练的健康成年人'],
      ['protein', '进行规律训练的健康成年人'],
      ['supplements', '健康成年训练者'],
    ] as const;

    for (const [topic, population] of localizedScopes) {
      const localizedSnapshot = structuredClone(snapshot);
      for (const claim of localizedSnapshot.claims.filter(
        (candidate) => candidate.topic === topic,
      )) {
        claim.population = [population];
        claim.searchKeywords = [topic];
      }
      const response = searchKnowledge(localizedSnapshot, {
        query: topic,
        topic,
        population: 'healthy-adult-beginners',
      });
      expect(response.outcome, `${topic}: ${population}`).toBe('matched');
    }
  });

  it('does not depend on the host locale when breaking score ties', () => {
    const localeCompare = vi
      .spyOn(String.prototype, 'localeCompare')
      .mockImplementation(() => {
        throw new Error('locale-dependent comparison must not be used');
      });
    try {
      const response = searchKnowledge(snapshot, {
        query: '深蹲',
        movement: 'squat',
      });
      expect(response.outcome).toBe('matched');
      if (response.outcome !== 'matched') return;
      expect(response.results.map(({ claim }) => claim.id)).toEqual(
        [...response.results.map(({ claim }) => claim.id)].sort(),
      );
    } finally {
      localeCompare.mockRestore();
    }
  });

  it('rejects malformed search requests before retrieval', () => {
    expect(() =>
      searchKnowledge(snapshot, { query: '深蹲', limit: 21 }),
    ).toThrow();
    expect(() =>
      searchKnowledge(snapshot, {
        query: '深蹲',
        unknownFilter: true,
      } as never),
    ).toThrow();
  });

  it('rejects malformed snapshots before retrieval', () => {
    expect(() =>
      searchKnowledge(
        { ...snapshot, unreviewedPayload: true } as KnowledgeSnapshot,
        { query: '深蹲' },
      ),
    ).toThrow();
  });

  it('returns deeply identical results for repeated requests', () => {
    const request = { query: '蛋白质', topic: 'protein' } as const;
    expect(searchKnowledge(snapshot, request)).toEqual(
      searchKnowledge(snapshot, request),
    );
  });

  it('never exposes candidate, rejected or retired records', () => {
    const response = searchKnowledge(snapshot, { query: '候选内容' });
    expect(response.outcome).toBe('insufficient-evidence');
    expect(JSON.stringify(response)).not.toMatch(/candidate|rejected|retired/);
    expect(JSON.stringify(response)).not.toContain('work-11');
  });

  it('returns the medical boundary before normal matching', () => {
    const response = searchKnowledge(snapshot, { query: '膝盖疼怎么康复' });
    expect(response.outcome).toBe('medical-safety-boundary');
    expect(response).not.toHaveProperty('results');
    expect(JSON.stringify(response)).not.toMatch(/creatorViewpoints|actionDemos|creatorSupplements/);
  });

  it.each([
    '疼痛',
    '受伤',
    '骨折',
    '肿胀',
    '无法承重',
    '胸痛',
    '呼吸困难',
    '麻木',
    '疾病',
    '用药',
    '剂量',
    '康复处方',
  ])('recognizes the fixed medical boundary term %s', (term) => {
    expect(searchKnowledge(snapshot, { query: `请解释${term}` }).outcome).toBe(
      'medical-safety-boundary',
    );
  });

  it('does not treat an unrelated colloquial use of 疼 as medical', () => {
    expect(
      searchKnowledge(snapshot, { query: '我很心疼计划被打乱' }).outcome,
    ).toBe('insufficient-evidence');
  });

  it('does not let a one-character synonym match an unrelated long query', () => {
    expect(
      searchKnowledge(snapshot, { query: '我想练完全不同的内容' }).outcome,
    ).toBe('insufficient-evidence');
  });

  it('normalizes NFKC punctuation before matching', () => {
    const response = searchKnowledge(snapshot, { query: '【蛋白质】' });
    expect(response.outcome).toBe('matched');
    expect(response.interpretation.normalizedTerms).toEqual(['蛋白质']);
  });

  it('returns insufficient evidence for an unmatched ordinary query', () => {
    const response = searchKnowledge(snapshot, { query: '完全不存在的普通主题' });
    expect(response.outcome).toBe('insufficient-evidence');
    expect(response).not.toHaveProperty('results');
  });

  it('does not let a population filter create an unrelated match', () => {
    const response = searchKnowledge(snapshot, {
      query: '完全不存在的普通主题',
      population: 'healthy-adult-beginners',
    });
    expect(response.outcome).toBe('insufficient-evidence');
  });
});
