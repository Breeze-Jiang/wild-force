import { describe, expect, it } from 'vitest';
import { SessionModelRegistry, SESSION_MODEL_TTL_MS } from './session-model-registry';

describe('SessionModelRegistry', () => {
  it('keeps credentials server-side and expires a session after eight hours', () => {
    const registry = new SessionModelRegistry();
    const value = registry.put({
      sessionId: 'registry-test-session',
      label: '测试模型',
      baseUrl: 'https://example.com/v1/chat/completions',
      model: 'test-model',
      apiKey: 'server-only-key',
    }, 1_000);

    expect(registry.toPublic(value)).toEqual({
      id: 'session-model',
      label: '测试模型',
      provider: 'custom',
      model: 'test-model',
    });
    expect(JSON.stringify(registry.toPublic(value))).not.toContain('server-only-key');
    expect(registry.get(value.sessionId, 1_000 + SESSION_MODEL_TTL_MS)).toBeNull();
  });
});
