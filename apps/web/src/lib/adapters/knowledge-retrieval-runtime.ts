import type {
  KnowledgeSearchRequest,
  KnowledgeSearchResponse,
  KnowledgeSnapshot,
} from '@wild-force/contracts/knowledge';
import {
  searchKnowledgeHybrid,
  type VectorRetriever,
} from '@wild-force/knowledge/hybrid-search';

export type KnowledgeRetrievalConfig = {
  requestedMode: 'keyword' | 'hybrid' | 'invalid';
  activeMode: 'keyword' | 'hybrid';
  reason:
    | 'default-keyword'
    | 'explicit-keyword'
    | 'provider-unavailable'
    | 'provider-ready'
    | 'invalid-mode';
};

export type KnowledgeRetrievalDiagnostics = {
  requestedMode: KnowledgeRetrievalConfig['requestedMode'];
  activeMode: 'keyword' | 'hybrid';
  reason:
    | KnowledgeRetrievalConfig['reason']
    | 'provider-failed'
    | 'medical-safety-short-circuit';
  method: 'keyword' | 'hybrid';
  vectorAvailable: boolean;
  candidateCount: number;
};

type KnowledgeRetrievalRuntimeOptions = {
  env: Record<string, string | undefined>;
  vectorRetriever?: VectorRetriever;
  onDiagnostics?: (diagnostics: KnowledgeRetrievalDiagnostics) => void;
};

export type KnowledgeRetrievalRuntime = {
  config: KnowledgeRetrievalConfig;
  search(
    snapshot: KnowledgeSnapshot,
    request: KnowledgeSearchRequest,
    signal?: AbortSignal,
  ): Promise<KnowledgeSearchResponse>;
};

export function getKnowledgeRetrievalConfig(
  env: Record<string, string | undefined>,
  vectorRetriever?: VectorRetriever,
): KnowledgeRetrievalConfig {
  const rawMode = env.KNOWLEDGE_RETRIEVAL_MODE?.trim().toLowerCase();
  if (!rawMode) {
    return {
      requestedMode: 'keyword',
      activeMode: 'keyword',
      reason: 'default-keyword',
    };
  }
  if (rawMode === 'keyword') {
    return {
      requestedMode: 'keyword',
      activeMode: 'keyword',
      reason: 'explicit-keyword',
    };
  }
  if (rawMode === 'hybrid') {
    return vectorRetriever
      ? {
          requestedMode: 'hybrid',
          activeMode: 'hybrid',
          reason: 'provider-ready',
        }
      : {
          requestedMode: 'hybrid',
          activeMode: 'keyword',
          reason: 'provider-unavailable',
        };
  }
  return {
    requestedMode: 'invalid',
    activeMode: 'keyword',
    reason: 'invalid-mode',
  };
}

function abortError() {
  const error = new Error('Knowledge retrieval was aborted');
  error.name = 'AbortError';
  return error;
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError';
}

export function createKnowledgeRetrievalRuntime(
  options: KnowledgeRetrievalRuntimeOptions,
): KnowledgeRetrievalRuntime {
  const config = getKnowledgeRetrievalConfig(options.env, options.vectorRetriever);
  const emit = (diagnostics: KnowledgeRetrievalDiagnostics) => {
    try {
      options.onDiagnostics?.(diagnostics);
    } catch {
      // Observability must not change answer behavior.
    }
  };

  return {
    config,
    async search(snapshot, request, signal) {
      if (signal?.aborted) throw abortError();
      const vectorRetriever = config.activeMode === 'hybrid'
        ? options.vectorRetriever
        : undefined;
      try {
        const result = await searchKnowledgeHybrid(snapshot, request, {
          ...(vectorRetriever ? { vectorRetriever } : {}),
          ...(signal ? { signal } : {}),
        });
        const medical = result.response.outcome === 'medical-safety-boundary';
        emit({
          requestedMode: config.requestedMode,
          activeMode: result.diagnostics.method,
          reason: medical ? 'medical-safety-short-circuit' : config.reason,
          method: result.diagnostics.method,
          vectorAvailable: result.diagnostics.vectorAvailable,
          candidateCount: result.diagnostics.candidates.length,
        });
        return result.response;
      } catch (error) {
        if (signal?.aborted || isAbortError(error)) throw abortError();
        const fallback = await searchKnowledgeHybrid(snapshot, request, {
          ...(signal ? { signal } : {}),
        });
        emit({
          requestedMode: config.requestedMode,
          activeMode: 'keyword',
          reason: 'provider-failed',
          method: fallback.diagnostics.method,
          vectorAvailable: false,
          candidateCount: fallback.diagnostics.candidates.length,
        });
        return fallback.response;
      }
    },
  };
}
