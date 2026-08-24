# Wild Force Hybrid Retrieval Interface and Evaluation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不引入向量数据库或新的外部服务的前提下，建立可替换的关键词 + 向量混合检索接口，并用可重复评测集证明排序、边界和证据标签行为。

**Architecture:** 保留现有 `searchKnowledge` 作为兼容的关键词检索入口；新增框架无关的 `searchKnowledgeHybrid`，通过注入的 `VectorRetriever` 提供向量候选，使用固定权重合并关键词分数、向量相似度和权威证据加权。向量实现暂时使用测试替身，未来 PostgreSQL/pgvector 只需实现同一接口。

**Tech Stack:** Node.js `24.15.0`、pnpm `11.20.0`、TypeScript `6.0.3`、Zod `4.4.3`、Vitest `4.1.10`；继续使用版本化本地 authority-core 快照，不新增数据库、凭证或网络请求。

## Global Constraints

- 只读取已发布快照；candidate、rejected、retired 和高风险医疗内容不得进入混合结果。
- 现有 `searchKnowledge(snapshot, request)` 的同步接口和三种安全 outcome 保持兼容。
- 混合检索必须可解释，结果保留关键词分数、向量分数、证据等级和最终分数。
- 未配置向量检索器时，混合接口明确降级为关键词模式，不伪装成向量命中。
- 评测集使用合成向量命中和现有测试快照，不调用 Embedding API，不产生费用。

---

### Task 1: 建立可替换的混合检索接口

**Files:**
- Create: `packages/knowledge/src/hybrid-search.ts`
- Create: `packages/knowledge/src/hybrid-search.test.ts`
- Modify: `packages/knowledge/package.json`
- Modify: `packages/knowledge/src/search.ts`

**Interfaces:**
- `VectorRetriever.retrieve(input): Promise<readonly VectorHit[]>`
- `VectorHit = { claimId: string; similarity: number }`
- `HybridSearchOptions = { vectorRetriever?: VectorRetriever; keywordWeight?: number; vectorWeight?: number; authorityWeight?: number }`
- `searchKnowledgeHybrid(snapshot, request, options): Promise<KnowledgeSearchResponse>`

- [x] **Step 1: 写失败测试**

覆盖：向量命中提升口语化查询、关键词与向量同分按 claim id 稳定排序、未配置向量检索器返回 `retrievalMethod=keyword` 的诊断结果、医疗边界在检索器调用前返回且不调用向量检索器、非法 claimId 被忽略。

- [x] **Step 2: 运行失败测试**

Run: `corepack pnpm exec vitest run packages/knowledge/src/hybrid-search.test.ts`

Expected: FAIL，因为混合接口和向量类型尚不存在。

- [x] **Step 3: 最小实现**

复用现有 NFKC 归一化、过滤和已发布快照校验；将关键词分数归一化到 `0..1`，把向量相似度限制到 `0..1`，按 `0.50 / 0.35 / 0.15` 合并关键词、向量和证据等级分数。向量检索器只接收已发布 claim 的稳定 ID，不接触候选文件或原始用户数据。保持 `searchKnowledge` 现有输出不变，混合接口在结果对象内部保留诊断字段供评测使用。

- [x] **Step 4: 运行 focused tests**

Run: `corepack pnpm exec vitest run packages/knowledge/src/hybrid-search.test.ts packages/knowledge/src/search.test.ts`

Expected: PASS，现有确定性检索回归不变。

### Task 2: 建立知识检索评测集和评测门槛

**Files:**
- Create: `tests/evals/knowledge-retrieval-cases.json`
- Create: `tests/integration/knowledge-retrieval-eval.test.ts`
- Modify: `package.json`

**Interfaces:**
- 评测用例字段：`id`、`query`、`expectedClaimTopics`、`expectedTopClaimId`、`minRecallAtK`、`mode`、`notes`。
- 评测输出：每例记录命中方式、top-k、recall、是否触发医疗边界和是否包含未发布记录。

- [x] **Step 1: 写失败评测**

加入训练频率口语问法、训练量、恢复/睡眠、蛋白质、动作学习、同义词、证据不足和疼痛边界至少 10 例；向量替身为固定 `claimId/similarity` 映射。

- [x] **Step 2: 运行评测观察基线**

Run: `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/knowledge-retrieval-eval.test.ts`

Expected: FAIL，混合接口尚未提供统一诊断结果。

- [x] **Step 3: 实现评测运行器**

读取 JSON 用例，使用当前发布 authority-core/测试快照，分别执行关键词基线与混合检索，断言 top-k、recall、医疗边界优先级、候选隔离和稳定排序；失败信息包含用例 ID、预期主题、实际 top-k 和 retrieval method。

- [x] **Step 4: 添加质量命令**

在根 `package.json` 增加 `test:retrieval`，指向该评测文件；不把真实网络或 Embedding API 纳入命令。

- [x] **Step 5: 运行评测**

Run: `corepack pnpm test:retrieval`

Expected: 所有评测通过，并输出关键词基线与混合检索的可比较摘要。

### Task 3: 同步架构和项目状态

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `docs/superpowers/specs/2026-08-06-wild-force-local-curated-knowledge-base-design.md`

- [x] **Step 1: 记录接口和依赖边界**

明确 `packages/knowledge` 提供关键词兼容入口和向量可注入接口；向量数据库、Embedding 模型、维度、距离度量和迁移仍为后续单独批准事项。

- [x] **Step 2: 记录观测证据**

写入实际运行命令、评测数量、通过结果、未完成的向量基础设施和下一批准门槛；不宣称已搭建 pgvector 或已接入真实 Embedding。

- [x] **Step 3: 回归检查**

Run: `corepack pnpm test:retrieval && corepack pnpm test:integration && git diff --check`

Expected: PASS；运行时数据库、向量服务和外部凭证保持未创建状态。
