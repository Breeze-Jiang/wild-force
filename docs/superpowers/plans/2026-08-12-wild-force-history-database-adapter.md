# Wild Force 账号历史 PostgreSQL Adapter Implementation Plan

**Goal:** 为现有 `ConversationHistoryRepository` 实现可并发、可回滚、可账号隔离的 PostgreSQL adapter，并用一次性 localhost pgvector 集成验证；不接入正式 Cookie、云数据库或默认聊天 Route Handler。

**Constraints:** 复用当前锁文件和 `pg 8.22.0` 驱动；新增一份 additive migration；游客、客户端 identity、Cookie 和生产凭证不得进入 adapter；完成后清理临时容器和镜像。

## Task 1: Schema and migration

- [x] Add `history_conversations` / `history_turns` Drizzle tables and schema tests.
- [x] Create `packages/db/drizzle/0006_history.sql` with account FK, composite turn key, cascade and CHECK constraints.
- [x] Extend migration loaders and database structure guard to seven migrations.

## Task 2: PostgreSQL repository

- [x] Add `packages/history/src/postgres-repository.ts` and focused tests.
- [x] Implement strict row/JSON mapping, account-scoped reads, advisory-lock transactions and atomic append/rename/delete.
- [x] Export the adapter from `@wild-force/history` and run history typecheck.

## Task 3: Local integration evidence

- [x] Add localhost integration cases for CRUD, account isolation, duplicate turns, rollback and user-delete cascade.
- [x] Add concurrent same-conversation appends and assert both turns persist with distinct ordinals.
- [x] Run serialized `corepack pnpm test:database:integration` and remove the disposable database resources.

## Task 4: Synchronize and gate

- [x] Update `ARCHITECTURE.md`, `PROJECT_STATUS.md` and `scripts/verify-project-contracts.mjs`.
- [ ] Run `corepack pnpm verify` and `git diff --check`.
- [x] Leave real Cookie, cloud database, cross-device history and production release No-Go.
