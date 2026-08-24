import {
  knowledgeSearchResponseSchema,
  type KnowledgeSearchResponse,
} from '@wild-force/contracts/knowledge';
import type { KnowledgeContext, KnowledgeContextProvider, ReferenceMedia } from './types';

export type KnowledgeSearch = (
  question: string,
  signal: AbortSignal,
) => Promise<KnowledgeSearchResponse>;

export function createKnowledgeContextProvider(
  search: KnowledgeSearch,
  options: { creatorNames?: ReadonlyMap<string, string>; snapshotVersion?: string } = {},
): KnowledgeContextProvider {
  return {
    ...(options.snapshotVersion ? { snapshotVersion: options.snapshotVersion } : {}),
    async search(question, signal) {
      const response = knowledgeSearchResponseSchema.parse(
        await search(question, signal),
      );
      if (response.outcome === 'insufficient-evidence') {
        return {
          outcome: 'insufficient-evidence',
          snapshotVersion: response.snapshotVersion,
          message: response.message,
        };
      }
      if (response.outcome === 'medical-safety-boundary') {
        return {
          outcome: 'medical-safety-boundary',
          snapshotVersion: response.snapshotVersion,
          message: response.message,
        };
      }

      const contexts: KnowledgeContext[] = [];
      const media: ReferenceMedia[] = [];
      const seen = new Set<string>();
      const seenMedia = new Set<string>();
      for (const result of response.results) {
        for (const source of result.sources) {
          if (seen.has(source.id)) continue;
          seen.add(source.id);
          contexts.push({
            sourceId: source.id,
            institution: source.authorsOrInstitution.join(' / '),
            title: source.title,
            url: source.originalUrl,
            supportedClaim: result.claim.statementZh,
            excerpt: result.claim.statementZh,
          });
        }

        const creatorWorks = new Map(
          result.creatorViewpoints.map((item) => [item.id, item]),
        );
        for (const supplement of result.creatorSupplements ?? []) {
          if (supplement.publicationState !== 'published' || seenMedia.has(supplement.id)) continue;
          const creatorWork = creatorWorks.get(supplement.creatorWorkId);
          const creatorName = options.creatorNames?.get(supplement.creatorId);
          if (!creatorWork || !creatorName || creatorWork.reviewState !== 'published' || creatorWork.availability !== 'available' || creatorWork.commercialContent || creatorWork.risk !== 'ordinary') continue;
          seenMedia.add(supplement.id);
          media.push({
            mediaId: supplement.id, creatorName, title: supplement.visibleTitle,
            summaryZh: supplement.summaryZh, purpose: supplement.purpose,
            originalUrl: supplement.originalUrl, playbackMode: 'external-original', conflictState: 'not-applicable',
          });
        }
        for (const demo of result.actionDemos) {
          if (
            demo.publicationState !== 'published' ||
            demo.playbackMode !== 'external-original' ||
            demo.availability !== 'available'
          ) continue;
          if (seenMedia.has(demo.id)) continue;
          const creatorWork = creatorWorks.get(demo.creatorWorkId);
          const creatorName = options.creatorNames?.get(demo.creatorId);
          if (!creatorWork || !creatorName) continue;
          if (
            creatorWork.reviewState !== 'published' ||
            creatorWork.availability !== 'available' ||
            creatorWork.commercialContent ||
            creatorWork.risk !== 'ordinary'
          ) continue;
          seenMedia.add(demo.id);
          const mediaRelations = result.relations.filter(
            (relation) => relation.contentItemId === demo.creatorWorkId,
          );
          const conflict = mediaRelations.some(
            (relation) =>
              relation.relation === 'conflicts',
          );
          const aligned = mediaRelations.some(
            (relation) => relation.relation === 'supports' || relation.relation === 'demonstrates',
          );
          media.push({
            mediaId: demo.id,
            creatorName,
            title: demo.visibleTitle,
            summaryZh: creatorWork.summaryZh,
            purpose: demo.purpose,
            originalUrl: demo.originalUrl,
            playbackMode: 'external-original',
            conflictState: conflict ? 'different' : aligned ? 'aligned' : 'not-applicable',
          });
        }
      }
      return {
        outcome: 'matched',
        snapshotVersion: response.snapshotVersion,
        contexts,
        media,
      };
    },
  };
}
