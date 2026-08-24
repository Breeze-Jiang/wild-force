import type { LiveAnswerState } from './live-answer-reducer';

type ActiveLiveAnswer = Exclude<LiveAnswerState, { status: 'idle' }>;
export type CompleteLiveAnswer = Omit<ActiveLiveAnswer, 'status'> & {
  status: 'complete';
  answerId: string;
  outcome: NonNullable<ActiveLiveAnswer['outcome']>;
};

export function asCompleteLiveAnswer(state: LiveAnswerState): CompleteLiveAnswer | null {
  return state.status === 'complete' && state.answerId && state.outcome
    ? state as CompleteLiveAnswer
    : null;
}

export type PageAnswerVersions = {
  versions: CompleteLiveAnswer[];
  selectedAnswerId: string | null;
};

export const EMPTY_PAGE_ANSWER_VERSIONS: PageAnswerVersions = {
  versions: [],
  selectedAnswerId: null,
};

export function appendPageAnswerVersion(
  state: PageAnswerVersions,
  version: CompleteLiveAnswer,
): PageAnswerVersions {
  if (!version.answerId || state.versions.some((item) => item.answerId === version.answerId)) return state;
  if (state.versions.length >= 10) return state;
  return { versions: [...state.versions, version], selectedAnswerId: version.answerId };
}

export function selectPageAnswerVersion(
  state: PageAnswerVersions,
  answerId: string,
): PageAnswerVersions {
  return state.versions.some((version) => version.answerId === answerId)
    ? { ...state, selectedAnswerId: answerId }
    : state;
}

export function selectedPageAnswerVersion(state: PageAnswerVersions): CompleteLiveAnswer | null {
  return state.versions.find((version) => version.answerId === state.selectedAnswerId) ?? null;
}
