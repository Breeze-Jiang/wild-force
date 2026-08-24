# Runtime Hybrid Retrieval Implementation Plan

> **For agentic workers:** Implement task-by-task with the repository's existing quality gates. Do not add credentials, paid resources, production connections, or commits without explicit authorization.

**Goal:** Make the formal `/api/chat` runtime use the existing provider-neutral hybrid retrieval seam when a local, explicitly configured vector retriever is available, while preserving auditable keyword fallback and medical-safety short-circuit behavior.

**Architecture:** Keep `@wild-force/knowledge` responsible for ranking and safety boundaries. Add a small server-only factory that reads non-secret retrieval mode configuration and returns either no provider or an injected provider; the chat route passes that provider into `searchKnowledgeHybrid`. External Embedding and cloud PostgreSQL/pgvector remain out of scope until separately authorized.

**Tech Stack:** Existing Next.js Node.js route, TypeScript, Zod contracts, `@wild-force/knowledge/hybrid-search`, Vitest/integration route tests, current pnpm lockfile.

## Global Constraints

- The published `authority-core / 2026-08-07.1` snapshot remains the runtime source of truth.
- `authority-core` results and citations must not be replaced by creator supplements or model output.
- Medical-boundary queries must return before any vector provider is called.
- Provider absence or provider failure must never be represented as successful vector retrieval.
- No real API key, cloud database, production resource, or knowledge-content import in this slice.
- Preserve the existing `corepack pnpm verify` gate; if Vitest cannot open its dependency file, report the missing evidence instead of claiming regression success.

---

### Task 1: Define the runtime retriever configuration seam

**Files:**
- Create: `apps/web/src/lib/adapters/knowledge-retrieval-config.ts`
- Modify: `apps/web/src/lib/adapters/model-config.ts` only if shared environment parsing is required
- Test: `apps/web/src/lib/adapters/knowledge-retrieval-config.test.ts`

**Interfaces:**
- Produces `KnowledgeRetrievalConfig` with `mode: 'keyword' | 'hybrid'`, a provider-neutral factory input, and redacted diagnostics.
- Consumes only `process.env`-style values; it must not create network clients or read credentials.

- [ ] Write tests for missing mode -> `keyword`, explicit `keyword`, unsupported mode -> safe `keyword`, and `hybrid` without a provider -> `hybrid` diagnostics with `vectorAvailable=false`.
- [ ] Run the focused test and observe the expected initial failure.
- [ ] Implement strict parsing with no secret-bearing output and no external side effects.
- [ ] Run `corepack pnpm exec vitest run apps/web/src/lib/adapters/knowledge-retrieval-config.test.ts` and require PASS.

### Task 2: Add a deterministic vector provider inside runtime tests

**Files:**
- Modify: `tests/integration/knowledge-retrieval-runtime.test.ts`
- Reference: `packages/knowledge/src/hybrid-search.ts:21-44`

**Interfaces:**
- The integration fixture implements `VectorRetriever.retrieve(request: VectorRetrievalRequest): Promise<readonly VectorHit[]>` without shipping fake retrieval code in the application bundle.
- Produces stable, bounded similarities for test-only claim IDs and honors `allowedClaimIds`, `limit`, and `AbortSignal`.

- [ ] Write tests proving stable ordering, filter enforcement, limit enforcement, abort rejection, and no unknown claim IDs.
- [ ] Run the focused test and observe the expected initial failure.
- [ ] Implement the provider as a test/local adapter only; do not make it an embedding model or claim semantic quality.
- [ ] Run the focused test and require PASS.

### Task 3: Inject the provider into formal chat runtime

**Files:**
- Modify: `apps/web/src/app/api/chat/route.ts:146-164`
- Create or modify: `apps/web/src/lib/adapters/knowledge-retrieval-runtime.ts`
- Test: `apps/web/src/app/api/chat/route.retrieval.test.ts`

**Interfaces:**
- `createKnowledgeRetrievalRuntime(env, snapshot)` returns `{ vectorRetriever?: VectorRetriever, diagnostics }`.
- `createRuntimeDependencies()` passes the optional retriever as the third argument to `searchKnowledgeHybrid`.

- [ ] Write route-level tests with an injected retriever proving it is called for ordinary questions, and proving `authority-core` citations remain unchanged.
- [ ] Add a test proving a retriever error falls back to keyword results with diagnostics showing vector unavailability, without changing the browser NDJSON contract.
- [ ] Add a test proving a medical-boundary question does not call the retriever.
- [ ] Run the focused route tests and observe the expected initial failure.
- [ ] Implement the smallest adapter injection; keep `loadDependencies` injectable so existing fake-model tests remain deterministic.
- [ ] Run focused route tests, `corepack pnpm typecheck`, and `corepack pnpm lint`.

### Task 4: Make hybrid retrieval observable without exposing internals

**Files:**
- Modify: `packages/knowledge/src/hybrid-search.ts` only if diagnostics need a stable provider-failure code
- Modify: `tests/evals/knowledge-retrieval-cases.json` only for new runtime-mode cases
- Test: `tests/integration/knowledge-runtime-retrieval.test.ts`

**Interfaces:**
- Browser response remains `KnowledgeSearchResponse`; diagnostics stay server/test-only.
- Runtime diagnostics distinguish `keyword-fallback`, `hybrid`, `vector-provider-failed`, and `medical-safety-short-circuit`.

- [ ] Add integration cases for keyword-only mode, configured deterministic hybrid mode, provider failure fallback, insufficient evidence, and medical short-circuit.
- [ ] Run `corepack pnpm test:retrieval` and the focused integration test.
- [ ] Verify no citation is created from a vector hit alone and no creator media appears for medical or insufficient-evidence outcomes.

### Task 5: Synchronize project status and execute the proportional gate

**Files:**
- Modify: `PROJECT_STATUS.md:168-204`
- Modify: `ARCHITECTURE.md` runtime retrieval paragraphs if the actual injection changes the documented flow

- [ ] Replace the stale “answer-version UI next action” statement with the runtime hybrid retrieval slice and its exact evidence.
- [ ] Record that real Embedding, cloud pgvector, credentials, and production use remain No-Go.
- [ ] Run `corepack pnpm format:check`, `corepack pnpm lint`, `corepack pnpm typecheck`, `corepack pnpm test:retrieval`, focused route/integration tests, `corepack pnpm verify:structure`, and `git diff --check`.
- [ ] Attempt `corepack pnpm verify` only after the Vitest file-access issue is cleared; otherwise record it as blocked with the exact `EPERM` path.

## Acceptance Criteria

- Formal `/api/chat` uses the injected retriever only when explicitly configured.
- Default local behavior is deterministic keyword fallback, clearly reported internally as such.
- Vector-provider failure cannot corrupt snapshots, citations, answer contracts, or safety handling.
- Medical-boundary queries never invoke vector retrieval.
- No external service or credential is used by this slice.

## Deferred After This Slice

- Real 1536-dimensional Embedding generation and pgvector runtime connection.
- Cloud database, Bailian production credentials, quota monitoring, and deployment.
- Importing and publishing the six creator videos.
- Image/video movement assessment.
