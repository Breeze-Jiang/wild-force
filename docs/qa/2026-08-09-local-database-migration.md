# 野性力量本地 PostgreSQL/pgvector 迁移验收

## 范围

- 日期：2026-08-09（Asia/Shanghai）
- 环境：Docker Desktop Linux engine，`pgvector/pgvector:pg16`
- 数据库：临时 `wild_force` 数据库；只使用本地测试账号和临时容器
- 不包含：腾讯云资源、百炼 API、项目凭证、生产数据或用户数据

## 执行结果

按顺序执行以下迁移并均退出 0：

1. `packages/db/drizzle/0000_last_sumo.sql`
2. `packages/db/drizzle/0001_salty_queen_noir.sql`
3. `packages/db/drizzle/0002_misty_iceman.sql`

数据库实际查询结果：

```text
vector_extension=1
knowledge_tables=13
embedding_type=vector(1536)
embedding_pk=1
embedding_unique_indexes=2
hnsw_index=1
dimensions_constraint=1
distance_constraint=1
```

## 方案一复核

同日使用全新临时容器 `wild-force-pgvector-verify-20260809` 重跑三份 migration，镜像摘要为 `sha256:a36250871de0833b8757561c72f2477ef1ddd1101afa4e617fb552e0de514c6b`，三份 SQL 均退出 0。额外事务测试确认：

- 写入 `vector(1536)` 成功，`vector_dims=1536`，自身 cosine 距离为 `0`；
- `dimensions != 1536` 和 `distance_metric != cosine` 均被 CHECK 约束拒绝；
- 测试事务回滚后，临时向量记录数为 `0`。

测试完成后已删除该临时容器及本次下载的 `pgvector/pgvector:pg16` 镜像；未保留数据库卷或测试凭证。

## 本地 `pg` 适配器集成验证

- 驱动：批准的 `pg 8.22.0`；类型合同为 `@types/pg 8.21.0`；
- 边界：测试只接受 `localhost` 或 `127.0.0.1`，数据库名必须精确为 `wild_force_adapter_test`；
- 命令：`corepack pnpm test:database:integration`，通过显式临时环境变量提供本地连接，凭证不写入仓库或验收记录；
- 结果：`tests/database/pg-migration-driver.test.ts` 1/1 通过；三份真实 migration 写入 journal，故障探针 migration 的建表和 journal 写入同时回滚，随后重跑三份 migration 全部进入 `skipped`；
- 向量断言：`vector` 扩展为 1，字段类型为 `vector(1536)`，cosine HNSW 索引为 1；
- 清理：临时容器 `wild-force-pg-adapter-20260809` 和本次下载镜像已删除，没有保留数据库卷或测试凭证。

## 缺陷与修复

首次执行第一份迁移时，PostgreSQL 报告来源外键缺少唯一约束。根因是 `stableId` 仅声明 `NOT NULL`，没有声明主键。修复内容：

- `packages/db/src/schema.ts` 的 `stableId` 改为 `primaryKey().notNull()`；
- 初始 migration 为所有稳定 ID 增加主键；
- `0002_misty_iceman.sql` 保留为幂等主键补偿迁移，兼容已生成的 Drizzle 迁移历史；
- `scripts/verify-database-schema.mjs` 增加稳定 ID 主键守门。

修复后在干净容器中重新执行三份迁移成功。

## 清理

验收结束后删除临时数据库容器和 pgvector 镜像；不保留本地数据库卷或测试凭证。

## 后续人工任务

正式 PostgreSQL 实例、账号权限、连接白名单、备份恢复、成本上限、生产凭证和应用运行时数据库接入仍需单独批准和验证；本地 `pg` 迁移适配器仅用于上述受控测试。

## authority-core 投影补充验证

同日在新的固定本地测试库 `wild_force_adapter_test` 中执行四份 migration（包含 `0003_expand_knowledge_record_ids.sql`），并运行 `tests/database/pg-migration-driver.test.ts`：2/2 通过。

- 从 `content/knowledge/published/2026-08-07.1/snapshot.json` 投影并幂等重跑；计数为 sources 25、content items 25、claims 13、evidence relations 37、reviews 39；
- 读回后合同校验、记录顺序、审核目标顺序、原始时间字符串和 `sha256:c93f9f86dc5a52787f39221dc81f59902f3ce80ed2995fd5c53461c92effce08` 指纹均与 JSON 快照一致；
- `createPostgresAuthorityCoreKnowledgeStore` 的只读检索命中训练频率结论；篡改同版本指纹后，重新投影拒绝覆盖且读回失败闭合；
- `0003` 同时扩展知识记录 ID 上限到 255，并保存审核目标 ordinal 与原始 occurredAt 文本，以满足现有合同的长 ID 和指纹稳定性；
- `corepack pnpm knowledge:project-local --version 2026-08-07.1` 已在同一固定本地测试库中成功运行，输出仅包含 `status`、`mode`、快照版本和五类记录计数，不包含连接串或凭证；远程 URL、未知参数和非法版本均在连接前拒绝；
- 测试完成后已删除临时容器和本次下载的 pgvector 镜像，未保留数据库卷或测试凭证。

## 2026-08-10 干净环境复验

- 重新下载 `pgvector/pgvector:pg16`，镜像摘要仍为 `sha256:a36250871de0833b8757561c72f2477ef1ddd1101afa4e617fb552e0de514c6b`；
- 使用全新临时容器 `wild-force-pg-adapter-20260810`，仅绑定 `127.0.0.1:55432`，数据库名为固定测试库 `wild_force_adapter_test`；
- 通过进程级临时环境变量运行 `corepack pnpm test:database:integration`，`tests/database/pg-migration-driver.test.ts` 2/2 通过；
- 本次再次验证四份 migration、失败事务回滚、幂等重跑、`vector(1536)`/cosine HNSW、authority-core 25/25/13/37/39 投影读回、`knowledge:project-local` 受控输出和同版本指纹变化拒绝；
- 验证后已删除精确命名的临时容器和本次下载镜像，复查无残留容器或镜像；未创建命名卷，未把临时凭证写入仓库。
