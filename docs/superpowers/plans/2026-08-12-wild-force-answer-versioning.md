# 野性力量回答多版本 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为游客、演示账号和严格云端账号实现同一问题最多 10 个可切换回答版本，并确保云端重新生成在调用模型前完成账号授权、版本名额预留和配额判断。

**Architecture:** `ConversationTurn` 只表示逻辑问题，`AnswerVersion` 保存独立回答；PostgreSQL 通过标准化版本表、选择外键和两分钟预留表保证迁移、并发与幂等。聊天 Route 只在账号重新生成时使用 Cookie Session 预留名额，前端保留当前版本并把生成结果作为候选版本，完成后再持久化和自动选中。

**Tech Stack:** Next.js 16 Route Handlers、React 19、TypeScript 6、Zod、PostgreSQL 16、Vitest 4、Playwright 1.62、pnpm 11。

## Global Constraints

- 每个逻辑问题保留 1–10 个回答版本，ordinal 固定为 `0..9`；会话的 100 轮上限不计算额外版本。
- 账号重新生成必须先预留版本名额，再扣聊天配额，再加载知识库或调用模型；预留 TTL 固定 2 分钟。
- 主动重新生成使用新 `clientRequestId`；同一失败/停止尝试的恢复重试复用该 ID。
- 云端授权只接受 Better Auth Cookie Session；URL、Body、自报 Header 和前端身份状态都不授予账号权限。
- 游客每题 10 版只保存在当前页面内存，服务端继续执行签名 Cookie 的 10 次/小时总配额，不新增游客历史或问题级画像。
- 迁移只做 expand/backfill/enforce；旧 `history_turns` 回答列暂时保留并镜像当前选中版本，不在本切片删除列。
- 生成中保留当前已选版本；只有完整成功的候选才成为新版本。失败、停止或保存失败不能覆盖已有版本。
- 所有历史和聊天错误响应均 `Cache-Control: no-store`，错误与日志不得包含问题、回答、来源、Cookie 或数据库详情。
- 不创建云资源、不接入生产、不引入新的付费服务或依赖，不自动提交 Git。

---

### Task 1: 严格回答版本与重新生成合同

**Files:**
- Modify: `packages/contracts/src/history.ts`
- Modify: `packages/contracts/src/history.test.ts`
- Modify: `packages/contracts/src/live-chat.ts`
- Modify: `tests/integration/live-chat-route.test.ts`

**Interfaces:**
- Produces: `answerVersionSchema`, `historyAppendVersionRequestSchema`, `historySelectVersionRequestSchema`, `AnswerVersion`, versionized `ConversationTurn`.
- Produces: `LiveChatRequest.regeneration?: { conversationId: string; turnId: string }` as strict account regeneration intent; ordinary new-question requests remain valid.
- Produces: `HISTORY_VERSION_LIMIT` in the public history error schema and `HISTORY_VERSION_LIMIT` in the pre-stream chat error schema.

- [x] **Step 1: Add failing contract tests**

Assert that version arrays reject zero or eleven items, duplicate IDs, duplicate/out-of-range ordinals and dangling selection; assert 100 logical turns remain valid. Assert append-version and selection requests reject server-owned `createdAt`/`ordinal` and unknown fields. Assert regeneration requires both resource identifiers and cannot override top-level `conversationId` with a different value.

- [x] **Step 2: Run the focused contract tests**

Run: `corepack pnpm vitest run packages/contracts/src/history.test.ts && corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/live-chat-route.test.ts`

Expected: FAIL because the new schemas and regeneration intent do not exist.

- [x] **Step 3: Implement strict schemas and compatibility builders**

Define `answerVersionSchema` with `answerVersionId`, `ordinal`, `answer`, `citations`, `outcome`, optional metadata and `createdAt`. Replace direct turn answer fields with `answerVersions` and `selectedAnswerVersionId`, and validate uniqueness/reference invariants in `superRefine`. Define initial turn input as `{ turnId, question, answerVersion }`, append version input without `ordinal/createdAt`, and selection input containing only `answerVersionId`. Extend `liveChatRequestSchema` with optional strict regeneration metadata and cross-field conversation equality validation.

- [x] **Step 4: Run focused tests and contracts typecheck**

Run: `corepack pnpm vitest run packages/contracts/src/history.test.ts && corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/live-chat-route.test.ts && corepack pnpm --filter @wild-force/contracts typecheck`

Expected: PASS with all new strict validation cases.

### Task 2: Additive PostgreSQL migration and structural gate

**Files:**
- Create: `packages/db/drizzle/0008_history_answer_versions.sql`
- Modify: `packages/db/src/schema.ts`
- Modify: `scripts/verify-database-schema.mjs`
- Modify: `tests/database/pg-migration-driver.test.ts`
- Modify: `tests/database/better-auth-postgres.test.ts`

**Interfaces:**
- Produces: tables `history_answer_versions`, `history_answer_version_reservations` and non-null `history_turns.selected_answer_version_id`.
- Preserves: direct answer columns in `history_turns` as rollback-compatible mirrors.

- [x] **Step 1: Extend database tests and schema guard first**

Require both new tables; composite primary/unique/foreign keys; answer length, citations-array, outcome, ordinal `0..9`, request-ID, account ownership and expiry-order checks. Add migration assertions that every seeded legacy turn becomes version 0 using `turn_id`, selection references it, and old answer columns still equal the selected version.

- [x] **Step 2: Run the schema guard and observe failure**

Run: `corepack pnpm db:check`

Expected: FAIL naming the missing version tables or constraints.

- [x] **Step 3: Write expand/backfill/enforce migration**

Create the version table, add nullable selection, insert legacy rows with `ON CONFLICT DO NOTHING`, set selections, assert no missing version/selection through constraints, then set the column non-null and add the same-turn composite foreign key. Create the reservation table with account and turn ownership foreign keys, `expires_at > reserved_at`, and indexes for turn expiry cleanup. Do not use `DROP TABLE`, `DROP TYPE`, or remove any old column.

- [x] **Step 4: Run structural verification**

Run: `corepack pnpm db:check`

Expected: PASS and report nine migrations.

### Task 3: Provider-neutral history service and in-memory repository

**Files:**
- Modify: `packages/history/src/repository.ts`
- Modify: `packages/history/src/service.ts`
- Modify: `tests/integration/history-service-boundary.test.ts`

**Interfaces:**
- Produces repository operations `appendAnswerVersion`, `selectAnswerVersion`, `reserveAnswerVersion`, `releaseAnswerVersionReservation`, `finalizeAnswerVersion`.
- Produces service methods with account actor ownership: `appendVersion`, `selectVersion`, `reserveVersion`, `releaseVersionReservation`, `finalizeVersion`.
- Produces reservation result `{ reservation, replayed }` and stable errors `version-limit`, `reservation-not-found`, `idempotency-conflict`.

- [x] **Step 1: Write failing service boundary tests**

Cover initial version creation, append-and-auto-select, explicit selection, same-payload replay, changed-payload conflict, 10-version limit, active/expired reservation cleanup, same-request replay, cross-account/turn not-found, quota-release semantics, and finalization rollback retaining the reservation.

- [x] **Step 2: Run the focused service test**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/history-service-boundary.test.ts`

Expected: FAIL because repository/service version operations are absent.

- [x] **Step 3: Implement immutable cloning, invariant validation and transactions**

Update clone/equality helpers for nested versions. Allocate ordinals only inside repository transactions, compare timestamps by instant, count persisted plus active reservations, make reservation replay idempotent, and make finalization append/select/mirror/release atomic. Keep account ownership checks in the service and return not-found for foreign resources.

- [x] **Step 4: Run focused service and history typecheck**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/history-service-boundary.test.ts && corepack pnpm --filter @wild-force/history typecheck`

Expected: PASS.

### Task 4: PostgreSQL adapter locking, idempotency and concurrency

**Files:**
- Modify: `packages/history/src/postgres-repository.ts`
- Modify: `packages/history/src/postgres-repository.test.ts`
- Modify: `tests/database/database-adapters.test.ts`

**Interfaces:**
- Consumes: Task 3 repository operations and errors.
- Produces: normalized row mapping and transaction-locked implementations using the existing same-conversation advisory lock.

- [x] **Step 1: Add failing adapter tests**

Assert strict version row mapping and fail-closed behavior for malformed JSON, duplicate IDs/ordinals and dangling selections. Assert parameterized reservation/append/selection SQL, expired cleanup, active replay, final-slot race, consecutive ordinals, mirror updates and rollback with reservation retained.

- [x] **Step 2: Run focused adapter tests**

Run: `corepack pnpm vitest run packages/history/src/postgres-repository.test.ts && corepack pnpm vitest run --config vitest.database.config.ts tests/database/database-adapters.test.ts`

Expected: FAIL on missing normalized version queries.

- [x] **Step 3: Implement adapter operations**

Load conversations, logical turns and version rows separately, group by `(conversation_id, turn_id)`, then parse the complete record once. For every mutation acquire the existing conversation advisory transaction lock before reading counts. Finalization validates the unexpired reservation and account, inserts the version, updates selection and legacy mirror columns, then deletes exactly that reservation before commit.

- [x] **Step 4: Run focused adapter tests and typecheck**

Run: `corepack pnpm vitest run packages/history/src/postgres-repository.test.ts && corepack pnpm vitest run --config vitest.database.config.ts tests/database/database-adapters.test.ts && corepack pnpm --filter @wild-force/history typecheck`

Expected: PASS.

### Task 5: Cookie Session history version Routes

**Files:**
- Create: `apps/web/src/app/api/history/[conversationId]/turns/[turnId]/versions/route.ts`
- Create: `apps/web/src/app/api/history/[conversationId]/turns/[turnId]/selection/route.ts`
- Modify: `apps/web/src/lib/account-history-runtime.ts`
- Modify: `apps/web/src/lib/account-history-routes.test.ts`

**Interfaces:**
- Produces: `handleAccountHistoryAppendVersion` and `handleAccountHistorySelectVersion`.
- Consumes: strict request schemas and Task 3 service methods.

- [x] **Step 1: Add failing Route tests**

Cover JSON/content-type validation before authentication, Cookie Session success, missing session 401, disabled runtime 503, spoofed URL/Header ignored, cross-account/cross-turn/cross-version 404, version limit 409 with `HISTORY_VERSION_LIMIT`, conflict 409, and no-store on every response.

- [x] **Step 2: Run focused Route tests**

Run: `corepack pnpm vitest run apps/web/src/lib/account-history-routes.test.ts`

Expected: FAIL because the new handlers/routes do not exist.

- [x] **Step 3: Implement handlers and dynamic Route files**

Resolve account actor only from the server Cookie Session, validate both path IDs against the identifier pattern, add the service capabilities to runtime typing, map version limit separately from generic conflict, and always return a strict `ConversationRecord` on success.

- [x] **Step 4: Run focused tests and Web typecheck**

Run: `corepack pnpm vitest run apps/web/src/lib/account-history-routes.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: PASS.

### Task 6: Chat regeneration reservation lifecycle before quota/model

**Files:**
- Modify: `apps/web/src/app/api/chat/route.ts`
- Modify: `apps/web/src/lib/account-history-route-runtime.ts`
- Modify: `tests/integration/live-chat-route.test.ts`
- Modify: `tests/database/better-auth-postgres.test.ts`

**Interfaces:**
- Produces a project-owned `AnswerVersionReservationGate` with `reserve`, `release` and `finalize` capabilities.
- Consumes Task 1 regeneration intent and Task 3 history reservation service.

- [x] **Step 1: Add ordering and lifecycle tests**

Assert account regeneration calls `reserve -> quota -> dependencies/model`; version limit short-circuits before quota/dependency load; quota block releases the reservation; dependency failure and stream error release it; cancellation attempts release; complete stream finalizes using the emitted `answerId`, answer, citations, outcome and metadata. Assert ordinary new questions and guests never call the history reservation service.

- [x] **Step 2: Run focused chat Route tests**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/live-chat-route.test.ts`

Expected: FAIL on the new ordering/lifecycle assertions.

- [x] **Step 3: Refactor response lifecycle without buffering user output**

Resolve the Cookie account once through the configured server runtime, reserve only when regeneration metadata is present, then authorize quota. Wrap the stream event sink to accumulate only the bounded completed answer fields needed for finalization. Release on all pre-commit failures and abort; after `done`, finalize atomically before closing. Map limit to 409 `HISTORY_VERSION_LIMIT`, authorization/runtime failures to non-leaking 401/503 responses, and preserve guest Cookie behavior.

- [x] **Step 4: Run chat tests and Web typecheck**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/live-chat-route.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: PASS and dependency spies prove no paid-model path before reservation/limit checks.

### Task 7: Logical-turn page state and selected-version context

**Files:**
- Modify: `apps/web/src/features/formal-shell/live-answer-reducer.ts`
- Modify: `apps/web/src/features/formal-shell/use-live-answer.ts`
- Modify: `tests/integration/live-answer-reducer.test.ts`
- Create: `apps/web/src/features/formal-shell/answer-version-state.ts`

**Interfaces:**
- Produces page types `PageAnswerVersion`, `PageConversationTurn`, and candidate state separate from selected persisted versions.
- Produces hook commands `regenerate`, `selectVersion`, `retryGeneration`, `retryVersionSave` while retaining `start`, `stop`, `reset`.

- [x] **Step 1: Write failing state-machine tests**

Cover first answer, regeneration with old version visible, success appends/selects, failure/stop retains selection, same-attempt retry ID reuse, new active regeneration ID, previous/next selection, selected-version history context, 10-version disable, late-generation fence and unsaved candidate preservation.

- [x] **Step 2: Run focused reducer tests**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/live-answer-reducer.test.ts`

Expected: FAIL because state only supports one answer per question.

- [x] **Step 3: Implement logical turns and candidate generation**

Keep completed logical turns in order; each turn owns versions and a selected ID. Starting a new question seals the active logical turn; regenerating never adds a user message. Derive the last six history pairs from each turn's selected complete version. Keep the selected answer renderable while candidate events stream, and only promote a complete candidate after local or remote persistence policy succeeds.

- [x] **Step 4: Run reducer tests and Web typecheck**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/live-answer-reducer.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: PASS.

### Task 8: Account persistence clients and compact version UI

**Files:**
- Modify: `apps/web/src/features/formal-shell/account-history-client.ts`
- Modify: `apps/web/src/features/formal-shell/account-history-write.ts`
- Modify: `apps/web/src/features/formal-shell/account-history-write.test.ts`
- Create: `apps/web/src/features/formal-shell/answer-version-controls.tsx`
- Modify: `apps/web/src/features/formal-shell/live-answer-actions.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-transcript.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Produces clients `appendAccountHistoryAnswerVersion` and `selectAccountHistoryAnswerVersion`.
- Produces fixed-size previous/`n / total`/next controls and a regeneration command with disabled/unsaved states.
- Consumes Task 7 currently selected version for rendering, follow-up and feedback payloads.

- [x] **Step 1: Add failing client/orchestration and desktop browser tests**

Assert append/select endpoint paths, same-ID save retry, safe error parsing and selected-version feedback. Browser flow must show no duplicate user message, old answer during generation, automatic new selection, old/new navigation, follow-up using viewed version, feedback targeting viewed version, 10-version disabled copy and unsaved-version retry.

- [x] **Step 2: Run focused client tests**

Run: `corepack pnpm vitest run apps/web/src/features/formal-shell/account-history-write.test.ts`

Expected: FAIL on missing version clients and save intent.

- [x] **Step 3: Implement persistence orchestration and controls**

For guest and demo, promote a complete candidate immediately in page memory. For remote writable accounts, use the server-finalized regeneration record returned by the chat lifecycle; selection changes call PATCH with a generation fence. Show compact icon controls only when more than one version exists, keep their dimensions stable, disable switching/generation while a candidate is active, expose accessible labels/tooltips, and show “已保留 10 个版本” at the limit. A failed cloud save remains visible as “尚未保存” with same-ID retry.

- [x] **Step 4: Run focused UI tests and one desktop Playwright flow**

Run: `corepack pnpm vitest run apps/web/src/features/formal-shell/account-history-write.test.ts && corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=chromium-desktop --grep "回答版本" --workers=1`

Expected: PASS for the focused client tests and the single versioning browser flow.

### Task 9: PostgreSQL risk gate, regression and durable state

**Files:**
- Modify: `PROJECT_STATUS.md`
- Modify: `ARCHITECTURE.md`
- Modify: `PRD.md`
- Modify: `DESIGN.md`
- Modify: `docs/superpowers/plans/2026-08-12-wild-force-answer-versioning.md`
- Modify: `scripts/verify-project-contracts.mjs`

**Interfaces:**
- Produces executable evidence for migration/backfill/concurrency/security and records an honest Go/No-Go state.

- [x] **Step 1: Run the real localhost PostgreSQL suite**

Run: `corepack pnpm test:database:integration`

Expected: PASS for legacy backfill, repeated migration journal behavior, Cookie authorization, cross-account rejection, active/expired reservations, duplicate reservation, final-slot race, consecutive ordinal allocation, quota-failure release and finalization rollback. If Docker Hub remains unavailable, record this exact gate as blocked/No-Go and do not substitute an in-memory test.

- [x] **Step 2: Run proportional regression**

Run: `corepack pnpm lint && corepack pnpm typecheck && corepack pnpm db:check && node scripts/verify-project-contracts.mjs && git diff --check`

Expected: every command exits 0.

- [x] **Step 3: Review security and privacy assertions**

Confirm from focused tests that Cookie Session is the only account source, cross-account/turn/version requests return 404, all responses are no-store, guests send no history writes, limit checks precede dependency/model load, and no error/log contains content or database details.

- [x] **Step 4: Synchronize source-of-truth documents and close scope**

Update F10 and F2 to specify versions and selected-version context; document normalized tables, reservation lifecycle and UI controls; record exact commands/results, database gate state, remaining production No-Go items and one next bounded action. Mark checklist items complete only after their stated observation passes.

## Plan Self-Review

- Spec coverage: every approved behavior in the design specification maps to Tasks 1–9, including migration compatibility, reservation-before-cost ordering, guest privacy, version UI, selected-version context, feedback target and database concurrency.
- Placeholder scan: no `TODO`, `TBD`, “implement later” or undefined “similar to” step is present.
- Type consistency: `AnswerVersion`, `ConversationTurn`, `appendVersion`, `selectVersion`, `reserveVersion`, `releaseVersionReservation` and `finalizeVersion` names are used consistently from contracts through repository, Routes and page orchestration.
- Commit policy: plan intentionally contains no commit step because the user has not authorized commits and the shared worktree contains existing changes.
