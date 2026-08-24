import type { IdentityMode } from './contracts';

export type AccountHistoryViewStatus =
  | 'guest'
  | 'loading'
  | 'demo'
  | 'remote-writable'
  | 'error';

export function canApplyDemoHistoryResult(input: {
  operationGeneration: number;
  currentGeneration: number;
  identity: IdentityMode;
  historyStatus: AccountHistoryViewStatus;
}): boolean {
  return (
    input.operationGeneration === input.currentGeneration &&
    input.identity === 'account' &&
    input.historyStatus === 'demo'
  );
}
