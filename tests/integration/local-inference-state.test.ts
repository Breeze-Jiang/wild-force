import { describe, expect, it } from 'vitest';
import {
  createInitialLocalInferenceState,
  localInferenceReducer,
} from '../../apps/web/src/features/local-inference/index';

describe('local inference lifecycle state', () => {
  it('accepts the lifecycle and ignores stale events after stop', () => {
    let state = createInitialLocalInferenceState();
    state = localInferenceReducer(state, { type: 'begin', generation: 1, lifecycleId: 'local-1' });
    state = localInferenceReducer(state, {
      type: 'event',
      generation: 1,
      event: {
        type: 'progress',
        lifecycleId: 'local-1',
        stage: 'loading',
        completed: 1,
        total: 2,
      },
    });
    expect(state.status).toBe('loading');

    state = localInferenceReducer(state, {
      type: 'event',
      generation: 1,
      event: {
        type: 'ready',
        lifecycleId: 'local-1',
        modelId: 'fixture-model',
        modelVersion: 'test-1',
        device: 'webgpu',
      },
    });
    state = localInferenceReducer(state, {
      type: 'start',
      generation: 1,
      requestId: 'request-1',
    });
    expect(state.status).toBe('running');

    state = localInferenceReducer(state, { type: 'stop', generation: 1 });
    const stopped = state;
    state = localInferenceReducer(state, {
      type: 'event',
      generation: 1,
      event: {
        type: 'ready',
        lifecycleId: 'local-1',
        modelId: 'late-model',
        modelVersion: 'late',
        device: 'cpu',
      },
    });
    expect(state).toEqual(stopped);
  });

  it('fences older generations and returns to ready after completion', () => {
    let state = createInitialLocalInferenceState();
    state = localInferenceReducer(state, { type: 'begin', generation: 1, lifecycleId: 'local-1' });
    state = localInferenceReducer(state, {
      type: 'event',
      generation: 1,
      event: {
        type: 'ready',
        lifecycleId: 'local-1',
        modelId: 'fixture-model',
        modelVersion: 'test-1',
        device: 'cpu',
      },
    });
    state = localInferenceReducer(state, {
      type: 'start',
      generation: 1,
      requestId: 'request-1',
    });
    state = localInferenceReducer(state, { type: 'complete', generation: 1 });
    expect(state.status).toBe('ready');

    state = localInferenceReducer(state, { type: 'begin', generation: 2, lifecycleId: 'local-2' });
    state = localInferenceReducer(state, {
      type: 'event',
      generation: 1,
      event: { type: 'disposed', lifecycleId: 'local-1' },
    });
    expect(state.status).toBe('checking');
    expect(state.generation).toBe(2);
  });

  it('fails closed on protocol errors and releases on dispose', () => {
    let state = createInitialLocalInferenceState();
    state = localInferenceReducer(state, { type: 'begin', generation: 1, lifecycleId: 'local-1' });
    state = localInferenceReducer(state, {
      type: 'protocol-error',
      generation: 1,
    });
    expect(state).toMatchObject({ status: 'failed', errorCode: 'PROTOCOL_INVALID' });

    state = localInferenceReducer(state, { type: 'dispose', generation: 1 });
    expect(state).toMatchObject({ status: 'disposed', lifecycleId: null });
  });

  it('ignores a valid event from another lifecycle', () => {
    let state = createInitialLocalInferenceState();
    state = localInferenceReducer(state, { type: 'begin', generation: 1, lifecycleId: 'local-1' });
    state = localInferenceReducer(state, {
      type: 'event',
      generation: 1,
      event: { type: 'disposed', lifecycleId: 'local-2' },
    });
    expect(state).toMatchObject({ status: 'checking', lifecycleId: 'local-1' });
  });
});
