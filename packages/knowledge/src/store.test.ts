import { describe, expect, it } from 'vitest';
import { createLocalJsonKnowledgeStore } from './store';

describe('knowledge store boundary', () => {
  it('keeps the current runtime on the local JSON adapter', () => {
    const store = createLocalJsonKnowledgeStore('tests/fixtures/knowledge/published');
    expect(store.mode).toBe('local-json');
  });

  it('preserves the published snapshot and search contract', async () => {
    const store = createLocalJsonKnowledgeStore('tests/fixtures/knowledge/published');
    const result = await store.search({
      query: '一周练几次力量训练',
      limit: 3,
    });
    expect(result.outcome).toBe('matched');
    if (result.outcome === 'matched') {
      expect(result.snapshotVersion).toBe('2026-08-06.1');
      expect(result.results.length).toBeGreaterThan(0);
    }
  });
});
