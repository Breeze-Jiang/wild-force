# Wild Force 持久配额 PostgreSQL Adapter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为现有 `QuotaRepository` 合同实现可并发、可回滚、可幂等的 PostgreSQL adapter，并用一次性 localhost pgvector 集成验证，不启用生产数据库或默认 `/api/chat` gate。

**Architecture:** `packages/auth/src/postgres-quota-repository.ts` 只依赖结构化 `PostgresQuotaPool` 和现有 `QuotaRepository` 合同，不导入 `apps/web` 或云服务。`packages/db` 负责 schema/migration 与本地 pg pool；数据库集成测试注入项目 pg driver。桶与幂等键分表，事务内使用 advisory lock 串行化同一桶。

**Tech Stack:** Node.js `24.15.0`、TypeScript `6.0.3`、PostgreSQL/pgvector `pg16`、`pg 8.22.0`、Vitest `4.1.10`；不新增运行时依赖。

## Global Constraints

- 游客每小时最多 10 次，账号每天最多 50 次；同一 `clientRequestId` 只计一次。
- 只接受服务端已解析的 `QuotaIdentity` 和桶键，不读取 URL、请求体账号字段、Cookie 或原始 Token。
- 迁移仅允许追加两张配额表；失败必须回滚，重复 checksum 必须跳过。
- 本地数据库测试只接受 `localhost/127.0.0.1` 与 `wild_force_adapter_test`，完成后清理容器和镜像。
- 默认 `/api/chat` 不启用数据库 gate；不得宣称生产限流或发布就绪。

---

### Task 1: Extend schema and migration

**Files:**
- Modify: `packages/db/src/schema.ts`
- Modify: `packages/db/src/schema.test.ts`
- Create: `packages/db/drizzle/0005_auth_quota.sql`
- Modify: `scripts/verify-database-schema.mjs`
- Modify: `tests/database/pg-migration-driver.test.ts`

**Interfaces:**
- Export `authQuotaBuckets` and `authQuotaIdempotencyKeys` Drizzle tables.
- Keep physical names `auth_quota_buckets` and `auth_quota_idempotency_keys`.

- [x] Write failing schema assertions for table names, primary key, identity/limit checks, child composite key and cascade foreign key.
- [x] Run `corepack pnpm exec vitest run packages/db/src/schema.test.ts`; expected failure until exports exist.
- [x] Add schema definitions and additive SQL migration with the exact constraints from the design spec.
- [x] Extend migration loader from five to six files and add a real SQL assertion for the two quota tables.
- [x] Run schema test and `node scripts/verify-database-schema.mjs`; both must pass.

### Task 2: Implement PostgreSQL quota repository

**Files:**
- Create: `packages/auth/src/postgres-quota-repository.ts`
- Create: `packages/auth/src/postgres-quota-repository.test.ts`
- Modify: `packages/auth/package.json`

**Interfaces:**
- `PostgresQuotaPool` and `createPostgresQuotaRepository(pool): QuotaRepository` from the design spec.
- `PostgresQuotaRepositoryError` with `invalid-record` and `transaction-failed` codes.

- [x] Write failing adapter tests for malformed pool, parameterized find/upsert, defensive `Set` mapping, commit and rollback.
- [x] Run the focused test and observe the missing module/contract.
- [x] Implement strict row mapping, child-key loading, advisory lock, `BEGIN/COMMIT/ROLLBACK`, and atomic replacement of keys.
- [x] Run adapter unit tests and auth typecheck.

### Task 3: Add localhost concurrency and rollback evidence

**Files:**
- Modify: `tests/database/pg-migration-driver.test.ts`
- Modify: `vitest.database.config.ts`
- Modify: `package.json` only if a dedicated command is required.

**Interfaces:**
- Reuse `createPostgresQuotaRepository`, `createPostgresPool`, and `createQuotaService`.

- [x] Extend migration list to `0005_auth_quota.sql`.
- [x] Add test for quota service window/duplicate-key behavior against PostgreSQL.
- [x] Add two concurrent consumes at the last slot and assert exactly one allowed, one blocked.
- [x] Add transaction failure probe and assert no bucket/key residue.
- [x] Run `corepack pnpm test:database:integration`; keep execution serialized and delete disposable resources afterward.

### Task 4: Synchronize contracts and run gates

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `docs/superpowers/plans/2026-08-11-wild-force-quota-database-adapter.md`

- [x] Record table mapping, advisory-lock semantics, adapter boundary, localhost evidence and production No-Go.
- [x] Add structural assertions for migration count, exports and no-runtime-connection boundary.
- [x] Run `corepack pnpm verify`, `corepack pnpm test:database:integration`, and `git diff --check`.
- [x] Mark only observed tasks complete; leave cloud database, production auth, real credentials and deployment No-Go.

## Residual risks

- Local PostgreSQL proves adapter behavior but not cloud failover, backup/restore, cost or cross-region latency.
- Advisory locks serialize a bucket within one PostgreSQL cluster; distributed quota still requires production connection approval and operational monitoring.
- The default Route Handler remains ungated until the separate authentication, persistence and privacy authorization gate is approved.
