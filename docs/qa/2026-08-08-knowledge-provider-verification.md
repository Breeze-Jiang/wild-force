# 知识库 PostgreSQL/Embedding 官方参数核验

## 核验信息

- 核验日期：2026-08-08（Asia/Shanghai）
- 核验方式：浏览器读取官方文档；未登录控制台、未调用 API、未创建云资源。
- 证据等级：以下“Confirmed”仅表示官方文档明确写出，不表示已购买、已开通或已完成网络实测。

## 腾讯云 TencentDB for PostgreSQL

### Confirmed

- [pgvector Vector Extension Usage Guide](https://intl.cloud.tencent.com/document/product/409/80360)（页面更新时间 2026-06-08）：TencentDB for PostgreSQL 预装 pgvector `0.8.x`。
- 同一页面明确支持 `vector`、`halfvec`、`sparsevec`；支持 HNSW 与 IVFFlat；支持 L2、cosine、inner product 和 L1 距离。
- 同一页面要求 PostgreSQL 实例版本 `12` 或更高，并要求创建数据库且拥有 `CREATE EXTENSION` 权限。
- 同一页面对文本/图像 Embedding 推荐 cosine distance（`<=>`），并将 HNSW 标为高性能、高召回的推荐索引；数据量小于 100 万行时推荐 HNSW。
- [Regions and AZs](https://intl.cloud.tencent.com/document/product/409/67590)（页面更新时间 2025-02-07）：北京地域标识为 `ap-beijing`，公共网络连接列表包含 Beijing；官方建议选择距离用户更近的地域以降低延迟。
- [Backup Principles and Solutions](https://intl.cloud.tencent.com/document/product/409/59364)：支持数据备份、手动备份和 WAL 增量备份，可配置自动备份并从备份恢复；自动备份一周内不能删除，手动备份默认一周后过期，删除 WAL 备份会影响时间点恢复。

### Unknown / No-Go

- 当前账号是否已开通北京地域 PostgreSQL、实际可购买版本、规格价格、连接数上限和备份费用尚未核验。
- `CREATE EXTENSION` 权限、具体 pgvector 扩展版本和实例版本必须在实际实例创建前再次从控制台或实例 SQL 复核。
- 江西网络到北京地域的真实延迟、丢包、API 往返和首字输出时间尚未实测。

## 阿里云百炼 `text-embedding-v4`

### Confirmed

- [模型列表](https://help.aliyun.com/zh/model-studio/models)：`text-embedding-v4` 在“华北2（北京）”提供，OpenAI 兼容端点为 `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/embeddings`。
- [同步接口 API 详情](https://help.aliyun.com/zh/model-studio/text-embedding-synchronous-api)（更新时间 2026-07-15）：支持维度 `2048、1536、1024（默认）、768、512、256、128、64`；单次最多 10 条文本，每条最多 8192 Token；默认输出格式为 float。
- 同一页面列出的价格为每千输入 Token `0.0005 元`，Batch 调用 `0.00025 元`；OpenAI 兼容与 DashScope 两种调用方式均提供北京端点。
- [限流](https://help.aliyun.com/zh/model-studio/rate-limit)（更新时间 2026-08-06）：北京地域 `text-embedding-v4` 为 1800 RPM、1,200,000 TPM；Batch API 调用不受该限流规则限制。
- [合规资质与隐私说明](https://help.aliyun.com/zh/model-studio/privacy-notice)（更新时间 2026-05-14）：官方声明不会将数据用于模型训练，传输数据采用 AES-256 加密；同时说明会存储模型与应用调用产生的数据，具体处理和保存条款以《阿里云百炼服务协议》为准。

### Unknown / No-Go

- 当前账号是否具备北京地域模型调用权限、实际 WorkspaceId、API Key、账户级配额和免费额度尚未核验。
- 服务协议中的具体保存期限、删除时限、跨境处理边界和企业合规责任尚未完成项目级评估。
- 生产环境仍不能据此宣称已接入模型或已完成江西网络实测。

## 当前决策

- 向量距离：`cosine` 已批准，依据 TencentDB 官方对文本/图像 Embedding 的推荐，并已写入迁移守门。
- 索引：HNSW 已批准，依据 TencentDB 官方对小于 100 万行数据的建议，并已写入迁移守门。
- 向量维度：`1536` 已由产品负责人确认，百炼 `text-embedding-v4` 官方支持该维度；已写入 `vector(1536)` schema/migration。选择 1536 是项目决策，不代表已执行真实迁移或产生 Embedding 费用。
- 运行时事实源：继续使用本地 `authority-core` JSON 快照；不得因为参数已查到就切换到真实数据库。
