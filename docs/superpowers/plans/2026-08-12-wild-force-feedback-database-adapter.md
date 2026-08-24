# Wild Force 持久反馈 PostgreSQL Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 为现有 `FeedbackRepositories` 合同实现本地 PostgreSQL 反馈与审计 adapter，并用一次性 localhost 集成验证；不接入正式 Cookie、云数据库或默认聊天 Route Handler。

**Architecture:** 复用现有反馈合同与 `pg 8.22.0` 注入式事务边界，新增一份 additive migration。反馈提交和审计记录共用一个事务，读取时严格验证 JSON 合同；正式运行时继续使用内存 demo adapter。

**Tech Stack:** TypeScript 6.0.3、Drizzle schema、PostgreSQL/pg 8.22.0、Zod、Vitest。

## Global Constraints

- 只允许一次性 `localhost/127.0.0.1` 数据库和固定测试库 `wild_force_adapter_test`。
- 不连接正式云数据库，不创建 Cookie，不添加凭证，不接入真实上传或审核后台。
- `accountId` 只能来自服务端可信认证上下文；adapter 不读取 URL、请求体身份或 Cookie。
- 失败事务必须没有反馈或审计残留；损坏行必须失败闭合。

---

### Task 1: Schema and migration

**Files:**
- Modify: `packages/db/src/schema.ts`
- Test: `packages/db/src/schema.test.ts`
- Create: `packages/db/drizzle/0007_feedback.sql`
- Modify: `scripts/verify-database-schema.mjs`

- [x] **Step 1: Write failing schema assertions** for both tables, foreign keys, unique audit feedback ID and vote/length checks.
- [x] **Step 2: Run focused schema tests** with `corepack pnpm exec vitest run packages/db/src/schema.test.ts`; expect the new table assertions to fail.
- [x] **Step 3: Add Drizzle tables and additive SQL migration** with account cascade and audit uniqueness.
- [x] **Step 4: Run schema tests and `node scripts/verify-database-schema.mjs`**; expect the schema suite and eight-file migration guard to pass.

### Task 2: PostgreSQL repository

**Files:**
- Modify: `packages/feedback/package.json`
- Create: `packages/feedback/src/postgres-repository.ts`
- Create: `packages/feedback/src/postgres-repository.test.ts`

- [x] **Step 1: Write failing tests** for strict row mapping, account-scoped reads, parameterized SQL, duplicate feedback, audit failure rollback and malformed JSON.
- [x] **Step 2: Run `corepack pnpm exec vitest run packages/feedback/src/postgres-repository.test.ts`**; expect missing adapter/export failures.
- [x] **Step 3: Implement `createPostgresFeedbackRepositories`** with injected pool/client, transaction lock, Zod row mapping and stable `FeedbackRepositoryError` mapping.
- [x] **Step 4: Export `./postgres-repository` and run focused tests plus `corepack pnpm --filter @wild-force/feedback typecheck`**.

### Task 3: Local integration evidence

**Files:**
- Modify: `tests/database/pg-migration-driver.test.ts`
- Modify: `tests/database/better-auth-postgres.test.ts`
- Modify: `vitest.database.config.ts`

- [x] **Step 1: Add localhost cases** for feedback create/read, account isolation, duplicate rejection, audit atomic rollback and user-delete cascade.
- [x] **Step 2: Run serialized `corepack pnpm test:database:integration`** against a disposable pgvector container and assert 9/9 total tests.
- [x] **Step 3: Remove the disposable container and image** after the run; no volume or test credential remains.

### Task 4: Synchronize and gate

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: this plan

- [x] **Step 1: Record adapter, migration, failure semantics and No-Go runtime boundary** in the source-of-truth documents and contract guard.
- [x] **Step 2: Run `corepack pnpm verify` and `git diff --check`**.
- [x] **Step 3: Mark only observed tasks complete; leave cloud database, production auth, real upload and deployment No-Go.**
