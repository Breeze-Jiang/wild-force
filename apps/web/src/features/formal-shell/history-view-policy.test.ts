import { describe, expect, it } from 'vitest';
import { canApplyDemoHistoryResult } from './history-view-policy';

describe('account history view policy', () => {
  it('accepts only a current account demo operation', () => {
    expect(
      canApplyDemoHistoryResult({
        operationGeneration: 4,
        currentGeneration: 4,
        identity: 'account',
        historyStatus: 'demo',
      }),
    ).toBe(true);
  });

  it.each([
    { operationGeneration: 3, currentGeneration: 4, identity: 'account' as const, historyStatus: 'demo' as const },
    { operationGeneration: 4, currentGeneration: 4, identity: 'guest' as const, historyStatus: 'demo' as const },
    { operationGeneration: 4, currentGeneration: 4, identity: 'account' as const, historyStatus: 'remote-readonly' as const },
    { operationGeneration: 4, currentGeneration: 4, identity: 'account' as const, historyStatus: 'error' as const },
  ])('rejects a stale or non-demo operation %#', (input) => {
    expect(canApplyDemoHistoryResult(input)).toBe(false);
  });
});
