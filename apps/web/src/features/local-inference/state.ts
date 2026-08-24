import type {
  LocalInferenceErrorCode,
  LocalInferenceEvent,
} from './contracts';

export type LocalInferenceStatus =
  | 'idle'
  | 'checking'
  | 'loading'
  | 'warming'
  | 'ready'
  | 'running'
  | 'stopping'
  | 'stopped'
  | 'failed'
  | 'disposed';

export type LocalInferenceState = {
  status: LocalInferenceStatus;
  generation: number;
  lifecycleId: string | null;
  requestId: string | null;
  model: {
    id: string;
    version: string;
    device: 'webgpu' | 'cpu';
  } | null;
  progress: {
    stage: 'loading' | 'warming';
    completed: number;
    total?: number;
  } | null;
  errorCode: LocalInferenceErrorCode | null;
};

export type LocalInferenceAction =
  | { type: 'begin'; generation: number; lifecycleId: string }
  | { type: 'event'; generation: number; event: LocalInferenceEvent }
  | { type: 'start'; generation: number; requestId: string }
  | { type: 'complete'; generation: number }
  | { type: 'stop'; generation: number }
  | { type: 'fail'; generation: number; code: LocalInferenceErrorCode }
  | { type: 'protocol-error'; generation: number }
  | { type: 'dispose'; generation: number }
  | { type: 'reset' };

export function createInitialLocalInferenceState(): LocalInferenceState {
  return {
    status: 'idle',
    generation: 0,
    lifecycleId: null,
    requestId: null,
    model: null,
    progress: null,
    errorCode: null,
  };
}

const terminalStatuses = new Set<LocalInferenceStatus>([
  'stopped',
  'failed',
  'disposed',
]);

function currentGeneration(state: LocalInferenceState, generation: number) {
  return state.generation === generation;
}

function canAcceptEvent(state: LocalInferenceState, event: LocalInferenceEvent) {
  return !terminalStatuses.has(state.status) && event.lifecycleId === state.lifecycleId;
}

export function localInferenceReducer(
  state: LocalInferenceState,
  action: LocalInferenceAction,
): LocalInferenceState {
  if (action.type === 'reset') return createInitialLocalInferenceState();
  if (action.type === 'begin') {
    if (action.generation <= state.generation) return state;
    return {
      ...createInitialLocalInferenceState(),
      status: 'checking',
      generation: action.generation,
      lifecycleId: action.lifecycleId,
    };
  }
  if (!currentGeneration(state, action.generation)) return state;
  if (action.type === 'dispose') {
    return {
      ...state,
      status: 'disposed',
      lifecycleId: null,
      requestId: null,
      model: null,
      progress: null,
    };
  }
  if (action.type === 'protocol-error') {
    if (terminalStatuses.has(state.status)) return state;
    return { ...state, status: 'failed', errorCode: 'PROTOCOL_INVALID', requestId: null };
  }
  if (action.type === 'fail') {
    if (terminalStatuses.has(state.status)) return state;
    return { ...state, status: 'failed', errorCode: action.code, requestId: null };
  }
  if (action.type === 'stop') {
    if (terminalStatuses.has(state.status)) return state;
    return { ...state, status: 'stopped', errorCode: 'TASK_STOPPED', requestId: null };
  }
  if (action.type === 'start') {
    if (state.status !== 'ready') return state;
    return { ...state, status: 'running', requestId: action.requestId, errorCode: null };
  }
  if (action.type === 'complete') {
    if (state.status !== 'running') return state;
    return { ...state, status: 'ready', requestId: null };
  }
  if (!canAcceptEvent(state, action.event)) return state;

  const event = action.event;
  if (event.type === 'capability') {
    return event.eligible
      ? { ...state, status: 'checking', errorCode: null }
      : { ...state, status: 'failed', errorCode: event.reason === 'READY' ? 'PROTOCOL_INVALID' : event.reason };
  }
  if (event.type === 'progress') {
    return {
      ...state,
      status: event.stage,
      progress: {
        stage: event.stage,
        completed: event.completed,
        ...(event.total === undefined ? {} : { total: event.total }),
      },
    };
  }
  if (event.type === 'ready') {
    return {
      ...state,
      status: 'ready',
      model: { id: event.modelId, version: event.modelVersion, device: event.device },
      progress: null,
      errorCode: null,
    };
  }
  if (event.type === 'stopped') {
    return { ...state, status: 'stopped', requestId: null, errorCode: 'TASK_STOPPED' };
  }
  if (event.type === 'error') {
    return { ...state, status: 'failed', requestId: null, errorCode: event.code };
  }
  return {
    ...state,
    status: 'disposed',
    lifecycleId: null,
    requestId: null,
    model: null,
    progress: null,
  };
}
