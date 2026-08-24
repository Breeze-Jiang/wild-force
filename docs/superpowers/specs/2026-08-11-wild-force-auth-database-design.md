# 野性力量认证 PostgreSQL 数据库设计

## 状态与边界

- 状态：本地 schema/migration 实施切片；不连接正式云数据库、不创建云资源、不保存生产凭证。
- Better Auth 版本固定为 `1.6.25`，使用官方 Drizzle adapter 的 PostgreSQL 模式。
- 本设计只覆盖 Better Auth 的 User/Session/Account/Verification 表和项目白名单表；聊天历史、反馈、配额和知识库属于独立数据域。
- 正式应用在本切片结束前仍使用本地模拟登录；数据库适配器只允许在显式 localhost 集成测试中运行。

## 表与约束

### Better Auth 核心表

表名与 Better Auth 默认模型保持一致，逻辑字段使用 camelCase，物理列使用项目统一的 snake_case：

- `user`：`id`、`name`、`email`、`email_verified`、`image`、`created_at`、`updated_at`；邮箱唯一。
- `session`：`id`、`expires_at`、`token`、`created_at`、`updated_at`、`ip_address`、`user_agent`、`user_id`；Token 唯一，User 外键级联删除。
- `account`：`id`、`account_id`、`provider_id`、`user_id`、密码及 OAuth token 字段、创建/更新时间；`(provider_id, account_id)` 唯一，User 外键级联删除。
- `verification`：`id`、`identifier`、`value`、`expires_at`、创建/更新时间；`(identifier, value)` 唯一，并为过期查询建立索引。

### 项目白名单表

`auth_allowlist` 保存规范化后的邮箱或中国大陆手机号：

- `id` 稳定文本主键；
- `normalized_identifier` 唯一；
- `channel` 仅允许 `email|phone`；
- `status` 仅允许 `active|revoked`；
- `added_by`、`created_at`、`updated_at`。

密码、验证码和原始 Session Cookie 不写入白名单表或日志。Better Auth 的 Session Token 由其适配器管理；项目可信上下文只接收服务端生成的 token 摘要。

## 迁移与失败语义

1. 新迁移只新增认证表、索引和约束，不修改知识快照或现有 JSON 文件。
2. 迁移由 provider-neutral migrator 执行，每个迁移独立事务；SQL 或 journal 写入失败必须回滚。
3. 重复执行跳过相同 checksum；checksum 漂移、历史缺口、非 localhost 集成 URL 在连接/写入前失败。
4. 认证表缺失、连接失败或事务失败时，未来 Route Handler 返回明确服务不可用，不降级成已认证账号或无依据模型调用。
5. 白名单查询只返回是否允许及规范化标识，不返回内部审核字段。

## 验收标准

- `db:check` 能识别五张认证/白名单表、主键、唯一键、外键和 CHECK 约束。
- Drizzle schema 测试能读取稳定表名和关键列类型。
- 本地 pgvector 集成测试可执行认证迁移、重复重跑、失败回滚，并验证 User → Session/Account 外键级联约束和白名单唯一性。
- 不接入正式 Next.js Route Handler、真实 Cookie、邮件/短信或云端数据库。
