# 野性力量持久配额 PostgreSQL 设计

## 状态与边界

- 状态：已批准的本地 adapter 设计；本切片只验证一次性 localhost PostgreSQL/pgvector，不连接正式云数据库、不创建云资源、不保存生产凭证。
- 配额属于独立数据域，不修改 Better Auth User/Session/Account/Verification 表的语义。
- 默认游客每小时 10 次，账号每天 50 次；同一 `clientRequestId` 在当前窗口只计一次。
- 默认 `/api/chat` 仍不启用数据库 gate；本切片只提供 provider-neutral PostgreSQL adapter 和显式 localhost 集成证据。

## 目标

将现有 `QuotaRepository` 合同落到可并发使用的 PostgreSQL adapter，保持现有 `QuotaService` 输入/输出不变，并证明窗口恢复、幂等键、身份错配、事务回滚和并发最后一个名额的失败语义。

## 数据模型

### `auth_quota_buckets`

| 列 | 类型 | 约束 |
|---|---|---|
| `bucket_id` | `text` | 主键，非空且不得是空白 |
| `identity` | `text` | `guest` 或 `account` |
| `quota_limit` | `integer` | 大于 0 |
| `used` | `integer` | 大于等于 0 且不超过 `quota_limit` |
| `reset_at` | `timestamptz` | 必须晚于 `updated_at` |
| `updated_at` | `timestamptz` | 非空 |

### `auth_quota_idempotency_keys`

| 列 | 类型 | 约束 |
|---|---|---|
| `bucket_id` | `text` | 与桶表外键级联删除 |
| `idempotency_key` | `text` | 非空、不得是空白 |

主键为 `("bucket_id", "idempotency_key")`。幂等键单独规范化存储，避免 JSONB 重写和重复键无法约束的问题。

## Adapter 与事务

新增 `@wild-force/auth/postgres-quota-repository`，只依赖一个项目自有的结构化 PostgreSQL 接口：

```ts
export type PostgresQuotaPool = {
  query(sql: string, values?: readonly unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
  connect(): Promise<{
    query(sql: string, values?: readonly unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
    release(): void;
  }>;
};

export function createPostgresQuotaRepository(pool: PostgresQuotaPool): QuotaRepository;
```

- `withTransaction` 使用 `BEGIN/COMMIT/ROLLBACK`，所有桶操作在同一 client 上完成。
- 事务第一次访问桶时执行 `pg_advisory_xact_lock(hashtextextended($1, 0))`，即使桶尚不存在也能串行化首次创建。
- 事务内 `find` 使用 `FOR UPDATE`，读取桶行及其幂等键；`upsert` 在同一事务内替换当前窗口的幂等键集合。
- 直接 `find`/`upsert` 调用自动包裹独立事务，不允许半写入。
- 数据库返回的记录在进入项目合同前必须进行严格类型、时间、计数和幂等键校验；损坏记录失败闭合。

## 失败语义

- 连接、BEGIN、COMMIT、ROLLBACK 或 SQL 失败：向调用方抛出稳定的 `PostgresQuotaRepositoryError`，不返回部分结果。
- 事务回调失败：回滚桶和幂等键写入。
- 数据库唯一键/外键/CHECK 失败：映射为 `invalid-record` 或 `transaction-failed`，不吞掉错误。
- 身份与桶已有身份不一致：保持 `QuotaService` 的 `bucket-mismatch` 语义；adapter 不静默覆盖身份。
- 并发消费：同一桶的事务锁保证 `evaluateQuota` 只让一个请求占用最后名额，另一个读取到更新后的窗口并返回 blocked。
- 该 adapter 不读取 URL `identity`、请求体账号字段、Cookie 或原始 Session Token。

## 验收证据

1. schema 单元测试确认两张表、主键、外键和 CHECK 约束。
2. adapter 单元测试确认参数化 SQL、事务提交/回滚、记录映射和损坏行失败闭合。
3. localhost pgvector 集成测试确认迁移幂等、失败回滚、幂等键唯一性、窗口恢复、身份错配、并发最后名额和 User 删除不影响独立配额桶。
4. `corepack pnpm verify`、`corepack pnpm test:database:integration` 和 `git diff --check` 通过后，更新 `ARCHITECTURE.md`、`PROJECT_STATUS.md`、`verify-project-contracts.mjs`。

## 非目标

- 不接入正式 Route Handler、Better Auth Cookie、云数据库、跨设备生产限流、管理员配额调整、配额审计报表或部署。
- 不改变浏览器演示配额和现有 `/api/chat` wire contract。
