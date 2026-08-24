import { describe, expect, it } from 'vitest';
import {
  evaluateLocalInferenceCapability,
  parseLocalInferenceEvent,
} from '../../apps/web/src/features/local-inference/index';

describe('local inference contracts', () => {
  it('keeps the feature disabled by default and explains every fallback', () => {
    expect(
      evaluateLocalInferenceCapability({
        enabled: false,
        workerAvailable: true,
        webgpuAvailable: true,
      }),
    ).toEqual({ eligible: false, reason: 'LOCAL_INFERENCE_DISABLED' });

    expect(
      evaluateLocalInferenceCapability({
        enabled: true,
        workerAvailable: false,
        webgpuAvailable: true,
      }),
    ).toEqual({ eligible: false, reason: 'WORKER_UNAVAILABLE' });
  });

  it('accepts strict progress, ready and disposal events', () => {
    expect(
      parseLocalInferenceEvent({
        type: 'progress',
        lifecycleId: 'local-1',
        stage: 'loading',
        completed: 1,
        total: 2,
      }),
    ).toMatchObject({ type: 'progress', completed: 1 });

    expect(
      parseLocalInferenceEvent({
        type: 'ready',
        lifecycleId: 'local-1',
        modelId: 'fixture-model',
        modelVersion: 'test-1',
        device: 'webgpu',
      }),
    ).toMatchObject({ type: 'ready', device: 'webgpu' });

    expect(
      parseLocalInferenceEvent({ type: 'disposed', lifecycleId: 'local-1' }),
    ).toEqual({ type: 'disposed', lifecycleId: 'local-1' });
  });

  it('rejects unknown events, fields and invalid progress', () => {
    expect(() => parseLocalInferenceEvent({ type: 'unknown' })).toThrow(
      'PROTOCOL_INVALID',
    );
    expect(() =>
      parseLocalInferenceEvent({
        type: 'progress',
        lifecycleId: 'local-1',
        stage: 'loading',
        completed: 2,
        total: 1,
      }),
    ).toThrow('PROTOCOL_INVALID');
    expect(() =>
      parseLocalInferenceEvent({
        type: 'ready',
        lifecycleId: 'local-1',
        modelId: 'fixture-model',
        modelVersion: 'test-1',
        device: 'webgpu',
        extra: true,
      }),
    ).toThrow('PROTOCOL_INVALID');
  });
});
