# Wild Force Server Quota Contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 固化可由正式 API 复用的服务端配额仓储与原子服务合同，在没有真实认证、Cookie、数据库或外部凭证时先完成并发、幂等、窗口恢复和失败语义。

**Architecture:** `packages/auth/src/quota-repository.ts` 提供项目自有的配额桶记录、窄仓储接口和带版本冲突检测的内存 fake；`packages/auth/src/quota-service.ts` 负责校验调用方提供的可信桶键、创建/恢复 guest/account 窗口并调用既有 `evaluateQuota`。服务只接受服务端已解析的身份和短期桶键，不读取 URL 或浏览器状态；Better Auth、PostgreSQL 和 Route Handler 接线保留在后续授权切片。

**Tech Stack:** Node.js `24.15.0`、TypeScript `6.0.3`、Vitest `4.1.10`；不新增依赖，不连接网络或数据库。

## Global Constraints

- 游客每小时最多 10 次问答，登录用户每天最多 50 次问答；达到限额时返回准确恢复时间。
- 同一幂等键只计一次；失败、停止和客户端重试的重复请求不重复扣减。
- 桶键必须由可信服务端身份边界提供；本切片不把 `identity` URL 参数、Cookie 或客户端自报账号当成授权依据。
- 配额桶只保留当前窗口的计数和幂等键；真实持久化、跨设备共享、管理员调整和审计存储仍为 No-Go。
- 所有输入、记录、时间倒退、身份错配、并发冲突和事务失败必须失败闭合。

---

### Task 1: 配额仓储合同与防御性内存实现

**Files:**
- Create: `packages/auth/src/quota-repository.ts`
- Create: `packages/auth/src/quota-repository.test.ts`
- Modify: `packages/auth/package.json`

**Interfaces:**
- `QuotaBucketRecord`：`bucketId`、`identity`、`limit`、`used`、`resetAt`、`seenIdempotencyKeys`、`updatedAt`。
- `QuotaRepository.find(bucketId): Promise<QuotaBucketRecord | null>`。
- `QuotaRepository.upsert(record): Promise<QuotaBucketRecord>`。
- `QuotaRepository.withTransaction<T>(operation): Promise<T>`，事务视图只暴露 `find` 和 `upsert`。
- `createInMemoryQuotaRepository(initial?): QuotaRepositories` 返回防御性副本、串行事务和 `transaction-conflict` 错误。

- [x] **Step 1: Write the failing tests**：覆盖合法读写副本、重复桶键覆盖、非法记录、窗口/幂等键集合不可能状态、事务回滚、事务串行化和事务期间外部写入冲突。
- [x] **Step 2: Run the focused test and observe the missing contract**：

```text
corepack pnpm exec vitest run packages/auth/src/quota-repository.test.ts
```

预期：因文件尚不存在而失败。

- [x] **Step 3: Implement the narrow repository**：复用 `packages/auth/src/repository.ts` 的克隆、校验、版本和事务尾模式；`Set` 每次读写都复制，事务回调抛错时不替换基线状态。
- [x] **Step 4: Run the focused test**：同一命令应通过全部仓储正向和负向用例。
- [x] **Step 5: Export the contract**：在 `packages/auth/package.json` 增加 `./quota-repository` 导出，不引入运行时依赖。

### Task 2: 原子配额服务

**Files:**
- Create: `packages/auth/src/quota-service.ts`
- Create: `packages/auth/src/quota-service.test.ts`
- Modify: `packages/auth/package.json`

**Interfaces:**
- `QuotaService.consume(input: { identity: 'guest' | 'account'; bucketId: string; idempotencyKey: string; now: string }): Promise<QuotaResult>`。
- `QuotaService.getStatus(input: { identity: 'guest' | 'account'; bucketId: string; now: string }): Promise<QuotaStatus>`。
- `QuotaStatus` 返回 `identity`、`limit`、`used`、`remaining`、`resetAt`。
- `QuotaResult` 返回 `decision` 和更新后的 `status`；决策复用 `evaluateQuota` 的 `allowed/counting/blocked` 语义。

- [x] **Step 1: Write the failing tests**：覆盖 guest 10 次、account 50 次、重复键、窗口到期重建、桶身份错配、空输入、时间非法和两个并发消费只允许一个占用最后名额。
- [x] **Step 2: Run the focused test and observe the missing service**：

```text
corepack pnpm exec vitest run packages/auth/src/quota-service.test.ts
```

预期：因服务文件尚不存在而失败。

- [x] **Step 3: Implement the service**：在事务内读取/初始化桶；当 `resetAt <= now` 时新建对应身份窗口；调用 `evaluateQuota`；仅把事务内的下一状态写回；拒绝身份不匹配和空白桶键。不得接受客户端 `identity` URL、Cookie 或账号 ID 作为可信来源。
- [x] **Step 4: Run focused service and repository tests**：

```text
corepack pnpm exec vitest run packages/auth/src/quota-repository.test.ts packages/auth/src/quota-service.test.ts
corepack pnpm --filter @wild-force/auth typecheck
```

### Task 3: 工程合同同步与回归

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`

- [x] 记录 auth 配额仓储/服务的依赖方向、接口、原子事务和“未接正式运行时”边界。
- [x] 记录 focused 测试和完整聚合门槛的真实统计，避免把 provider-neutral 合同描述成生产限流。
- [x] 为合同守门增加路径、导出、10/50 数值、桶键信任边界和 No-Go 文案断言。

### Task 4: 聚合质量门槛

**Files:**
- No source changes expected.

- [x] 运行 `corepack pnpm verify`。
- [x] 运行 `git diff --check`。
- [x] 只有完整门槛和合同守门均通过后，才把本计划标记为完成；真实 Better Auth、PostgreSQL、Cookie 和生产限流仍保留 No-Go。

## Observed focused checks

- `corepack pnpm exec vitest run packages/auth/src/quota-repository.test.ts packages/auth/src/quota-service.test.ts` — 8/8 passed.
- `corepack pnpm exec vitest run packages/auth/src/policy.test.ts packages/auth/src/repository.test.ts packages/auth/src/service.test.ts packages/auth/src/quota-repository.test.ts packages/auth/src/quota-service.test.ts` — 26/26 passed.
- `corepack pnpm --filter @wild-force/auth typecheck` — passed.
- `corepack pnpm lint` — passed.
- `corepack pnpm verify` — passed: format, lint, typecheck, 253 unit tests, 141 integration tests, database checks, production No-Go, build, structure/prototype gates, and E2E (85 passed, 39 skipped by viewport conditions).
- `git diff --check` — passed.

## Known residuals

- 没有真实认证上下文时，服务不能安全地决定账号身份；正式 Route Handler 接线必须等待 Better Auth/Cookie/数据库授权和官方 API 核验。
- 内存 fake 不证明跨进程或跨实例并发；正式数据库适配器仍需事务/锁、限额事件审计和恢复演练。
- 本切片不产生费用、不创建外部资源、不写凭证，也不改变当前 `/api/chat` 浏览器合同。
