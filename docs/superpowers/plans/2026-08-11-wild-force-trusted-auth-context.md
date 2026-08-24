# Wild Force Trusted Auth Context Contract

> **Goal:** 在真实 Better Auth、Cookie 和数据库接入前，固化 `/api/chat` 可复用的可信认证上下文边界，避免把 URL `identity`、请求体账号字段或客户端自报状态当成授权依据。

## Scope

- `packages/auth/src/trusted-context.ts` 只接受服务端适配器已经读取的 token 摘要、游客桶键和时间。
- 活跃 session 映射为带 `accountId`、`sessionId` 和稳定账号桶键的 account context。
- 缺失、无效、过期或撤销 session 失败闭合为 guest context；不升级为 account。
- 空白桶键、非法时间和适配器返回的非法账号桶键抛出稳定错误。
- 不读取 Cookie、URL、请求体，不创建 Cookie/数据库记录，不调用外部服务。

## Tasks

- [x] 写 resolver 合同与失败测试。
- [x] 实现最小 resolver 与账号桶键注入点。
- [x] 导出模块并同步 ARCHITECTURE、PROJECT_STATUS、项目合同守门。
- [x] 运行 focused auth tests、类型检查、lint、合同守门和 `git diff --check`。

## Non-goals / No-Go

Better Auth adapter、Cookie Session 解析、PostgreSQL 持久化、跨设备游客识别、生产限流和 `/api/chat` 接线均留待单独授权切片。

## Observed checks

- `corepack pnpm exec vitest run packages/auth/src/trusted-context.test.ts` — 5/5 passed.
- `corepack pnpm exec vitest run packages/auth/src/policy.test.ts packages/auth/src/repository.test.ts packages/auth/src/service.test.ts packages/auth/src/quota-repository.test.ts packages/auth/src/quota-service.test.ts packages/auth/src/trusted-context.test.ts` — 31/31 passed.
- `corepack pnpm --filter @wild-force/auth typecheck` — passed.
- `corepack pnpm lint` — passed.
- `node scripts/verify-project-contracts.mjs` — passed.
- `git diff --check` — passed.
