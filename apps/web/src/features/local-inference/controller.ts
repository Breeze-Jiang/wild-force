import {
  evaluateLocalInferenceCapability,
  parseLocalInferenceEvent,
  type LocalInferenceCapability,
} from './contracts';
import {
  createInitialLocalInferenceState,
  localInferenceReducer,
  type LocalInferenceAction,
  type LocalInferenceState,
} from './state';

export type WorkerLike = {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  terminate(): void;
};

export type LocalInferenceControllerOptions = {
  enabled?: boolean;
  workerAvailable: boolean;
  webgpuAvailable: boolean;
  workerFactory?: () => WorkerLike;
};

export type LocalInferenceController = {
  getState(): LocalInferenceState;
  initialize(): LocalInferenceCapability;
  stop(): void;
  dispose(): void;
  subscribe(listener: (state: LocalInferenceState) => void): () => void;
};

export function createLocalInferenceController(
  options: LocalInferenceControllerOptions,
): LocalInferenceController {
  let state = createInitialLocalInferenceState();
  let worker: WorkerLike | null = null;
  let workerListener: ((event: { data: unknown }) => void) | null = null;
  const listeners = new Set<(nextState: LocalInferenceState) => void>();

  function publish(action: LocalInferenceAction) {
    const nextState = localInferenceReducer(state, action);
    if (nextState === state) return;
    state = nextState;
    for (const listener of listeners) listener(state);
  }

  function cleanupWorker() {
    if (!worker) return;
    if (workerListener) worker.removeEventListener('message', workerListener);
    worker.terminate();
    worker = null;
    workerListener = null;
  }

  function initialize() {
    cleanupWorker();
    const generation = state.generation + 1;
    const lifecycleId = `local-${generation}`;
    publish({ type: 'begin', generation, lifecycleId });
    const capability = evaluateLocalInferenceCapability(options);
    if (!capability.eligible) {
      publish({ type: 'fail', generation, code: capability.reason });
      return capability;
    }
    if (!options.workerFactory) {
      publish({ type: 'fail', generation, code: 'WORKER_UNAVAILABLE' });
      return { eligible: false, reason: 'WORKER_UNAVAILABLE' } as const;
    }
    worker = options.workerFactory();
    workerListener = (event) => {
      try {
        const parsed = parseLocalInferenceEvent(event.data);
        publish({ type: 'event', generation, event: parsed });
        if (parsed.type === 'disposed' || parsed.type === 'error' || parsed.type === 'stopped') {
          cleanupWorker();
        }
      } catch {
        publish({ type: 'protocol-error', generation });
        cleanupWorker();
      }
    };
    worker.addEventListener('message', workerListener);
    worker.postMessage({ type: 'initialize', lifecycleId });
    return capability;
  }

  return {
    getState: () => state,
    initialize,
    stop: () => {
      publish({ type: 'stop', generation: state.generation });
      cleanupWorker();
    },
    dispose: () => {
      publish({ type: 'dispose', generation: state.generation });
      cleanupWorker();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
