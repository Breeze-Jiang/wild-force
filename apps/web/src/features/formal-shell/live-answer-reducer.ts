import type {
  LiveChatEvent,
  LiveChatCitation,
  LiveChatReferenceMedia,
  LiveAnswerMetadata,
} from '@wild-force/contracts/live-chat';

export type LiveAnswerState =
  | { status: 'idle' }
  | {
      status: 'generating' | 'stopped' | 'failed' | 'complete';
      generation: number;
      answerId: string | null;
      question: string;
      text: string;
      citations: LiveChatCitation[];
      media: LiveChatReferenceMedia[];
      metadata?: LiveAnswerMetadata;
      sourceKinds: Set<'reviewed-knowledge' | 'model-supplement' | 'safety-boundary'>;
      outcome?: 'answered' | 'model-supplement' | 'medical-safety-boundary' | 'insufficient-evidence';
      message?: string;
    };

export type LiveAnswerAction =
  | { type: 'begin'; generation: number; question: string }
  | { type: 'event'; generation: number; event: LiveChatEvent }
  | { type: 'stop'; generation: number }
  | { type: 'fail'; generation: number; message: string }
  | { type: 'reset' };

export const INITIAL_LIVE_ANSWER_STATE: LiveAnswerState = { status: 'idle' };

export function liveAnswerReducer(
  state: LiveAnswerState,
  action: LiveAnswerAction,
): LiveAnswerState {
  if (action.type === 'reset') return INITIAL_LIVE_ANSWER_STATE;
  if (action.type === 'begin') {
    if ('generation' in state && action.generation <= state.generation) return state;
    return {
      status: 'generating', generation: action.generation, answerId: null, question: action.question,
      text: '', citations: [], media: [], sourceKinds: new Set(),
    };
  }
  if (!('generation' in state) || action.generation !== state.generation) return state;
  if (action.type === 'stop') return { ...state, status: 'stopped' };
  if (action.type === 'fail') return { ...state, status: 'failed', message: action.message };
  if (state.status !== 'generating') return state;
  const event = action.event;
  const answerId = state.answerId ?? event.answerId;
  if (event.type === 'status') return { ...state, answerId };
  if (event.type === 'delta') {
    const sourceKinds = new Set(state.sourceKinds);
    sourceKinds.add(event.sourceKind);
    return { ...state, answerId, text: state.text + event.text, sourceKinds };
  }
  if (event.type === 'citation') {
    if (state.citations.some((citation) => citation.sourceId === event.source.sourceId)) return state;
    return { ...state, answerId, citations: [...state.citations, event.source] };
  }
  if (event.type === 'reference-media') {
    if (state.media.some((item) => item.mediaId === event.media.mediaId)) return state;
    return { ...state, answerId, media: [...state.media, event.media] };
  }
  if (event.type === 'error') return { ...state, answerId, status: 'failed', message: event.message };
  if (event.type === 'done') {
    return {
      ...state,
      answerId,
      status: 'complete',
      outcome: event.outcome,
      ...(event.metadata ? { metadata: event.metadata } : {}),
    };
  }
  return state;
}
