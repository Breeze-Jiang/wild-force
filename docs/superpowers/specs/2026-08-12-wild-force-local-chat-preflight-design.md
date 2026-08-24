# 野性力量本地聊天整链路预检设计

## 状态与目标

- 状态：方案 A 已批准。
- 目标：提供 `chat:preflight-local`，在不创建资源、不迁移数据、不输出秘密的前提下，验证本地 PostgreSQL、Better Auth 游客上下文、持久配额、正式 authority-core 快照和百炼流式回答能够由默认 `/api/chat` 串联。

## 安全边界

- 只允许 `APP_ENV=development`。
- 数据库只允许 `localhost` 或 `127.0.0.1`，数据库名必须为 `wild_force_adapter_test`，TLS 固定关闭，连接池最多 2。
- `AUTH_BASE_URL` 只允许 localhost/127.0.0.1 HTTP 地址。
- 必须显式配置 `CHAT_AUTH_QUOTA_ENABLED=true`、有效 `AUTH_SECRET`、`BAILIAN_API_KEY`、`https://dashscope.aliyuncs.com` 百炼端点和模型名。
- 不打印连接串、用户名、密码、认证密钥、模型密钥、Cookie、完整模型正文或供应商原始错误。
- 不执行 migration、知识投影、账号注册、云资源创建或部署。

## 数据流

```text
apps/web/.env.local
  -> 无网络配置校验
  -> 临时启动 localhost Next 开发服务器
  -> HTTP 调用默认 /api/chat POST
  -> 固定低风险问题 + 唯一 clientRequestId
  -> 本地 PostgreSQL 游客配额事务
  -> 正式 authority-core 快照
  -> 百炼流式模型
  -> 严格 NDJSON 事件校验
  -> 关闭共享数据库 runtime
```

## 成功与失败

- 成功必须观察到 `status`、至少一个 `delta` 和 `done`，并输出知识版本、模型版本和事件计数；不输出回答正文。
- 配置缺失或越界在启动 Next 进程前以退出码 2 停止，并列出安全配置项名称。
- Route 返回 429/503、流事件非法、回答错误、超时或缺少完成事件时以退出码 1 停止，仅输出稳定阶段码。
- 命令最多等待 60 秒；退出前始终终止临时 Next 进程，由进程退出关闭共享数据库连接。

## 验收

1. 缺少数据库/认证配置时不联网并准确报告缺项。
2. 非 localhost 数据库、错误数据库名、非本地认证基址和非开发环境在连接前拒绝。
3. 注入的成功响应能证明严格事件编排并输出脱敏摘要。
4. 输出不包含测试用密码、API Key、AUTH_SECRET、Cookie 或回答正文。
5. 只运行新命令的聚焦测试、类型/lint/合同守门和 `git diff --check`；不重复完整 E2E 或 Docker 数据库套件。
