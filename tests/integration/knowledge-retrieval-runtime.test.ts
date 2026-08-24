import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { KnowledgeSnapshot } from '@wild-force/contracts/knowledge';
import type { VectorRetriever } from '@wild-force/knowledge/hybrid-search';
import { loadActiveSnapshot } from '@wild-force/knowledge/load';
import { findRepositoryRoot, resolveKnowledgePaths } from '@wild-force/knowledge/paths';
import {
  createKnowledgeRetrievalRuntime,
  getKnowledgeRetrievalConfig,
} from '../../apps/web/src/lib/adapters/knowledge-retrieval-runtime';
import { createConfiguredLiveChatPostHandler } from '../../apps/web/src/app/api/chat/route';

let snapshot: KnowledgeSnapshot;

beforeAll(async () => {
  const repositoryRoot = findRepositoryRoot(process.cwd());
  snapshot = await loadActiveSnapshot(resolveKnowledgePaths(repositoryRoot).publishedRoot);
});

async function consume(response: Response) {
  return (await response.text())
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { type?: string; outcome?: string });
}

describe('knowledge retrieval runtime', () => {
  it('keeps keyword as the honest default and enables hybrid only with a provider', () => {
    expect(getKnowledgeRetrievalConfig({})).toEqual({
      requestedMode: 'keyword',
      activeMode: 'keyword',
      reason: 'default-keyword',
    });
    expect(getKnowledgeRetrievalConfig({ KNOWLEDGE_RETRIEVAL_MODE: 'keyword' })).toEqual({
      requestedMode: 'keyword',
      activeMode: 'keyword',
      reason: 'explicit-keyword',
    });
    expect(getKnowledgeRetrievalConfig({ KNOWLEDGE_RETRIEVAL_MODE: 'hybrid' })).toEqual({
      requestedMode: 'hybrid',
      activeMode: 'keyword',
      reason: 'provider-unavailable',
    });
    expect(getKnowledgeRetrievalConfig(
      { KNOWLEDGE_RETRIEVAL_MODE: 'hybrid' },
      { retrieve: async () => [] },
    )).toEqual({
      requestedMode: 'hybrid',
      activeMode: 'hybrid',
      reason: 'provider-ready',
    });
    expect(getKnowledgeRetrievalConfig({ KNOWLEDGE_RETRIEVAL_MODE: 'unknown' })).toEqual({
      requestedMode: 'invalid',
      activeMode: 'keyword',
      reason: 'invalid-mode',
    });
  });

  it('uses the configured provider and emits content-free diagnostics', async () => {
    const claim = snapshot.claims.find(({ topic }) => topic === 'training-frequency');
    expect(claim).toBeDefined();
    const diagnostics: unknown[] = [];
    const vectorRetriever: VectorRetriever = {
      retrieve: vi.fn(async () => [{ claimId: claim!.id, similarity: 0.92 }]),
    };
    const runtime = createKnowledgeRetrievalRuntime({
      env: { KNOWLEDGE_RETRIEVAL_MODE: 'hybrid' },
      vectorRetriever,
      onDiagnostics(value) {
        diagnostics.push(value);
      },
    });

    const response = await runtime.search(snapshot, {
      query: '刚开始举铁一周安排几天比较好',
      limit: 3,
    });

    expect(vectorRetriever.retrieve).toHaveBeenCalledOnce();
    expect(response.outcome).toBe('matched');
    expect(diagnostics).toEqual([
      expect.objectContaining({
        requestedMode: 'hybrid',
        activeMode: 'hybrid',
        reason: 'provider-ready',
        method: 'hybrid',
        vectorAvailable: true,
      }),
    ]);
    expect(JSON.stringify(diagnostics)).not.toContain('刚开始举铁');
  });

  it('falls back to keyword retrieval on provider failure without hiding cancellation', async () => {
    const keyword = snapshot.claims
      .flatMap((claim) => claim.searchKeywords)
      .find((value) => value.trim().length > 0);
    expect(keyword).toBeDefined();
    const diagnostics: unknown[] = [];
    const runtime = createKnowledgeRetrievalRuntime({
      env: { KNOWLEDGE_RETRIEVAL_MODE: 'hybrid' },
      vectorRetriever: {
        async retrieve() {
          throw new Error('provider secret detail');
        },
      },
      onDiagnostics(value) {
        diagnostics.push(value);
      },
    });
    const response = await runtime.search(snapshot, {
      query: keyword!,
      limit: 3,
    });
    expect(response.outcome).toBe('matched');
    expect(diagnostics).toEqual([
      expect.objectContaining({
        requestedMode: 'hybrid',
        activeMode: 'keyword',
        reason: 'provider-failed',
        method: 'keyword',
        vectorAvailable: false,
      }),
    ]);
    expect(JSON.stringify(diagnostics)).not.toContain('provider secret detail');

    const controller = new AbortController();
    controller.abort();
    await expect(runtime.search(snapshot, {
      query: keyword!,
      limit: 3,
    }, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('short-circuits medical questions before calling the provider', async () => {
    const vectorRetriever: VectorRetriever = { retrieve: vi.fn(async () => []) };
    const runtime = createKnowledgeRetrievalRuntime({
      env: { KNOWLEDGE_RETRIEVAL_MODE: 'hybrid' },
      vectorRetriever,
    });
    const response = await runtime.search(snapshot, {
      query: '膝盖疼怎么康复',
      limit: 8,
    });
    expect(response.outcome).toBe('medical-safety-boundary');
    expect(vectorRetriever.retrieve).not.toHaveBeenCalled();
  });

  it('injects the configured provider into the formal chat dependency path', async () => {
    const vectorRetriever: VectorRetriever = { retrieve: vi.fn(async () => []) };
    const handler = createConfiguredLiveChatPostHandler({
      env: { APP_ENV: 'test', KNOWLEDGE_RETRIEVAL_MODE: 'hybrid' },
      vectorRetriever,
    });
    const response = await handler(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: 'training-frequency',
        clientRequestId: 'runtime-vector-1',
      }),
    }));
    const events = await consume(response);
    expect(response.status).toBe(200);
    expect(vectorRetriever.retrieve).toHaveBeenCalledOnce();
    expect(events).toContainEqual(expect.objectContaining({ type: 'done' }));
  });
});
