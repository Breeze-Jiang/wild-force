# Wild Force Local Inference Lifecycle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 在不下载真实模型、不增加外部依赖且不改变正式聊天路径的前提下，实现可验证的端侧推理能力检测、Worker 生命周期、停止、失败和降级地基。

**Architecture:** 在 `apps/web/src/features/local-inference/` 建立严格事件合同、纯状态机和可注入 Worker 控制器。生产代码默认关闭且不接入 React 页面；测试通过内存 Worker 替身观察进度、过期事件、停止、错误和释放。现有 `/api/chat`、authority-core、关键词回退和 `VectorRetriever` 保持不变。

**Tech Stack:** Node.js `24.15.0`、pnpm `11.20.0`、Next.js `16.2.12`、React `19.2.8`、TypeScript `6.0.3`、Zod `4.4.3`、Vitest `4.1.10`；不新增依赖。

## Global Constraints

- 不导入 Transformers.js、ONNX Runtime 或 DeepSeek 模型；
- 不创建真实 Worker 脚本、不下载模型、不访问网络；
- 不使用 Cookie、Cache Storage、IndexedDB、Local Storage 或 Session Storage；
- 不修改 `/api/chat` 请求、知识检索结果、回答标签或正式页面 UI；
- 本地推理默认关闭，失败时只返回项目自有错误码并保持当前正式路径可用；
- 所有未知事件、未知字段、非法进度、过期请求和终态后事件失败闭合；
- 代码修改由主代理完成；子代理仅做只读探索和独立核验；
- 不提交 Git、不创建云资源、不写入凭证。

---

### Task 1: 严格能力与事件合同

**Files:**
- Create: `apps/web/src/features/local-inference/contracts.ts`
- Create: `apps/web/src/features/local-inference/capability.ts`
- Create: `tests/integration/local-inference-contracts.test.ts`

**Interfaces:**
- Consumes: Zod `4.4.3` only.
- Produces: `LocalInferenceCapability`, `LocalInferenceEvent`, `LocalInferenceErrorCode`, `evaluateLocalInferenceCapability()` and `parseLocalInferenceEvent()`.

- [x] **Step 1: Write the failing contract tests**

```ts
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
  });

  it('rejects unknown events, fields and invalid progress', () => {
    expect(() => parseLocalInferenceEvent({ type: 'unknown' })).toThrow();
    expect(() =>
      parseLocalInferenceEvent({
        type: 'progress',
        lifecycleId: 'local-1',
        stage: 'loading',
        completed: 2,
        total: 1,
      }),
    ).toThrow();
  });
});
```

- [x] **Step 2: Run the focused test and observe the missing-module failure**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-contracts.test.ts`

Expected: FAIL because `apps/web/src/features/local-inference/index.ts` does not exist.

- [x] **Step 3: Implement strict schemas and deterministic capability priority**

```ts
export type LocalInferenceErrorCode =
  | 'LOCAL_INFERENCE_DISABLED'
  | 'WORKER_UNAVAILABLE'
  | 'WEBGPU_UNAVAILABLE'
  | 'MODEL_LOAD_FAILED'
  | 'WARMUP_FAILED'
  | 'TASK_FAILED'
  | 'TASK_STOPPED'
  | 'PROTOCOL_INVALID';

export type LocalInferenceCapability =
  | { eligible: true; reason: 'READY' }
  | { eligible: false; reason: LocalInferenceErrorCode };

export function evaluateLocalInferenceCapability(input: {
  enabled?: boolean;
  workerAvailable: boolean;
  webgpuAvailable: boolean;
}): LocalInferenceCapability {
  if (input.enabled !== true) {
    return { eligible: false, reason: 'LOCAL_INFERENCE_DISABLED' };
  }
  if (!input.workerAvailable) return { eligible: false, reason: 'WORKER_UNAVAILABLE' };
  if (!input.webgpuAvailable) return { eligible: false, reason: 'WEBGPU_UNAVAILABLE' };
  return { eligible: true, reason: 'READY' };
}
```

The Zod discriminated union must cover `capability`, `progress`, `ready`, `stopped`, `error` and `disposed`; each object is `.strict()`. A refinement rejects `completed > total`, non-finite values and negative progress.

- [x] **Step 4: Run focused tests and type-check**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-contracts.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: PASS; no dependency or lockfile change.

### Task 2: Generation-fenced lifecycle reducer

**Files:**
- Create: `apps/web/src/features/local-inference/state.ts`
- Modify: `apps/web/src/features/local-inference/index.ts`
- Create: `tests/integration/local-inference-state.test.ts`

**Interfaces:**
- Consumes: strict `LocalInferenceEvent` from Task 1.
- Produces: `LocalInferenceState`, `LocalInferenceAction`, `createInitialLocalInferenceState()` and `localInferenceReducer()`.

- [x] **Step 1: Write failing state-transition tests**

```ts
it('accepts the current lifecycle and ignores stale events after stop', () => {
  let state = createInitialLocalInferenceState();
  state = localInferenceReducer(state, { type: 'check', generation: 1 });
  state = localInferenceReducer(state, {
    type: 'event',
    generation: 1,
    event: { type: 'progress', lifecycleId: 'local-1', stage: 'loading', completed: 1, total: 2 },
  });
  state = localInferenceReducer(state, { type: 'stop', generation: 1 });
  const stopped = state;
  state = localInferenceReducer(state, {
    type: 'event',
    generation: 1,
    event: { type: 'ready', lifecycleId: 'local-1', modelId: 'fixture', modelVersion: '1', device: 'webgpu' },
  });
  expect(state).toEqual(stopped);
});
```

Also cover legal `idle -> checking -> loading -> warming -> ready`, `ready -> running -> completed -> ready`, failure, disposal, older generation rejection and terminal-event rejection.

- [x] **Step 2: Run the state tests and observe the missing-export failure**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-state.test.ts`

Expected: FAIL because the reducer exports do not exist.

- [x] **Step 3: Implement a pure reducer with one active generation**

```ts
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
  model: { id: string; version: string; device: 'webgpu' | 'cpu' } | null;
  progress: { stage: 'loading' | 'warming'; completed: number; total?: number } | null;
  errorCode: LocalInferenceErrorCode | null;
};
```

The reducer ignores actions with an older generation, ignores worker events after `stopped`, `failed` or `disposed`, and throws only for programmer-invalid local actions. Untrusted worker events are parsed before reaching the reducer.

- [x] **Step 4: Run contract/state tests and type-check**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-contracts.test.ts tests/integration/local-inference-state.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: PASS with deterministic state snapshots.

### Task 3: Injectable Worker controller and cleanup

**Files:**
- Create: `apps/web/src/features/local-inference/controller.ts`
- Modify: `apps/web/src/features/local-inference/index.ts`
- Create: `tests/integration/local-inference-controller.test.ts`

**Interfaces:**
- Consumes: Task 1 parser and Task 2 reducer.
- Produces: `WorkerLike`, `WorkerFactory`, `LocalInferenceController`, and `createLocalInferenceController()`.

- [x] **Step 1: Write failing controller tests with an in-memory Worker**

```ts
class FakeWorker implements WorkerLike {
  terminated = false;
  listeners = new Set<(event: { data: unknown }) => void>();
  postMessage() {}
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
```

Assert: disabled capability does not construct a Worker; initialization constructs exactly one Worker; progress/ready events update state; invalid protocol fails closed; `stop()` and `dispose()` terminate once, remove listeners and ignore late events; starting a new generation fences the prior Worker.

- [x] **Step 2: Run the controller tests and observe the missing-controller failure**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-controller.test.ts`

Expected: FAIL because `createLocalInferenceController` does not exist.

- [x] **Step 3: Implement the minimal controller**

```ts
export type WorkerLike = {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  terminate(): void;
};

export type LocalInferenceController = {
  getState(): LocalInferenceState;
  initialize(capability: LocalInferenceCapability): void;
  stop(): void;
  dispose(): void;
  subscribe(listener: (state: LocalInferenceState) => void): () => void;
};
```

`initialize()` refuses ineligible capability without invoking the factory. Eligible initialization disposes the previous Worker, increments generation, attaches one listener and sends a strict initialization command. Parsing failure dispatches `PROTOCOL_INVALID`, terminates the Worker and publishes the failed state. `stop()` and `dispose()` are idempotent.

- [x] **Step 4: Run all local-inference tests**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-contracts.test.ts tests/integration/local-inference-state.test.ts tests/integration/local-inference-controller.test.ts`

Expected: PASS; no browser, network or model process is started.

### Task 4: Synchronize durable contracts and quality gates

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `docs/superpowers/specs/2026-08-10-wild-force-local-inference-techniques-design.md`
- Modify: `docs/superpowers/plans/2026-08-10-wild-force-local-inference-lifecycle.md`

**Interfaces:**
- Consumes: observed files and test results from Tasks 1–3.
- Produces: durable “implemented lifecycle ground, no model attached” project state.

- [x] **Step 1: Update root contracts only after focused tests pass**

Record the exact module boundary, default-disabled policy, strict events, generation fencing, idempotent cleanup and fallback. Keep these statements explicit:

```text
No model runtime, model weight, browser persistence, local vector adapter or user-visible local inference is implemented.
The formal /api/chat and authority-core JSON snapshot paths remain unchanged.
```

- [x] **Step 2: Add mechanical contract assertions**

Extend `scripts/verify-project-contracts.mjs` to require the new architecture/design/status disclaimers and to reject claims that a local edge model is already connected.

- [x] **Step 3: Run focused and aggregate gates**

Run:

```text
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm db:check
corepack pnpm build
corepack pnpm test:e2e
corepack pnpm verify:structure
corepack pnpm verify:prototype
corepack pnpm verify
git diff --check
```

Expected: all commands exit 0; unit and integration counts are updated from observed output rather than copied from this plan.

- [x] **Step 4: Mark only observed steps complete**

Replace `[ ]` with `[x]` only for steps whose exact command and expected behavior were observed. Do not claim model, WebGPU inference, Embedding, vector indexing, browser cache or production readiness.

### Task 5: Immutable local model manifest

**Files:**
- Create: `apps/web/src/features/local-inference/model-manifest.ts`
- Modify: `apps/web/src/features/local-inference/index.ts`
- Create: `tests/integration/local-inference-model-manifest.test.ts`
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`

**Interfaces:**
- Produces: `LocalInferenceModelManifest`, `parseLocalInferenceModelManifest()` and `validateLocalInferenceModelCompatibility()`.

- [x] **Step 1: Write and observe failing manifest tests**

The tests require strict HTTPS source/license URLs, immutable 40-character source revisions, safe artifact paths, SHA-256 fingerprints, task-specific dimensions and exact model/index compatibility.

- [x] **Step 2: Implement the strict Zod manifest**

```ts
export function parseLocalInferenceModelManifest(
  input: unknown,
): LocalInferenceModelManifest;

export function validateLocalInferenceModelCompatibility(
  manifest: LocalInferenceModelManifest,
  target: LocalInferenceModelCompatibilityTarget,
): LocalInferenceModelCompatibility;
```

The manifest does not download or trust an artifact; it only validates declared metadata. Actual model approval still requires independent license, source and fingerprint evidence.

- [x] **Step 3: Run focused tests and type-check**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/local-inference-model-manifest.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Observed: 3/3 tests passed and Web TypeScript exited 0.

- [x] **Step 4: Synchronize durable contracts without changing runtime claims**

Record that the lifecycle and manifest foundations exist while no model runtime, model artifact, local vector index, browser persistence or user-visible local inference is attached.
