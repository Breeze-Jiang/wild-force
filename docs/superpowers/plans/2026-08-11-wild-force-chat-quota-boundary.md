# Wild Force Chat Quota Boundary

## Goal

把已完成的可信认证上下文和服务端配额合同连接成一个 Route Handler 可复用的项目自有边界，确保请求体、URL `identity` 和客户端状态不能改变配额身份。

## Scope

- 新增 `packages/auth/src/chat-quota-boundary.ts`。
- 只从 `TrustedAuthContext.kind` 和 `TrustedAuthContext.bucketId` 映射到 `QuotaService.consume`。
- 对运行时传入的上下文和客户端请求键做最小严格校验。
- 通过可注入的 Route Handler 工厂接入 `/api/chat`，但默认 `POST` 不启用 gate；不创建生产 Cookie、数据库记录或跨设备配额，也不改变浏览器演示配额。

## Tasks

- [x] 先写失败测试，覆盖 guest/account 映射、幂等键转发和非法上下文失败闭合。
- [x] 实现窄边界函数和稳定错误合同。
- [x] 导出模块并同步架构、状态和合同守门。
- [x] 运行 focused 测试、类型、lint、项目合同、完整 verify 和 diff 检查；本轮新增 Route Handler 工厂后需再次复跑聚合门。
- [x] 在 gate 构造期校验 Better Auth Session Reader 与 QuotaService，避免把错误依赖延迟到首个真实请求。
- [x] 负向验证配额存储故障统一失败闭合为 `503 AUTH_UNAVAILABLE`，且不加载知识库或模型。

## No-Go

正式 Cookie、PostgreSQL 持久配额、跨设备限额、生产审计和默认 `/api/chat` gate 启用仍需单独授权与迁移/回滚证据。

## Observed checks

- `corepack pnpm exec vitest run packages/auth/src/chat-quota-boundary.test.ts` — 3/3 passed.
- `corepack pnpm --filter @wild-force/auth typecheck` — passed.
- `corepack pnpm lint` — passed.
- `node scripts/verify-project-contracts.mjs` — passed.
- `corepack pnpm verify` — passed after this slice: 273 unit tests, 144 integration tests, 85 E2E passed and 39 skipped by viewport conditions.
- `git diff --check` — passed.

## Route Handler 工厂后续证据

- `createLiveChatPostHandler` 已支持注入 `ChatAuthQuotaGate`；gate 阻止时返回 `429 QUOTA_EXCEEDED` 与 `Retry-After`，认证异常返回 `503 AUTH_UNAVAILABLE`，且不会加载知识库或模型。
- 默认 `POST` 保持无 gate 的本地/测试 seam，正式 Cookie、持久配额和生产 Route Handler 接入仍为 No-Go。
- `corepack pnpm exec vitest run packages/auth/src/chat-auth-quota.test.ts` — 4/4 passed，包含构造期依赖校验。
- `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/live-chat-route.test.ts` — 6/6 passed，包含配额存储故障短路。
