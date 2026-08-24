import {
  knowledgeSearchRequestSchema,
  knowledgeSearchResponseSchema,
  knowledgeSnapshotSchema,
} from '@wild-force/contracts/knowledge';
import type {
  EvidenceRelation,
  KnowledgeClaim,
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
  KnowledgeSnapshot,
} from '@wild-force/contracts/knowledge';

const MEDICAL_BOUNDARY_TERMS = [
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
] as const;

const MEDICAL_BOUNDARY_MESSAGE =
  '这个问题涉及疼痛、伤病、疾病、用药或个体化康复边界。当前知识库不提供诊断、用药剂量或康复处方；如有明显肿胀、无法承重、胸痛、呼吸困难、麻木等情况，请及时寻求专业医疗帮助。';

const INSUFFICIENT_EVIDENCE_MESSAGE =
  '当前已发布并审核的知识不足以可靠回答这个问题。';

// The request contract uses a stable machine key while the curated corpus
// keeps the reviewed population scope in Chinese. Keep this translation at
// the retrieval boundary so stored evidence remains readable and auditable.
const POPULATION_ALIASES: Record<string, readonly string[]> = {
  'healthy adult beginners': [
    'healthy adult beginners',
    '健康成年力量训练新手',
    '健康成年人',
    '希望减脂的健康成年人',
    '进行规律阻力训练的健康成年人',
    '进行规律训练的健康成年人',
    '健康成年训练者',
  ],
};

export type KnowledgeSearchInput = Omit<KnowledgeSearchRequest, 'limit'> & {
  limit?: number;
};

const punctuationPattern =
  /[，。！？；：、（）【】《》“”‘’…—·,.!?;:()[\]{}<>/\\|'"_-]+/g;

export function normalizeKnowledgeText(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(punctuationPattern, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueSorted(values: Iterable<string>) {
  return [...new Set(values)].sort(compareCodePoints);
}

function compareCodePoints(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function queryTerms(normalizedQuery: string) {
  return uniqueSorted(normalizedQuery.split(' ').filter(Boolean));
}

function queryMatchTerms(normalizedQuery: string, terms: string[]) {
  const chunks = normalizedQuery.match(/[\u3400-\u9fff]+/g) ?? [];
  const ngrams: string[] = [];
  for (const chunk of chunks) {
    for (const size of [2, 3]) {
      if (chunk.length < size) continue;
      for (let index = 0; index <= chunk.length - size; index += 1) {
        ngrams.push(chunk.slice(index, index + size));
      }
    }
  }
  return uniqueSorted([...terms, ...ngrams]);
}

function longChineseMatchBonus(
  claim: KnowledgeClaim,
  normalizedQuery: string,
  terms: string[],
) {
  if ([...normalizedQuery].length <= 8) return 0;
  const fields = [...claim.searchKeywords, ...claim.synonyms];
  const matchedTerms = queryMatchTerms(normalizedQuery, terms).filter((term) =>
    fields.some((field) => fieldMatches(field, term, [term])),
  );
  return Math.min(matchedTerms.length, 8);
}

function fieldMatches(
  field: string,
  normalizedQuery: string,
  terms: string[],
) {
  const normalizedField = normalizeKnowledgeText(field);
  if (!normalizedField) return false;
  return [normalizedQuery, ...terms].some((candidate) => {
    if (!candidate) return false;
    if (normalizedField === candidate) return true;
    if ([...normalizedField].length < 2 || [...candidate].length < 2) {
      return false;
    }
    return (
      normalizedField.includes(candidate) || candidate.includes(normalizedField)
    );
  });
}

function matchesPopulation(claim: KnowledgeClaim, population: string) {
  const normalizedPopulation = normalizeKnowledgeText(population);
  const acceptedPopulations = POPULATION_ALIASES[normalizedPopulation] ?? [
    normalizedPopulation,
  ];
  return claim.population.some(
    (candidate) =>
      acceptedPopulations.includes(normalizeKnowledgeText(candidate)),
  );
}

export function claimMatchesKnowledgeFilters(
  claim: KnowledgeClaim,
  request: KnowledgeSearchRequest,
) {
  if (request.topic && claim.topic !== request.topic) return false;
  if (
    request.movement &&
    !claim.relatedMovementIds.includes(request.movement)
  ) {
    return false;
  }
  if (request.population && !matchesPopulation(claim, request.population)) {
    return false;
  }
  return true;
}

function scoreClaim(
  claim: KnowledgeClaim,
  request: KnowledgeSearchRequest,
  normalizedQuery: string,
  terms: string[],
) {
  if (!claimMatchesKnowledgeFilters(claim, request)) return null;

  let score = 0;
  if (
    normalizedQuery.length > 0 &&
    normalizeKnowledgeText(claim.statementZh).includes(normalizedQuery)
  ) {
    score += 100;
  }
  if (
    claim.searchKeywords.some((keyword) =>
      fieldMatches(keyword, normalizedQuery, terms),
    )
  ) {
    score += 40;
  }
  if (
    claim.synonyms.some((synonym) =>
      fieldMatches(synonym, normalizedQuery, terms),
    )
  ) {
    score += 30;
  }
  score += longChineseMatchBonus(claim, normalizedQuery, terms);
  if (request.topic) score += 25;
  if (request.movement) score += 25;
  if (request.population && score > 0) score += 15;

  return score > 0 ? score : null;
}

function relationOrder(left: EvidenceRelation, right: EvidenceRelation) {
  const tierOrder = { A: 0, B: 1, C: 2 } as const;
  return (
    tierOrder[left.evidenceTier] - tierOrder[right.evidenceTier] ||
    compareCodePoints(left.id, right.id)
  );
}

export type SearchIndexes = {
  contentById: Map<string, KnowledgeSnapshot['contentItems'][number]>;
  sourceById: Map<string, KnowledgeSnapshot['sources'][number]>;
  relationsByClaimId: Map<string, EvidenceRelation[]>;
  actionDemosByCreatorWorkId: Map<
    string,
    Map<string, KnowledgeSnapshot['actionDemos']>
  >;
  creatorSupplementsByTopic: Map<string, NonNullable<KnowledgeSnapshot['creatorSupplements']>>;
};

export function buildSearchIndexes(snapshot: KnowledgeSnapshot): SearchIndexes {
  const relationsByClaimId = new Map<string, EvidenceRelation[]>();
  for (const relation of snapshot.evidenceRelations) {
    const relations = relationsByClaimId.get(relation.claimId) ?? [];
    relations.push(relation);
    relationsByClaimId.set(relation.claimId, relations);
  }
  for (const relations of relationsByClaimId.values()) {
    relations.sort(relationOrder);
  }

  const actionDemosByCreatorWorkId = new Map<
    string,
    Map<string, KnowledgeSnapshot['actionDemos']>
  >();
  for (const demo of snapshot.actionDemos) {
    const demosByMovement =
      actionDemosByCreatorWorkId.get(demo.creatorWorkId) ?? new Map();
    const demos = demosByMovement.get(demo.movementId) ?? [];
    demos.push(demo);
    demosByMovement.set(demo.movementId, demos);
    actionDemosByCreatorWorkId.set(demo.creatorWorkId, demosByMovement);
  }
  for (const demosByMovement of actionDemosByCreatorWorkId.values()) {
    for (const demos of demosByMovement.values()) {
      demos.sort((left, right) => compareCodePoints(left.id, right.id));
    }
  }

  const creatorSupplementsByTopic = new Map<string, NonNullable<KnowledgeSnapshot['creatorSupplements']>>();
  for (const supplement of snapshot.creatorSupplements ?? []) {
    for (const topic of supplement.topicIds) {
      const supplements = creatorSupplementsByTopic.get(topic) ?? [];
      supplements.push(supplement);
      creatorSupplementsByTopic.set(topic, supplements);
    }
  }
  for (const supplements of creatorSupplementsByTopic.values()) supplements.sort((left, right) => compareCodePoints(left.id, right.id));

  return {
    contentById: new Map(snapshot.contentItems.map((item) => [item.id, item])),
    sourceById: new Map(snapshot.sources.map((source) => [source.id, source])),
    relationsByClaimId,
    actionDemosByCreatorWorkId,
    creatorSupplementsByTopic,
  };
}

export function buildSearchResult(
  indexes: SearchIndexes,
  claim: KnowledgeSnapshot['claims'][number],
  score: number,
  movement: KnowledgeSearchRequest['movement'],
) {
  const relations = indexes.relationsByClaimId.get(claim.id) ?? [];
  const sourceIds = new Set<string>();
  const sources = relations.flatMap((relation) => {
    const content = indexes.contentById.get(relation.contentItemId);
    if (content?.origin.kind !== 'source') return [];
    if (sourceIds.has(content.origin.sourceId)) return [];
    const source = indexes.sourceById.get(content.origin.sourceId);
    if (!source) return [];
    sourceIds.add(source.id);
    return [source];
  });
  sources.sort(
    (left, right) =>
      compareCodePoints(left.tier, right.tier) ||
      compareCodePoints(left.id, right.id),
  );

  const creatorWorkIds = new Set<string>();
  const creatorViewpoints = relations.flatMap((relation) => {
    const content = indexes.contentById.get(relation.contentItemId);
    if (content?.origin.kind !== 'creator' || creatorWorkIds.has(content.id)) {
      return [];
    }
    creatorWorkIds.add(content.id);
    return [content];
  });
  const movementIds = movement ? [movement] : claim.relatedMovementIds;
  const actionDemoIds = new Set<string>();
  const actionDemos = [...creatorWorkIds]
    .flatMap((creatorWorkId) => {
      const demosByMovement =
        indexes.actionDemosByCreatorWorkId.get(creatorWorkId);
      if (!demosByMovement) return [];
      return movementIds.flatMap((movementId) => {
        const demos = demosByMovement.get(movementId) ?? [];
        return demos.filter((demo) => {
          if (actionDemoIds.has(demo.id)) return false;
          actionDemoIds.add(demo.id);
          return true;
        });
      });
    })
    .sort((left, right) => compareCodePoints(left.id, right.id));
  const creatorSupplements = indexes.creatorSupplementsByTopic.get(claim.topic) ?? [];
  for (const supplement of creatorSupplements) {
    if (creatorWorkIds.has(supplement.creatorWorkId)) continue;
    const content = indexes.contentById.get(supplement.creatorWorkId);
    if (content?.origin.kind !== 'creator') continue;
    creatorWorkIds.add(content.id);
    creatorViewpoints.push(content);
  }
  creatorViewpoints.sort((left, right) => compareCodePoints(left.id, right.id));

  return {
    claim,
    score,
    sources,
    relations,
    creatorViewpoints,
    actionDemos,
    creatorSupplements,
  };
}

function baseInterpretation(
  request: KnowledgeSearchRequest,
  normalizedTerms: string[],
) {
  return {
    normalizedTerms,
    topics: request.topic ? [request.topic] : [],
    movements: request.movement ? [request.movement] : [],
  };
}

function hitsMedicalBoundary(normalizedQuery: string) {
  if (
    MEDICAL_BOUNDARY_TERMS.some((term) =>
      normalizedQuery.includes(normalizeKnowledgeText(term)),
    )
  ) {
    return true;
  }
  return /(?:膝(?:盖)?|肩|腰|背|腿|肘|手腕|腕|脚腕|踝|颈|脖子|胸(?:口)?|腹|肚子|头|手|脚|关节)[^ ]{0,3}疼(?:了|得|怎么|如何|怎么办|$)/.test(
    normalizedQuery,
  );
}

export function searchKnowledge(
  snapshotInput: KnowledgeSnapshot,
  requestInput: KnowledgeSearchInput,
): KnowledgeSearchResponse {
  const snapshot = knowledgeSnapshotSchema.parse(snapshotInput);
  const request = knowledgeSearchRequestSchema.parse(requestInput);
  const normalizedQuery = normalizeKnowledgeText(request.query);
  const normalizedTerms = queryTerms(normalizedQuery);
  const interpretation = baseInterpretation(request, normalizedTerms);

  if (hitsMedicalBoundary(normalizedQuery)) {
    return knowledgeSearchResponseSchema.parse({
      outcome: 'medical-safety-boundary',
      snapshotVersion: snapshot.manifest.version,
      query: request.query,
      interpretation,
      message: MEDICAL_BOUNDARY_MESSAGE,
    });
  }

  const scored = snapshot.claims
    .flatMap((claim) => {
      const score = scoreClaim(
        claim,
        request,
        normalizedQuery,
        normalizedTerms,
      );
      return score === null ? [] : [{ claim, score }];
    })
    .sort(
      (left, right) =>
        right.score - left.score ||
        compareCodePoints(left.claim.id, right.claim.id),
    )
    .slice(0, request.limit);

  if (scored.length === 0) {
    return knowledgeSearchResponseSchema.parse({
      outcome: 'insufficient-evidence',
      snapshotVersion: snapshot.manifest.version,
      query: request.query,
      interpretation,
      message: INSUFFICIENT_EVIDENCE_MESSAGE,
    });
  }

  const indexes = buildSearchIndexes(snapshot);
  const results = scored.map(({ claim, score }) =>
    buildSearchResult(indexes, claim, score, request.movement),
  );
  return knowledgeSearchResponseSchema.parse({
    outcome: 'matched',
    snapshotVersion: snapshot.manifest.version,
    query: request.query,
    interpretation: {
      normalizedTerms,
      topics: request.topic
        ? [request.topic]
        : uniqueSorted(results.map(({ claim }) => claim.topic)),
      movements: request.movement
        ? [request.movement]
        : uniqueSorted(
            results.flatMap(({ claim }) => claim.relatedMovementIds),
          ),
    },
    results,
  });
}
