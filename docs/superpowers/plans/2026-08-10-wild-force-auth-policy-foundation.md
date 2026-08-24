# Wild Force Auth Policy Foundation

## Goal

在不接入真实 Better Auth、数据库、短信、邮件或 Cookie 的前提下，先把账号系统最容易返工的业务规则固化为可测试的项目自有策略：白名单判定、会话生命周期和游客/登录用户限额幂等。

## Scope and non-goals

- 实现 `packages/auth/src/policy.ts` 的纯函数，以及 `packages/auth/src/repository.ts` 的 provider-neutral repository 合同和内存 fake。
- 允许邮箱与中国大陆手机号输入规范化；非白名单或格式错误必须区分返回。
- 会话按已批准的 7 天无活动、30 天绝对时限判定；撤销、未来时间戳和非法策略失败闭合。
- 游客每小时、登录用户每日的窗口由调用方提供；相同幂等键只计一次，并返回恢复时间。
- 配额评估返回不可变 `nextWindow`，调用方必须持久化该状态后再接受下一次请求；空白幂等键、非法窗口和不可能的已见键集合失败闭合。
- 不创建账号、Session、验证码或配额表，不连接 PostgreSQL，不调用 Better Auth，不读写浏览器持久化，不改变当前 `/login` 演示。
- Repository 读取缺失返回 `null`；重复、格式错误、未知变更和时间倒退抛 `AuthRepositoryError`；fake 返回防御性副本，不能泄漏可变存储。

## Acceptance evidence

- `corepack pnpm exec vitest run packages/auth/src/policy.test.ts packages/auth/src/repository.test.ts`
- `corepack pnpm --filter @wild-force/auth typecheck`
- `corepack pnpm verify && git diff --check`

## Status

- [x] Allowlist, session and quota policy contracts/tests
- [x] Account, Session and Allowlist repository contracts with in-memory fake
- [x] Corrected quota state-transition test ordering so defensive-window mutation is asserted after blocked evaluation
- [x] Added provider-neutral `withTransaction` commit, rollback and outside-write conflict contract with focused tests
- [x] Added provider-neutral auth service orchestration for allowlisted account provisioning and active-session resolution
- [ ] Better Auth adapter (requires separate approval of credentials, database, privacy, rate limits and rollback)
- [ ] Runtime account/session persistence (No-Go until external access readiness is approved)

## Follow-up gate

`verify:production-access` now mechanically keeps unapproved production access No-Go without opening connections or printing credentials. This is a release guard, not a Better Auth implementation; external account, privacy, rate-limit and rollback approval remains required before the adapter slice can begin.
