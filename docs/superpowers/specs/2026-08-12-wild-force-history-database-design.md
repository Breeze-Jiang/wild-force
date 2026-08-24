# 野性力量账号历史 PostgreSQL Adapter 设计

## 状态与边界

- 状态：已批准的本地 adapter 设计；本切片只验证一次性 localhost PostgreSQL/pgvector，不连接正式云数据库、不创建云资源、不保存生产凭证。
- 目标：将现有 `ConversationHistoryRepository` 合同落到可回滚、可并发、可账号隔离的 PostgreSQL adapter。
- 本切片不接入真实 Better Auth Cookie、正式 `/api/chat`、云端历史、跨设备 API、邮件/短信或生产部署。
- 账号历史的 `accountId` 必须来自服务端可信认证上下文；adapter 不读取 URL、请求体身份或 Cookie。

## 数据模型

### `history_conversations`

| 列 | 类型 | 约束 |
|---|---|---|
| `conversation_id` | `text` | 主键，符合项目会话 ID 合同 |
| `account_id` | `text` | 非空，外键到 `user.id`，用户删除时级联 |
| `title` | `text` | 去除首尾空白后 1–200 字符 |
| `status` | `text` | `active` 或 `deleted` |
| `created_at` / `updated_at` | `timestamptz` | 非空，更新时间不得早于创建时间 |
| `deleted_at` | `timestamptz` | 活动会话为空；删除会话时必须等于 `updated_at` |

### `history_turns`

| 列 | 类型 | 约束 |
|---|---|---|
| `conversation_id` | `text` | 外键到会话，级联删除 |
| `turn_id` | `text` | 会话内主键部分，符合轮次 ID 合同 |
| `ordinal` | `integer` | 会话内唯一，范围 0–99，保证读取顺序 |
| `question` / `answer` | `text` | 对应严格历史合同长度 |
| `citations` | `jsonb` | 非空数组，读取时重新通过 Zod 合同校验 |
| `outcome` | `text` | 四种已批准回答结果之一 |
| `metadata` | `jsonb` | 可空，存在时通过回答元数据合同校验 |
| `created_at` | `timestamptz` | 非空，必须位于会话生命周期内 |

## Adapter 与事务

新增 `@wild-force/history/postgres-repository`，只依赖结构化 `PostgresHistoryPool`/`PostgresHistoryClient` 接口。

- `withTransaction` 使用 `BEGIN/COMMIT/ROLLBACK`。
- 事务访问会话前执行 `pg_advisory_xact_lock(hashtextextended($1, 0))`，保证同一会话的追加、重命名和删除不会丢更新。
- `appendTurn` 在锁内读取当前最大 ordinal 与会话更新时间，再插入轮次并更新会话。
- `findByIdForAccount`、`listByAccount` 只按数据库中的 `account_id` 过滤，不接受客户端自报身份。
- 读取的 JSON、时间和枚举字段必须经过严格合同校验；损坏行失败闭合，不返回部分历史。
- 数据库约束、连接、提交、回滚和 SQL 失败映射为稳定 adapter 错误；事务回调失败不得残留会话或轮次。

## 验收证据

1. Drizzle schema 与 `0006_history.sql` 结构测试确认表、复合主键、外键、级联和 CHECK 约束。
2. adapter 单元测试确认参数化 SQL、账号过滤、行映射、事务提交/回滚和损坏 JSON 失败闭合。
3. localhost 集成测试确认创建/读取/重命名/追加/删除、账号隔离、重复轮次拒绝、事务回滚、用户删除级联和同会话并发追加不丢失。
4. `corepack pnpm verify`、`corepack pnpm test:database:integration` 和 `git diff --check` 通过后，更新架构、状态和项目合同守门。

## 非目标

- 不创建正式 Cookie、云数据库、跨设备同步、历史清除任务或生产监控。
- 不改变现有浏览器 wire contract、游客内存边界或默认 `/api/chat` gate。
