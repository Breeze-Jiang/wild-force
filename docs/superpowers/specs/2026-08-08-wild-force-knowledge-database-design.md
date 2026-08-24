# 野性力量知识库 PostgreSQL/pgvector 数据库设计

## 状态与边界

- 状态：已形成实施合同；已生成关系 schema 与四个 SQL migration（含批准的 `vector(1536)` Embedding 表和知识记录 ID/审核顺序兼容迁移），并实现 provider-neutral 迁移执行器、项目自有 `pg 8.22.0` 驱动、authority-core 投影/读回适配器、fake-driver 测试和受控本地 pgvector 集成测试；尚未连接正式数据库、创建云资源、配置生产凭证或把数据库设为运行时事实源。
- 产品行为仍以 `PRD.md` 为准，模块边界以 `ARCHITECTURE.md` 为准，当前可执行事实以 `PROJECT_STATUS.md` 为准。
- 本设计只覆盖知识库、审核、发布快照、检索切片和向量派生数据；用户账号、聊天历史、反馈和任务队列另行设计。
- 当前本地版本化 JSON 快照仍是事实源；数据库是未来正式运行环境中的规范化投影。
- 向量字段已按官方能力核验并经产品负责人批准：Embedding 维度 `1536`、cosine 距离、HNSW 索引；真实账号、价格/配额、隐私边界和运行时接入仍保持 `Unknown / No-Go`。

## 设计目标

把现有 `authority-core` 知识合同安全地迁移为可审计的关系数据，并为关键词 + 向量混合 RAG 提供稳定的查询边界：

1. 每条回答证据都能追溯到来源、内容片段、结论和审核记录。
2. 候选、拒绝、退休和未发布内容不能被运行时检索读取。
3. 新版本发布采用不可变快照和原子活动指针，失败时继续使用上一版本。
4. 向量是可重建的派生数据，不改变知识事实、审核状态或来源指纹。
5. 删除、回滚、重建 Embedding 和重复任务都具备幂等语义。

## 已确认与待确认

### 已确认

- 知识合同字段：`SourceRecord`、`ContentItem`、`KnowledgeClaim`、`EvidenceRelation`、`ReviewRecord`、`SnapshotManifest`，见 `packages/contracts/src/knowledge.ts`。
- 正式技术栈：PostgreSQL、Drizzle ORM、Drizzle Kit、`pg`，北京地域，见 `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`。
- 运行时只消费发布快照；实时检索不能自动写入正式知识库。
- 混合检索接口已经存在，但当前没有真实向量提供者，运行时使用明确的关键词回退。
- 腾讯云官方文档确认 TencentDB for PostgreSQL 预装 pgvector `0.8.x`，实例版本要求为 PostgreSQL `12+`，支持 HNSW/IVFFlat；北京地域标识为 `ap-beijing`。
- 百炼官方文档确认 `text-embedding-v4` 提供北京端点，支持 `2048/1536/1024/768/512/256/128/64` 维度（默认 `1024`），项目已批准使用 `1536`；价格和限流记录见 `docs/qa/2026-08-08-knowledge-provider-verification.md`。

### 待确认

- 当前账号是否能创建北京地域 PostgreSQL、实例实际版本、`CREATE EXTENSION` 权限、规格价格和连接池上限；
- 当前百炼账号的 WorkspaceId、API Key、实际配额、免费额度以及服务协议中的保存/删除和跨境处理边界；
- 真实迁移窗口、账号权限、实际价格/配额、隐私边界和备份恢复演练；`1536`、cosine + HNSW 已批准并写入 schema/migration，但尚未执行。
- 正式环境的备份、恢复演练、连接池上限和迁移窗口。

## 规范化表设计

以下表使用 UUID 或稳定 slug 作为主键；时间统一 UTC；所有表包含 `created_at`，需要修改的表额外包含 `updated_at`。表名为 Proposed，字段语义必须与现有合同一致。

### `knowledge_sources`

保存官方机构、指南、立场文件、系统综述和研究来源。

- `id` PK，稳定来源 ID；
- `kind`、`tier`、`authors_or_institution`、`title`、`original_url`；
- `publication_label`、`language`、`publisher_domain`；
- `retrieved_at`、`last_verified_at`；
- `content_fingerprint` UNIQUE；
- `license_use_note`、`full_content_storage_permitted`；
- `review_state`、`population`、`geography`、`applicability`、`topic_tags`。

约束：HTTPS 原链接、合法来源类型、指纹唯一；运行时只允许 `admitted` 来源进入活动快照。

### `knowledge_creators`

保存已通过身份和范围审核的创作者档案。创作者不因粉丝数或平台认证自动获得权威等级。

- `id` PK、`platform`、`display_name`、`platform_user_id`、`canonical_profile_url`；
- `profile_fingerprint`、`identity_verification_method`；
- `professional_background_refs`、`reviewed_topic_scope`；
- `admission_state`、`restriction_reasons`、`commercial_separation_assessment`；
- `sample_audit_work_ids`、`reviewer`、`reviewed_at`、`next_review_at`。

### `knowledge_content_items`

保存来源或创作者作品的最小必要文本和 provenance。

- `id` PK、`title`、`published_at`、`original_url`、`availability`；
- `excerpt`、`summary_zh`、`content_fingerprint` UNIQUE、`extraction_method`；
- `commercial_content`、`risk`、`review_state`、`content_kind`；
- `source_id` nullable FK `knowledge_sources.id`；
- `creator_id` nullable FK `knowledge_creators.id`。

约束：`content_kind=document|web-page` 时必须只有 `source_id`；`content_kind=creator-work` 时必须只有 `creator_id`；不能同时为空或同时存在。正式发布的创作者内容必须有审核通过的 Tier A/B 证据关系。

### `knowledge_claims`

保存可被回答引用的规范化结论。

- `id` PK、`statement_zh`、`statement_original`；
- `topic`、`population`、`conditions`、`exclusions`；
- `risk`、`claim_type`、`evidence_strength`；
- `publication_state`、`reviewer_decision`、`single_source_rationale`；
- `search_keywords`、`synonyms`、`related_movement_ids`。

约束：发布状态必须是 `published`；风险必须为 `ordinary`；证据强度不能为 `insufficient`；审核决定必须为 `approve` 或受限范围内的 `restrict`。

### `knowledge_evidence_relations`

连接结论与来源内容，保留支持、限定、冲突和动作演示关系。

- `id` PK；
- `claim_id` FK `knowledge_claims.id`；
- `content_item_id` FK `knowledge_content_items.id`；
- `relation`、`supported_scope`、`evidence_excerpt`、`reviewer_note`；
- `evidence_tier`、`verified_at`。

唯一约束：`(claim_id, content_item_id, relation)`。发布结论必须至少有一条可验证的 `supports` 或 `qualifies` 关系。

### `knowledge_reviews`

追加式审核审计，不允许更新或删除历史审核记录。

- `id` PK、`actor`、`action`、`occurred_at`、`reason`；
- `affected_record_type`、`affected_record_id`。

由于一个审核动作可能影响多个记录，实际表可拆为 `knowledge_review_targets`；删除只做逻辑不可见，不抹除审计事实。

### `knowledge_snapshots`

保存不可变发布版本和校验摘要。

- `version` PK，格式 `YYYY-MM-DD.N`；
- `created_at`、`schema_version`、`publication_profile`；
- `previous_version` 自引用 FK；
- `validation_summary` JSONB；
- `snapshot_fingerprint` UNIQUE。

配套表：

- `knowledge_snapshot_records(snapshot_version, record_type, record_id, ordinal)`；
- `knowledge_snapshot_fingerprints(snapshot_version, record_type, record_id, fingerprint)`；
- `knowledge_active_pointer(singleton_id, snapshot_version FK)`。

发布流程只允许新版本写入，最后事务内更新活动指针；任何校验、指纹或指针更新失败都回滚并保留旧版本。

## 检索和向量派生表

### `knowledge_segments`

文本切片由审核通过的 `ContentItem` 或 `KnowledgeClaim` 派生，不是新的事实来源。

- `id` PK；
- `parent_type`、`parent_id`；
- `snapshot_version` FK `knowledge_snapshots.version`；
- `locale`、`ordinal`、`text`；
- `source_fingerprint`、`segmenter_version`、`created_at`。

唯一约束：`(snapshot_version, parent_type, parent_id, ordinal, segmenter_version)`。来源指纹变化必须生成新切片版本，不能原地覆盖。

### `knowledge_embeddings`（派生数据）

- `id` PK、`segment_id` FK `knowledge_segments.id`；
- `provider`、`model_id`、`model_version`；
- `dimensions`、`distance_metric`、`generated_at`；
- `embedding`：使用 pgvector `vector(1536)` 类型；
- `embedding_fingerprint` UNIQUE。

向量表必须能按 `snapshot_version`、`model_id` 和 `model_version` 区分。重建失败不能删除上一套可用向量；查询只使用与活动快照和批准模型版本匹配的索引。

已创建 `vector(1536)` migration 并由 `db:check` 守门；这不代表已连接真实数据库、申请 Embedding 费用或执行回填。

## 混合检索流程

```text
用户问题
→ 安全边界判断
→ 活动 snapshot 过滤
→ PostgreSQL 关键词检索
→ pgvector 语义检索（未来提供者）
→ claim_id 合并
→ 权威等级与适用范围加权
→ 证据充分性判断
→ 来源 ID 校验
→ 交给回答模型
```

关键词和向量检索都只能返回发布快照允许的 `claim_id`。模型不直接访问数据库，也不能自行生成来源 ID。

## 事务、迁移与回滚

1. 迁移只新增表、索引和约束，不原地改写已发布 JSON 快照。
2. 导入任务写入候选表并执行校验，不改变活动指针。
3. 发布任务在事务中写入新版本、记录指纹、切换活动指针；失败自动回滚。
4. Embedding 生成按 `(snapshot_version, model_id, model_version, segmenter_version)` 幂等；重复任务不会生成重复向量。
5. 回滚只切换 `knowledge_active_pointer` 到上一已验证版本，不删除新版本数据。
6. 数据库不可用、活动指针损坏、指纹不一致或向量版本不匹配时，检索返回明确不可用状态，不降级为无依据模型回答。
7. 同一快照版本只能接受相同指纹的幂等重投影；同版本指纹变化必须拒绝，读回后必须重新解析合同并复算完整快照指纹。

## 数据安全与隐私

- 知识表不保存用户聊天正文；聊天历史属于后续独立数据域。
- 数据库日志不得记录完整问题、回答、密码、验证码或 API Key。
- 运行时查询只返回 presentation-safe 的来源和结论字段。
- 创作者内容仅保存公开元数据、最小必要摘录和原链接，不代理或永久保存完整视频。
- 正式数据库和向量服务必须位于已批准地域；跨地域模型处理须重新核验。

## 实施门槛

### 本轮可执行

- 维护本地 JSON 快照和混合检索接口；
- 维护 `packages/db` 中的 SQL/Drizzle schema 与迁移文件，但不连接真实数据库；
- 维护 `packages/db/src/migrator.ts` 的 provider-neutral 迁移编排、`packages/db/src/pg-driver.ts` 的本地验证适配器，以及 fake-driver/显式 localhost 数据库测试；
- 维护 `packages/knowledge/src/postgres-store.ts` 的本地 authority-core 投影、无损读回和只读检索适配器；正式应用仍读取 JSON 快照；
- 用真实 authority-core 快照验证主外键、唯一约束、幂等投影、完整指纹读回和关键词检索。

### 下一批准后才可执行

- 启用 pgvector 扩展、Embedding API 和批量回填；
- 连接 TencentDB 或产生任何云资源/模型费用；
- 将数据库设为运行时知识事实源。

## 验收标准

- 结构化表能表达当前全部已发布 authority-core 记录及证据关系；
- 非法来源、悬空外键、重复关系、未审核结论和错误快照指针在迁移测试中失败；
- 新版本发布失败时活动指针仍指向旧版本；
- 向量重建可重复、可区分模型/维度/版本，并且不修改事实表；
- 混合检索在评测集上保持关键词基线，并能通过向量替身召回口语化问题；
- `corepack pnpm db:check` 验证 schema/migration 结构，`corepack pnpm test:database:integration` 验证受控 localhost `pg` 驱动、事务回滚、幂等迁移、authority-core 投影/读回/检索和指纹篡改失败闭合；正式云数据库与应用运行时接入仍保持 No-Go。
