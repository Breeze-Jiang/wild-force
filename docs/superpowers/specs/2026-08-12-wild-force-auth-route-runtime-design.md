# 野性力量认证 Route Runtime 设计

## 状态与边界

- 状态：已实现并完成本地回归验证；默认开发环境无数据库或认证密钥时保持 `503 AUTH_UNAVAILABLE`。
- 目标：把已验证的 Better Auth 工厂、Cookie Session 和 PostgreSQL Drizzle runtime 接到同源 `/api/auth/[...all]`，为后续真实登录 UI 提供可信服务边界。
- 本切片不自动执行迁移、不创建 Cookie 给测试以外的用户、不发送邮件/短信、不连接正式云数据库、不启用生产环境。
- `DATABASE_URL`、`AUTH_SECRET` 和 `AUTH_BASE_URL` 均来自服务端环境；任何缺失或占位配置都失败闭合且不得进入日志。

## 请求流程

```text
同源 /api/auth/* -> auth runtime preflight -> Better Auth handler -> PostgreSQL Drizzle adapter
                                  \-> missing/invalid config -> 503 AUTH_UNAVAILABLE
```

- Better Auth handler 统一处理登录、注册、Session 读取和注销端点。
- 白名单解析只查询 `auth_allowlist` 的规范化 identifier；数据库未连接时不尝试降级为客户端授权。
- Route 只转发 `Request` 和 `Response`，不读取 URL identity 作为授权依据。

## 失败语义与验收

- 缺失数据库 URL、缺失/过短认证密钥、占位数据库 URL：返回 JSON `AUTH_UNAVAILABLE` 与 `503`，不创建 pool。
- 数据库或 Better Auth handler 异常：返回 `503 AUTH_UNAVAILABLE`，不泄漏连接串、密钥或 SQL 详情。
- 有效本地配置：handler 暴露 GET/POST/PATCH/PUT/DELETE，并保留 Better Auth Cookie Session 响应头。
- focused 测试验证配置拒绝、handler 方法映射和安全错误形状；localhost 数据库套件验证 Better Auth 注册、Cookie Session 读取、白名单拒绝、sign-out 和退出后的空 Session。

## 非目标

- 不把本地配置证据称为生产认证；不接真实邮箱/短信 OTP，不实现管理员后台和生产登录限流。
- 不把本地 Route 证据称为生产认证；登录/退出 UI 的渐进接线另有 2026-08-13 设计和浏览器验收，聊天历史、跨设备同步和生产持久化仍不在本切片。
