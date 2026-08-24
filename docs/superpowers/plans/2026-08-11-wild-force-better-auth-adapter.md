# Better Auth 适配器切片计划

## 目标

在不接入生产数据库、短信、邮件或正式 Cookie 运行时的前提下，建立项目自有的 Better Auth 工厂适配器合同，并用官方内存适配器与一次性 localhost PostgreSQL/Drizzle 集成证明白名单注册、邮箱密码登录和 Cookie Session 解析行为。

## 范围

- 使用已锁定的 `better-auth@1.6.25`。
- 适配器通过注入 `BetterAuthOptions.database`、`baseURL`、`secret` 和白名单判断函数构建 Auth 实例。
- 通过 `databaseHooks.user.create.before` 拒绝非白名单邮箱。
- 启用邮箱密码登录；邮箱 OTP 发送仅保留注入回调，不发送真实邮件。
- Better Auth Session 采用 7 天无活动期限；项目可信上下文继续负责 30 天绝对期限。
- 合同测试使用 `better-auth/adapters/memory`；数据库测试使用项目自有 Drizzle runtime 与官方 `better-auth/adapters/drizzle`，仅允许固定 localhost 测试库，不进入正式 Web 运行时。

## 验收标准

1. 白名单邮箱注册返回 200，并设置 Better Auth Session Cookie。
2. 非白名单邮箱注册返回稳定 4xx，且内存数据库不产生用户记录。
3. 使用注册响应中的 Cookie 调用 `auth.api.getSession` 能解析同一用户和活动 Session。
4. 缺少 Cookie 或伪造 Cookie 解析失败，不降级成已认证账号。
5. 工厂不接受空 `baseURL`、空 `secret` 或空白名单函数输入。
6. 测试中所有 OTP 回调只记录到调用方内存，不联网。

## 已完成证据

- `packages/auth/src/better-auth-adapter.ts`：白名单 hook、邮箱密码、无网络 OTP 回调和 7 天 idle Session。
- `packages/auth/src/drizzle-adapter.ts`：官方 Drizzle `pg` adapter，`camelCase: false`、事务开启和项目 schema 映射。
- `packages/db/src/drizzle-runtime.ts`：项目自有 PostgreSQL Pool/Drizzle runtime 与 Better Auth schema 映射。
- `packages/db/src/schema.ts`、`packages/db/drizzle/0004_auth_tables.sql`：User/Session/Account/Verification/Allowlist 表与约束。
- `tests/database/better-auth-postgres.test.ts`：白名单注册 + Cookie Session、非白名单 400 且不写 User；与 migration suite 串行执行后 5/5 通过。

## 非目标

- 不创建 `/api/auth` Route Handler。
- 不连接正式 PostgreSQL/pgvector，不创建云资源；localhost 临时数据库只用于集成证据。
- 不接入真实邮箱、短信、Better Auth 浏览器客户端或部署 Cookie。

## 状态与后续切片

- [x] Better Auth memory adapter 合同与负向测试。
- [x] Better Auth PostgreSQL schema、0004 migration、Drizzle adapter 与 localhost 集成测试。
- [x] Cookie Session → TrustedAuthContext → ChatQuotaBoundary 的 provider-neutral `/api/chat` Route Handler 工厂接线；不得读取 URL identity 或请求体账号字段。默认 `POST` 仍不启用 gate，正式认证/持久化接入继续 No-Go。
- [ ] 正式 Cookie、云端数据库、真实邮件/短信、跨设备历史与生产接入（继续 No-Go，需单独授权与回滚证据）。
