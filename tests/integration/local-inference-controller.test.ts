import { describe, expect, it } from 'vitest';
import {
  createLocalInferenceController,
  type WorkerLike,
} from '../../apps/web/src/features/local-inference/index';

class FakeWorker implements WorkerLike {
  terminated = false;
  posted: unknown[] = [];
  listeners = new Set<(event: { data: unknown }) => void>();

  postMessage(message: unknown) {
    this.posted.push(message);
  }

  addEventListener(_type: 'message', listener: (event: { data: unknown }) => void) {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'message', listener: (event: { data: unknown }) => void) {
    this.listeners.delete(listener);
  }

  terminate() {
    this.terminated = true;
  }

  emit(data: unknown) {
    for (const listener of this.listeners) listener({ data });
  }
}

describe('local inference controller', () => {
  it('does not construct a worker when the capability is disabled', () => {
    let created = 0;
    const controller = createLocalInferenceController({
      enabled: false,
      workerAvailable: true,
      webgpuAvailable: true,
      workerFactory: () => {
        created += 1;
        return new FakeWorker();
      },
    });

    controller.initialize();
    expect(created).toBe(0);
    expect(controller.getState()).toMatchObject({
      status: 'failed',
      errorCode: 'LOCAL_INFERENCE_DISABLED',
    });
  });

  it('streams lifecycle events, rejects invalid protocol and terminates on stop', () => {
    const workers: FakeWorker[] = [];
    const controller = createLocalInferenceController({
      enabled: true,
      workerAvailable: true,
      webgpuAvailable: true,
      workerFactory: () => {
        const worker = new FakeWorker();
        workers.push(worker);
        return worker;
      },
    });

    controller.initialize();
    const worker = workers[0];
    expect(worker.posted).toEqual([{ type: 'initialize', lifecycleId: 'local-1' }]);

    worker.emit({
      type: 'progress',
      lifecycleId: 'local-1',
      stage: 'warming',
      completed: 1,
      total: 1,
    });
    worker.emit({
      type: 'ready',
      lifecycleId: 'local-1',
      modelId: 'fixture-model',
      modelVersion: 'test-1',
      device: 'webgpu',
    });
    expect(controller.getState()).toMatchObject({ status: 'ready' });

    worker.emit({ type: 'invalid', lifecycleId: 'local-1' });
    expect(controller.getState()).toMatchObject({
      status: 'failed',
      errorCode: 'PROTOCOL_INVALID',
    });

    controller.stop();
    expect(worker.terminated).toBe(true);
  });

  it('cleans up listeners and ignores late events after dispose', () => {
    const worker = new FakeWorker();
    const controller = createLocalInferenceController({
      enabled: true,
      workerAvailable: true,
      webgpuAvailable: true,
      workerFactory: () => worker,
    });

    controller.initialize();
    controller.dispose();
    const disposed = controller.getState();
    worker.emit({
      type: 'ready',
      lifecycleId: 'local-1',
      modelId: 'late-model',
      modelVersion: 'late',
      device: 'cpu',
    });

    expect(worker.terminated).toBe(true);
    expect(worker.listeners.size).toBe(0);
    expect(controller.getState()).toEqual(disposed);
  });
});
