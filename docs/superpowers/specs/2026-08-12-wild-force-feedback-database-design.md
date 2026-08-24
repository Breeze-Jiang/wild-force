# 野性力量持久反馈 PostgreSQL Adapter 设计

## 状态与边界

- 状态：提议的本地 adapter 设计；本切片只验证一次性 localhost PostgreSQL/pgvector，不连接正式云数据库、不创建云资源、不保存生产凭证。
- 目标：将现有 `FeedbackRepositories` 合同落到可回滚、可账号隔离、可审计的 PostgreSQL adapter。
- 本切片不接入真实 Better Auth Cookie、正式 `/api/chat`、外部反馈上传、审核后台、邮件/短信或生产部署。
- `accountId` 必须来自服务端可信认证上下文；adapter 不读取 URL、请求体身份或 Cookie。

## 数据模型

### `feedback_submissions`

- 主键 `feedback_id`；外键 `account_id` 到 `user.id`，用户删除时级联。
- 保存严格 `FeedbackSubmission` 的结构化字段：问题、回答、投票、原因、补充说明、来源 JSON、模型/知识版本、用途确认和提交时间。
- `sources` 使用 `jsonb`，读取时重新通过 Zod 合同校验；数据库约束限制投票值、长度和非空字段。

### `feedback_audits`

- 主键 `audit_id`；唯一外键 `feedback_id`，保存 `submitted` 动作、账号和发生时间。
- 反馈与审计必须在同一个事务中提交；任一写入失败都不得残留另一侧记录。

## Adapter 与事务

新增 `@wild-force/feedback/postgres-repository`，只依赖结构化 `PostgresFeedbackPool`/`PostgresFeedbackClient` 接口。

- `withTransaction` 使用 `BEGIN/COMMIT/ROLLBACK`，并在写入反馈前执行按反馈 ID 的 advisory transaction lock。
- `findByIdForAccount` 只按数据库中的 `account_id` 过滤，不接受客户端自报身份。
- 读取的 JSON、时间和枚举字段必须经过严格合同校验；损坏行失败闭合，不返回部分反馈。
- 数据库约束、连接、提交、回滚和 SQL 失败映射为稳定 adapter 错误；审计失败不得残留反馈记录。

## 验收证据

1. Drizzle schema 与 `0007_feedback.sql` 结构测试确认表、外键、唯一约束和 CHECK 约束。
2. adapter 单元测试确认参数化 SQL、账号过滤、行映射、事务提交/回滚和损坏 JSON 失败闭合。
3. localhost 集成测试确认创建/读取、账号隔离、重复反馈拒绝、审计原子性和用户删除级联。
4. `corepack pnpm verify`、`corepack pnpm test:database:integration` 和 `git diff --check` 通过后，更新架构、状态和项目合同守门。

## 非目标

- 不创建正式 Cookie、云数据库、审核后台、跨设备同步、反馈分析任务或生产监控。
- 不改变现有浏览器 wire contract、游客内存边界或默认 `/api/chat` gate。
