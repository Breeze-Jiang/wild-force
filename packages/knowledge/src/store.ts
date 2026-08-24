import type {
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
  KnowledgeSnapshot,
} from '@wild-force/contracts/knowledge';
import { loadActiveSnapshot } from './load.ts';
import { searchKnowledgeHybrid } from './hybrid-search.ts';

export type KnowledgeStoreMode =
  | 'local-json'
  | 'postgres-local'
  | 'postgres-pending';

export type KnowledgeStore = {
  readonly mode: KnowledgeStoreMode;
  search(input: KnowledgeSearchRequest): Promise<KnowledgeSearchResponse>;
};

/**
 * Reads the immutable local snapshot on every request so an atomic pointer
 * update becomes visible without a process restart. A PostgreSQL adapter will
 * implement this same contract after the external database gates are approved.
 */
export function createLocalJsonKnowledgeStore(
  publishedRoot: string,
): KnowledgeStore {
  return {
    mode: 'local-json',
    async search(input) {
      const snapshot: KnowledgeSnapshot = await loadActiveSnapshot(publishedRoot);
      const { response } = await searchKnowledgeHybrid(snapshot, input);
      return response;
    },
  };
}
