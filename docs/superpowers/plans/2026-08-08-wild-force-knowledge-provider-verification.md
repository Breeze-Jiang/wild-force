# 野性力量知识库服务参数核验计划

## 目标

在启用真实 PostgreSQL、pgvector 或 Embedding 之前，核验腾讯云北京地域与阿里云百炼北京地域的官方能力、版本、价格、配额、数据处理边界和备份恢复条件。核验只产生可审计文档，不创建云资源、不写入凭证、不产生模型费用。

## 当前状态

官方文档核验已完成，证据与 Unknown/No-Go 项记录在 `docs/qa/2026-08-08-knowledge-provider-verification.md`；用户已确认使用 1536 维 Embedding，并于 2026-08-09 批准方案一的临时本地 pgvector 验证。项目自有 `pg 8.22.0` 迁移驱动、authority-core 投影/读回适配器、`knowledge:project-local` 受控命令及 Docker 集成测试已通过，并于 2026-08-10 在全新临时容器中复验 2/2 通过后完成清理；正式账号权限、实际价格/配额、服务协议数据处理边界、备份恢复和网络实测仍待批准或实测。

## 当前证据边界

- `packages/db/src/schema.ts` 与四份 SQL migration 已完成关系结构、`vector(1536)` 字段、知识 ID/审核顺序兼容和迁移守门；四份迁移已在临时本地容器执行通过。
- `packages/db/src/runtime.ts` 已完成无连接的配置/预检适配器；它只校验 PostgreSQL URL、TLS 模式和连接池上限，不持有运行时连接。
- `packages/db/src/migrator.ts` 与 `packages/db/src/migrator.test.ts` 已完成 provider-neutral 迁移执行器和 fake-driver 测试；执行器按严格 ID 顺序校验、比较 SQL SHA-256、跳过已应用前缀，并把每个待执行迁移与 journal 记录放在同一事务回调中。
- `packages/db/src/pg-driver.ts`、`packages/db/src/pg-driver.test.ts`、`packages/knowledge/src/postgres-store.ts` 与 `tests/database/pg-migration-driver.test.ts` 已完成 `pg 8.22.0` journal/事务适配、authority-core 投影/读回和受控 localhost 数据库集成测试；失败 migration 的表和 journal 写入会一起回滚，已完成迁移会在重跑时跳过，同版本指纹变化会拒绝覆盖。
- 当前正式应用仍读取本地 `authority-core` JSON 快照；没有正式数据库连接、运行时数据库读取或 Embedding 回填。PostgreSQL store 只用于明确授权的 localhost 验证。
- `text-embedding-v4` 的 1536 维输出已获官方文档与产品负责人确认；账号权限、距离/索引运行参数、北京配额、价格和隐私边界仍保持接入前 No-Go。

## 核验步骤

1. 从腾讯云 PostgreSQL 官方文档确认北京地域可用版本、连接方式、备份/恢复能力和 `pgvector` 扩展版本；记录页面标题、URL、核验日期和原文依据。
2. 从百炼官方模型文档确认 `text-embedding-v4` 的北京地域、输出维度、批量接口、价格、配额、数据处理和隐私条款；没有官方证据的字段保持 Unknown。
3. 依据已确认维度和距离度量，维护 `knowledge_embeddings` 的 `vector(1536)`、cosine 和 HNSW 迁移；不得在未获外部授权前执行真实迁移、创建资源或回填。
4. 补充一份决策记录，明确剩余 Go/No-Go、证据链接、成本上限、失败回退和需要产品负责人批准的外部动作；当前记录见 `docs/qa/2026-08-10-production-access-readiness.md`。

## 验收标准

- 核验记录能逐项回答地域、版本、扩展、维度、距离、价格、配额、隐私、备份和恢复问题。
- 未获得凭证或费用授权时，不执行真实 API 调用、云数据库连接、云资源创建或 Embedding 回填；已批准的 localhost 临时数据库测试除外。
- 只有账号权限、实际成本/配额、隐私边界、备份恢复和迁移窗口均 Confirmed 且得到批准后，才允许把现有驱动接入正式运行时并执行云端迁移。
- 当前可继续的无外部状态工作：维护 provider-neutral 迁移合同、本地 `pg` 驱动、authority-core 投影/读回适配器、fake-driver 与显式 localhost 集成测试；正式数据库调用不得在缺少凭证和批准实例时执行。
- `corepack pnpm db:check`、`corepack pnpm verify` 和 `git diff --check` 持续通过。
