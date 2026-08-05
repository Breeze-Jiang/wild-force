# Wild Force Local Curated Knowledge Base Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不接入数据库、模型、付费服务或自动化爬虫的前提下，建立可校验、可审核、可原子发布、可确定性检索并可在网页中查看的本地受控健身知识库，同时诚实报告抖音公开分享链接不足造成的发布缺口。

**Architecture:** `packages/contracts` 固化存储对象和搜索接口的严格 Zod 合同；`packages/knowledge` 只依赖合同层和 Node.js 标准库，负责读取、交叉校验、原子快照发布与确定性检索；`content/knowledge` 保存候选、审核记录、来源笔记和不可变快照；Next.js 只通过同一检索函数提供只读 Route Handler 与低噪音知识页。候选和审核中内容永远不进入运行时检索，抖音验证码边界只产生缺口报告，不产生伪造作品。

**Tech Stack:** Node.js `24.15.0`、pnpm `11.20.0`、Next.js `16.2.12`、React `19.2.8`、TypeScript `6.0.3`、Zod `4.4.3`、Vitest `4.1.10`、Playwright `1.62.1`、CSS Modules、仓库版本化 JSON/JSONL。

## Global Constraints

- 首批只覆盖健康成年新手的力量训练、恢复、减脂/增肌饮食、蛋白质与常见补剂，以及已批准动作模式；疼痛、伤病、疾病和用药只返回 `medical-safety-boundary`。
- 首个正式快照必须至少有 25 份 Tier A/B 权威来源；每项用户可见实质结论需要两份独立 Tier A/B 证据，或一份当前权威指南/共识加明确单证据审核理由。
- 两名候选博主是谭成义（抖音号 `nishitiantan`）与凯圣王（抖音号 `68028191395`）；每人需 20–30 条候选作品且至少 10 条通过证据审核后，首个正式快照才可发布。
- 不登录抖音、不绕过验证码/反爬、不下载或代理完整视频；只保存公开元数据、最小必要摘录、项目摘要、审核记录和原链接。
- 候选、拒绝、退休、未审核、广告、医学高风险和不可访问内容不得进入发布快照或搜索结果。
- 不新增 PostgreSQL、pgvector、Drizzle、队列、对象存储、模型、嵌入、云资源、凭证或付费服务；`scripts/verify-no-database-yet.mjs` 必须继续通过。
- 所有新增存储对象和线上请求/响应都使用 `.strict()` Zod schema；未知字段、悬空引用和非法状态必须失败。
- 所有会持久化或渲染为公开链接的 URL 只接受 `http:` / `https:`；不得把 `z.url()` 单独作为安全协议白名单。
- 正式运行时代码不得导入 `prototypes/`，导入文本不得使用 `dangerouslySetInnerHTML`。
- UI 延续 `DESIGN.md` 的骨白、煤黑、发丝线、窄体英文和少量熔岩橙；来源类型不得只靠颜色区分。
- 当前正式聊天演示仍标注“静态演示依据 · 尚未接入知识库”；本计划不把知识页检索暗中接入聊天回答。
- 每个任务遵循失败测试 → 观察失败 → 最小实现 → 观察通过 → 提交；最终关键门槛为 `corepack pnpm verify`。

---

## File Map

| 文件 | 单一职责 |
| --- | --- |
| `packages/contracts/src/knowledge.ts` | 七类知识对象、候选包、发布快照、搜索请求/结果/错误的严格合同 |
| `packages/contracts/src/knowledge.test.ts` | 合同接受、未知字段拒绝、候选/发布状态边界 |
| `packages/knowledge/src/paths.ts` | 仓库根目录、候选目录、发布目录与测试夹具目录解析 |
| `packages/knowledge/src/load.ts` | UTF-8 JSON/JSONL 读取、Zod 解析和当前快照加载 |
| `packages/knowledge/src/validate.ts` | 引用完整性、发布状态、证据、创作者和数量阈值校验 |
| `packages/knowledge/src/fingerprint.ts` | 稳定 JSON 序列化与 SHA-256 内容指纹 |
| `packages/knowledge/src/publish.ts` | 临时目录校验、不可变快照写入、活动指针原子切换 |
| `packages/knowledge/src/search.ts` | 词项归一化、医疗边界、确定性打分与结果组装 |
| `packages/knowledge/src/*.test.ts` | 加载、发布失败保留旧快照、检索隔离与排序测试 |
| `content/knowledge/candidates/*.json` | 尚未发布的来源、博主、作品、观点、关系和动作演示 |
| `content/knowledge/reviews/reviews.jsonl` | 追加式审核动作 |
| `content/knowledge/published/` | 不可变版本目录和 `active.json` 活动指针 |
| `content/knowledge/source-notes/*.md` | 项目编写的核验笔记和允许保存的最小摘录 |
| `scripts/knowledge-import.mjs` | 受控导入单个严格候选包，不自动发布 |
| `scripts/knowledge-validate.mjs` | 校验候选包或活动快照并输出机器可读计数 |
| `scripts/knowledge-review-report.mjs` | 生成供人工审核的本地 Markdown 报告 |
| `scripts/knowledge-publish.mjs` | 调用正式阈值校验并发布新快照 |
| `scripts/knowledge-check-availability.mjs` | 显式检查批准 URL；遇登录、验证码和限流即记录并停止 |
| `scripts/knowledge-creator-deficit.mjs` | 输出两名候选博主还缺多少公开分享链接和已审核作品 |
| `tests/fixtures/knowledge/` | 仅测试使用的完整/非法候选包和活动快照，不属于真实语料 |
| `apps/web/src/app/api/knowledge/search/route.ts` | 同源、只读、无缓存的严格搜索接口 |
| `apps/web/src/app/knowledge/page.tsx` | 知识页服务端入口和未发布空状态 |
| `apps/web/src/features/knowledge/knowledge-search.tsx` | 用户触发搜索、筛选、加载、空结果和错误状态 |
| `apps/web/src/features/knowledge/knowledge-result.tsx` | 结论、适用范围、证据、博主观点和动作演示的纯文本渲染 |
| `apps/web/src/features/knowledge/knowledge.module.css` | 四视口低噪音知识页样式 |
| `tests/integration/knowledge-route.test.ts` | Route Handler 状态码、严格输入、候选隔离和无快照失败 |
| `tests/e2e/knowledge-page.spec.ts` | 四视口搜索、键盘、外链、无持久化、无溢出和无自动外部请求 |
| `scripts/verify-foundation-structure.mjs` | 增加知识包依赖方向和禁止原型/数据库导入守卫 |
| `package.json` | 增加知识命令并把它们纳入 `verify` |
| `ARCHITECTURE.md`、`DESIGN.md`、`PROJECT_STATUS.md` | 同步真实实现、视觉状态和未完成缺口 |
| `docs/qa/2026-08-06-local-curated-knowledge-base-acceptance.md` | 最终命令、观察结果、语料计数、缺口和 Go/No-Go 状态 |

---

### Task 1: 固化知识对象与搜索合同

**Files:**
- Create: `packages/contracts/src/knowledge.ts`
- Create: `packages/contracts/src/knowledge.test.ts`
- Modify: `packages/contracts/package.json`

**Interfaces:**
- Consumes: `z` from `zod@4.4.3`。
- Produces: `creatorRecordSchema`、`sourceRecordSchema`、`contentItemSchema`、`knowledgeClaimSchema`、`evidenceRelationSchema`、`actionDemoSchema`、`reviewRecordSchema`、`candidateBundleSchema`、`snapshotManifestSchema`、`knowledgeSnapshotSchema`、`knowledgeSearchRequestSchema`、`knowledgeSearchResponseSchema`、`knowledgeSearchErrorSchema` 及全部 `z.infer` 类型，通过 `@wild-force/contracts/knowledge` 导出。

- [ ] **Step 1: 写失败合同测试**

在 `packages/contracts/src/knowledge.test.ts` 建立最小合法对象工厂，并明确断言：七类对象可解析；所有对象拒绝未知字段；候选创作者可缺省 canonical URL，但 `admitted/restricted` 创作者必须带 canonical URL、指纹、审核人和下次审核时间；搜索 query trim 后长度为 `1..200`，limit 为 `1..20`；`matched / insufficient-evidence / medical-safety-boundary` 三种结果只能出现各自字段。

```ts
import { describe, expect, it } from 'vitest';
import {
  candidateBundleSchema,
  creatorRecordSchema,
  knowledgeSearchRequestSchema,
  knowledgeSearchResponseSchema,
} from './knowledge';

describe('knowledge contracts', () => {
  it('accepts an unresolved candidate creator but rejects unknown fields', () => {
    const candidate = {
      id: 'creator-douyin-tanchengyi',
      platform: 'douyin',
      displayedName: '谭成义',
      displayedPlatformId: 'nishitiantan',
      professionalReferences: [],
      reviewedTopicScopes: [],
      admissionState: 'candidate',
      restrictionReasons: [],
      commercialSeparation: 'unknown',
      sampleAuditWorkIds: [],
    } as const;
    expect(creatorRecordSchema.parse(candidate)).toEqual(candidate);
    expect(
      creatorRecordSchema.safeParse({ ...candidate, followers: 1 }).success,
    ).toBe(false);
  });

  it('requires identity proof before creator admission', () => {
    expect(
      creatorRecordSchema.safeParse({
        id: 'creator-douyin-tanchengyi',
        platform: 'douyin',
        displayedName: '谭成义',
        displayedPlatformId: 'nishitiantan',
        professionalReferences: [],
        reviewedTopicScopes: ['strength-training'],
        admissionState: 'admitted',
        restrictionReasons: [],
        commercialSeparation: 'clear',
        sampleAuditWorkIds: [],
      }).success,
    ).toBe(false);
  });

  it('keeps search input bounded and strict', () => {
    expect(
      knowledgeSearchRequestSchema.parse({ query: '  新手训练频率  ', limit: 5 }),
    ).toEqual({ query: '新手训练频率', limit: 5 });
    expect(
      knowledgeSearchRequestSchema.safeParse({ query: '深蹲', extra: true })
        .success,
    ).toBe(false);
  });

  it('keeps outcomes discriminated', () => {
    expect(
      knowledgeSearchResponseSchema.safeParse({
        outcome: 'insufficient-evidence',
        snapshotVersion: '2026-08-06.1',
        query: '未知问题',
        interpretation: { normalizedTerms: ['未知问题'], topics: [], movements: [] },
        message: '当前已审核知识不足。',
      }).success,
    ).toBe(true);
  });

  it('requires every candidate bundle collection', () => {
    expect(candidateBundleSchema.safeParse({ creators: [] }).success).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试并观察模块不存在**

Run: `corepack pnpm test packages/contracts/src/knowledge.test.ts`

Expected: FAIL，包含 `Cannot find module './knowledge'`。

- [ ] **Step 3: 实现严格合同**

`packages/contracts/src/knowledge.ts` 必须使用以下固定枚举和字段，不得加入 follower/like、HTML、完整视频或隐藏抓取字段：

```ts
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const isoTime = z.iso.datetime({ offset: true });
const fingerprint = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const text = z.string().trim().min(1);
const texts = z.array(text);
const httpUrl = z.url().refine((value) => {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
});

const admittedCreatorFields = z.object({
  canonicalProfileUrl: httpUrl,
  profileFingerprint: fingerprint,
  identityVerificationMethod: text,
  reviewer: text,
  reviewedAt: isoTime,
  nextReviewAt: isoTime,
});

const creatorBase = z.object({
  id,
  platform: z.literal('douyin'),
  displayedName: text,
  displayedPlatformId: text,
  professionalReferences: z.array(httpUrl),
  reviewedTopicScopes: texts,
  restrictionReasons: texts,
  commercialSeparation: z.enum(['unknown', 'clear', 'ambiguous']),
  sampleAuditWorkIds: z.array(id),
});

export const creatorRecordSchema = z.discriminatedUnion('admissionState', [
  creatorBase.extend({ admissionState: z.literal('candidate') }).strict(),
  creatorBase.extend({ admissionState: z.literal('rejected') }).strict(),
  creatorBase.extend({ admissionState: z.literal('retired') }).strict(),
  creatorBase
    .extend({ admissionState: z.literal('admitted') })
    .merge(admittedCreatorFields)
    .strict(),
  creatorBase
    .extend({ admissionState: z.literal('restricted') })
    .merge(admittedCreatorFields)
    .strict(),
]);

export const sourceRecordSchema = z.object({
  id,
  kind: z.enum(['official-web', 'guideline', 'position-stand', 'systematic-review', 'research']),
  tier: z.enum(['A', 'B']),
  authorsOrInstitution: texts.min(1),
  title: text,
  originalUrl: httpUrl,
  publicationLabel: text.optional(),
  language: z.enum(['zh-CN', 'en']),
  publisherDomain: text,
  retrievedAt: isoTime,
  contentFingerprint: fingerprint,
  lastVerifiedAt: isoTime,
  licenseUseNote: text,
  fullContentStoragePermitted: z.boolean(),
  reviewState: z.enum(['candidate', 'admitted', 'rejected', 'retired']),
  population: texts,
  geography: texts,
  applicability: texts,
  topicTags: z.array(id).min(1),
}).strict();

const originSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('source'), sourceId: id }).strict(),
  z.object({ kind: z.literal('creator'), creatorId: id }).strict(),
]);

export const contentItemSchema = z.object({
  id,
  origin: originSchema,
  contentKind: z.enum(['document', 'web-page', 'creator-work']),
  title: text,
  publishedAt: isoTime.optional(),
  originalUrl: httpUrl,
  availability: z.enum(['available', 'access-blocked', 'unavailable', 'unknown']),
  excerpt: text.optional(),
  summaryZh: text,
  contentFingerprint: fingerprint,
  extractionMethod: z.enum(['publisher-metadata', 'public-caption', 'manual-transcription', 'project-summary']),
  commercialContent: z.boolean(),
  risk: z.enum(['ordinary', 'medical-high-risk']),
  reviewState: z.enum(['candidate', 'reviewed', 'published', 'rejected', 'retired']),
}).strict();

export const knowledgeClaimSchema = z.object({
  id,
  statementZh: text,
  statementOriginal: text.optional(),
  topic: id,
  population: texts.min(1),
  conditions: texts,
  exclusions: texts,
  risk: z.enum(['ordinary', 'medical-high-risk']),
  claimType: z.enum(['recommendation', 'explanation', 'technique', 'uncertainty', 'safety-boundary']),
  evidenceStrength: z.enum(['high', 'moderate', 'limited', 'insufficient']),
  publicationState: z.enum(['candidate', 'reviewed', 'published', 'rejected', 'retired']),
  reviewerDecision: z.enum(['pending', 'approve', 'restrict', 'reject']),
  singleSourceRationale: text.optional(),
  searchKeywords: texts.min(1),
  synonyms: texts,
  relatedMovementIds: z.array(id),
}).strict();

export const evidenceRelationSchema = z.object({
  claimId: id,
  contentItemId: id,
  relation: z.enum(['supports', 'qualifies', 'conflicts', 'demonstrates']),
  supportedScope: text,
  evidenceExcerpt: text,
  reviewerNote: text,
  evidenceTier: z.enum(['A', 'B', 'C']),
  verifiedAt: isoTime,
}).strict();

export const actionDemoSchema = z.object({
  id,
  movementId: id,
  creatorWorkId: id,
  creatorId: id,
  visibleTitle: text,
  purpose: text,
  targetArea: text,
  stepSummary: texts.min(1),
  verifiedTechniquePoints: texts.min(1),
  commonErrors: texts,
  safetyNotes: texts.min(1),
  playbackMode: z.enum(['official-embed', 'external-original', 'unavailable']),
  officialEmbedReference: text.optional(),
  originalUrl: httpUrl,
  availability: z.enum(['available', 'unavailable']),
  lastCheckedAt: isoTime,
  publicationState: z.enum(['candidate', 'reviewed', 'published', 'rejected', 'retired']),
}).strict();

export const reviewRecordSchema = z.object({
  id,
  actor: text,
  action: z.enum(['approve', 'restrict', 'reject', 'correct', 'retire', 'availability-check']),
  occurredAt: isoTime,
  reason: text,
  affectedIds: z.array(id).min(1),
}).strict();

export const candidateBundleSchema = z.object({
  schemaVersion: z.literal('1'),
  creators: z.array(creatorRecordSchema),
  sources: z.array(sourceRecordSchema),
  contentItems: z.array(contentItemSchema),
  claims: z.array(knowledgeClaimSchema),
  evidenceRelations: z.array(evidenceRelationSchema),
  actionDemos: z.array(actionDemoSchema),
  reviews: z.array(reviewRecordSchema),
}).strict();

export const snapshotManifestSchema = z.object({
  version: z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d+$/),
  createdAt: isoTime,
  schemaVersion: z.literal('1'),
  previousVersion: z.string().nullable(),
  recordIds: z.object({ creators: z.array(id), sources: z.array(id), contentItems: z.array(id), claims: z.array(id), evidenceRelations: z.array(id), actionDemos: z.array(id), reviews: z.array(id) }).strict(),
  contentFingerprints: z.record(id, fingerprint),
  validationSummary: z.object({
    authoritativeSourceCount: z.number().int().nonnegative(),
    creatorCandidateCounts: z.record(id, z.number().int().nonnegative()),
    creatorPublishedCounts: z.record(id, z.number().int().nonnegative()),
    coveredTopicCount: z.number().int().nonnegative(),
    coveredMovementCount: z.number().int().nonnegative(),
  }).strict(),
  snapshotFingerprint: fingerprint,
}).strict();

export const knowledgeSnapshotSchema = candidateBundleSchema.extend({
  manifest: snapshotManifestSchema,
}).strict();

export const knowledgeSearchRequestSchema = z.object({
  query: z.string().trim().min(1).max(200),
  topic: id.optional(),
  movement: id.optional(),
  population: id.optional(),
  limit: z.number().int().min(1).max(20).default(8),
}).strict();

const interpretation = z.object({ normalizedTerms: texts, topics: z.array(id), movements: z.array(id) }).strict();
const resultItem = z.object({
  claim: knowledgeClaimSchema,
  score: z.number().nonnegative(),
  sources: z.array(sourceRecordSchema),
  relations: z.array(evidenceRelationSchema),
  creatorViewpoints: z.array(contentItemSchema),
  actionDemos: z.array(actionDemoSchema),
}).strict();

export const knowledgeSearchResponseSchema = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('matched'), snapshotVersion: text, query: text, interpretation, results: z.array(resultItem).min(1) }).strict(),
  z.object({ outcome: z.literal('insufficient-evidence'), snapshotVersion: text, query: text, interpretation, message: text }).strict(),
  z.object({ outcome: z.literal('medical-safety-boundary'), snapshotVersion: text, query: text, interpretation, message: text }).strict(),
]);

export const knowledgeSearchErrorSchema = z.object({
  error: z.enum(['INVALID_REQUEST', 'KNOWLEDGE_NOT_PUBLISHED', 'KNOWLEDGE_SNAPSHOT_INVALID']),
  message: text,
}).strict();

export type CandidateBundle = z.infer<typeof candidateBundleSchema>;
export type KnowledgeSnapshot = z.infer<typeof knowledgeSnapshotSchema>;
export type KnowledgeSearchRequest = z.infer<typeof knowledgeSearchRequestSchema>;
export type KnowledgeSearchResponse = z.infer<typeof knowledgeSearchResponseSchema>;
```

在 `packages/contracts/package.json` 的 `exports` 增加 `"./knowledge": "./src/knowledge.ts"`。

- [ ] **Step 4: 运行合同测试与类型检查**

Run: `corepack pnpm test packages/contracts/src/knowledge.test.ts && corepack pnpm --filter @wild-force/contracts typecheck`

Expected: 两条命令均退出 `0`。

- [ ] **Step 5: 提交**

```bash
git add packages/contracts/src/knowledge.ts packages/contracts/src/knowledge.test.ts packages/contracts/package.json
git commit -m "feat: define curated knowledge contracts"
```

---

### Task 2: 建立知识包、路径与严格读取器

**Files:**
- Create: `packages/knowledge/package.json`
- Create: `packages/knowledge/tsconfig.json`
- Create: `packages/knowledge/src/paths.ts`
- Create: `packages/knowledge/src/load.ts`
- Create: `packages/knowledge/src/load.test.ts`
- Modify: `apps/web/package.json`
- Modify: `package.json`
- Modify: `scripts/verify-foundation-structure.mjs`

**Interfaces:**
- Produces: `resolveKnowledgePaths(repositoryRoot)`、`readCandidateBundle(filePath)`、`readReviewRecords(filePath)`、`loadActiveSnapshot(publishedRoot)`。
- Failure: 文件不存在、非法 JSON、未知字段、无活动指针、版本目录不匹配、快照合同非法时抛出带稳定 `code` 的 `KnowledgeLoadError`，不返回部分对象。

- [ ] **Step 1: 写读取失败测试**

测试用 `mkdtemp` 建立临时目录，断言缺失 `active.json` 返回 `KNOWLEDGE_NOT_PUBLISHED`；非法 JSON 返回 `KNOWLEDGE_SNAPSHOT_INVALID`；合法活动指针只加载指定版本且通过 `knowledgeSnapshotSchema`。

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test packages/knowledge/src/load.test.ts`

Expected: FAIL，包含 `No test files found` 或模块不存在。

- [ ] **Step 3: 建立包和读取接口**

`packages/knowledge/package.json`：

```json
{
  "name": "@wild-force/knowledge",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "exports": {
    "./load": "./src/load.ts",
    "./paths": "./src/paths.ts",
    "./publish": "./src/publish.ts",
    "./search": "./src/search.ts",
    "./validate": "./src/validate.ts"
  },
  "dependencies": {
    "@wild-force/contracts": "workspace:*"
  },
  "devDependencies": {
    "@types/node": "24.13.3",
    "typescript": "6.0.3",
    "vitest": "4.1.10"
  },
  "scripts": {
    "typecheck": "tsc --noEmit"
  }
}
```

`paths.ts` 返回 `candidatesRoot / reviewsRoot / publishedRoot / sourceNotesRoot`；`load.ts` 用 `node:fs/promises` 和 `JSON.parse` 读取，立刻交给合同 schema，不自行改名或容错。`active.json` 固定严格结构 `{ "version": "YYYY-MM-DD.N" }`，加载路径固定为 `<publishedRoot>/<version>/snapshot.json`。

根 `package.json` devDependencies 和 `apps/web/package.json` dependencies 都加入 `"@wild-force/knowledge": "workspace:*"`。结构守卫增加 `packages/knowledge/package.json` 为 required，并断言该包不依赖 `next`、`apps/web`、provider SDK、数据库或 `prototypes`。

- [ ] **Step 4: 安装锁文件并运行聚焦检查**

Run: `corepack pnpm install --offline`

Expected: 退出 `0`，只增加 workspace link，不下载新包。

Run: `corepack pnpm test packages/knowledge/src/load.test.ts && corepack pnpm typecheck && corepack pnpm verify:structure`

Expected: 全部退出 `0`。

- [ ] **Step 5: 提交**

```bash
git add package.json pnpm-lock.yaml apps/web/package.json packages/knowledge scripts/verify-foundation-structure.mjs
git commit -m "feat: add strict local knowledge loader"
```

---

### Task 3: 实现交叉引用与正式发布阈值校验

**Files:**
- Create: `packages/knowledge/src/validate.ts`
- Create: `packages/knowledge/src/validate.test.ts`
- Create: `tests/fixtures/knowledge/build-fixture.ts`

**Interfaces:**
- Produces: `validateCandidateBundle(bundle)` 返回全部候选层错误；`validatePublicationBundle(bundle)` 使用固定阈值并返回 `{ authoritativeSourceCount, creatorCandidateCounts, creatorPublishedCounts, coveredTopics, coveredMovements }`。
- 固定主题：`training-frequency`、`training-volume`、`training-intensity`、`progressive-overload`、`exercise-learning`、`rest-intervals`、`warm-up`、`recovery`、`sleep`、`fat-loss`、`muscle-gain`、`protein`、`supplements`。
- 固定动作：`squat`、`hinge-deadlift`、`bench-press`、`row`、`vertical-pull`、`overhead-press`、`split-squat-lunge`。

- [ ] **Step 1: 写失败校验测试**

用 `buildCompleteFixture()` 生成明确标记为 synthetic 的 25 个来源、两名 admitted 创作者、每人 20 个候选/10 个发布作品、全部主题/动作和关系。逐一变异并断言以下错误码：`DUPLICATE_ID`、`DANGLING_REFERENCE`、`UNPUBLISHED_RECORD`、`CREATOR_NOT_ADMITTED`、`CREATOR_EVIDENCE_MISSING`、`AUTHORITATIVE_SOURCE_UNUSED`、`TOPIC_COVERAGE_MISSING`、`MOVEMENT_DEMO_MISSING`、`AUTHORITATIVE_SOURCE_THRESHOLD`、`CREATOR_CANDIDATE_THRESHOLD`、`CREATOR_PUBLISHED_THRESHOLD`、`MEDICAL_CONTENT_FORBIDDEN`、`COMMERCIAL_CONTENT_FORBIDDEN`、`UNAVAILABLE_CONTENT_FORBIDDEN`。

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test packages/knowledge/src/validate.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现确定性验证器**

实现顺序固定为：唯一 ID → 原点引用 → claim/relation/demo 引用 → 发布状态 → 创作者身份 → 商业/风险/可访问性 → Tier A/B 证据 → 来源使用 → 主题/动作覆盖 → 数量阈值。返回排序后的错误数组，禁止遇首错即丢失其余审核信息。发布器只接受 `errors.length === 0`。

关键规则必须直接编码：

```ts
export const PUBLICATION_THRESHOLDS = {
  authoritativeSources: 25,
  creatorCandidatesPerCreator: 20,
  creatorPublishedPerCreator: 10,
} as const;

export type KnowledgeValidationError = {
  code:
    | 'DUPLICATE_ID'
    | 'DANGLING_REFERENCE'
    | 'UNPUBLISHED_RECORD'
    | 'CREATOR_NOT_ADMITTED'
    | 'CREATOR_EVIDENCE_MISSING'
    | 'AUTHORITATIVE_SOURCE_UNUSED'
    | 'TOPIC_COVERAGE_MISSING'
    | 'MOVEMENT_DEMO_MISSING'
    | 'AUTHORITATIVE_SOURCE_THRESHOLD'
    | 'CREATOR_CANDIDATE_THRESHOLD'
    | 'CREATOR_PUBLISHED_THRESHOLD'
    | 'MEDICAL_CONTENT_FORBIDDEN'
    | 'COMMERCIAL_CONTENT_FORBIDDEN'
    | 'UNAVAILABLE_CONTENT_FORBIDDEN';
  recordId: string;
  message: string;
};
```

两份独立证据按不同 `SourceRecord.id` 计数；只有 claim 的 `singleSourceRationale` 非空且唯一证据对应 `guideline` 或 `position-stand` 时允许单证据。Tier C 不能满足这一计数。

- [ ] **Step 4: 运行验证器测试**

Run: `corepack pnpm test packages/knowledge/src/validate.test.ts`

Expected: PASS，且每个错误码至少有一条断言。

- [ ] **Step 5: 提交**

```bash
git add packages/knowledge/src/validate.ts packages/knowledge/src/validate.test.ts tests/fixtures/knowledge/build-fixture.ts
git commit -m "feat: enforce knowledge publication gates"
```

---

### Task 4: 原子发布、指纹和失败回滚

**Files:**
- Create: `packages/knowledge/src/fingerprint.ts`
- Create: `packages/knowledge/src/publish.ts`
- Create: `packages/knowledge/src/publish.test.ts`

**Interfaces:**
- Produces: `stableJson(value)`、`sha256(value)`、`publishSnapshot({ bundle, publishedRoot, version, createdAt })`。
- 版本格式固定 `YYYY-MM-DD.N`；同版本目录存在即失败；任何失败都不修改 `active.json`。

- [ ] **Step 1: 写失败发布测试**

断言相同对象键顺序不同得到相同指纹；合法完整夹具生成 `snapshot.json` 和 `active.json`；再次发布同版本失败；非法 bundle 发布后旧 `active.json` 内容与旧快照字节均不变；临时目录不残留。

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test packages/knowledge/src/publish.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现发布事务**

发布顺序固定：正式阈值校验 → 计算全部 record/content 指纹 → 写 `<version>.tmp-<pid>/snapshot.json` → 重新读取并通过 `knowledgeSnapshotSchema` → 重算快照指纹 → rename 临时目录为版本目录 → 写 `active.tmp-<pid>.json` → rename 为 `active.json`。catch/finally 只清理本次临时路径，不删除既有版本。

- [ ] **Step 4: 运行发布测试**

Run: `corepack pnpm test packages/knowledge/src/publish.test.ts`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/knowledge/src/fingerprint.ts packages/knowledge/src/publish.ts packages/knowledge/src/publish.test.ts
git commit -m "feat: publish immutable knowledge snapshots"
```

---

### Task 5: 确定性检索与医疗安全边界

**Files:**
- Create: `packages/knowledge/src/search.ts`
- Create: `packages/knowledge/src/search.test.ts`

**Interfaces:**
- Produces: `searchKnowledge(snapshot, request): KnowledgeSearchResponse`。
- 排名权重固定：claim 原句精确包含 `100`、search keyword `40`、synonym `30`、topic filter `25`、movement filter `25`、population filter `15`；同分按 `claim.id` 升序。
- 医疗词命中在任何普通匹配前返回 `medical-safety-boundary`；普通无匹配返回 `insufficient-evidence`。

- [ ] **Step 1: 写代表性失败测试**

覆盖训练频率、训练量、恢复、减脂、蛋白质和七个动作；断言权威来源先于 creator viewpoint；动作查询只附带相同 movement 的 demo；重复查询深比较相同；candidate/rejected/retired 不泄漏；`膝盖疼怎么康复` 返回医疗边界且不含 creator/demo。

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test packages/knowledge/src/search.test.ts`

Expected: FAIL，模块不存在。

- [ ] **Step 3: 实现归一化与检索**

归一化只做 Unicode NFKC、英文小写、常见全角标点转空格、连续空白折叠；同义词只来自已发布 claim，不调用分词包、模型或网络。医疗边界词固定包括：`疼痛`、`受伤`、`骨折`、`肿胀`、`无法承重`、`胸痛`、`呼吸困难`、`麻木`、`疾病`、`用药`、`剂量`、`康复处方`。

- [ ] **Step 4: 运行检索测试**

Run: `corepack pnpm test packages/knowledge/src/search.test.ts`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/knowledge/src/search.ts packages/knowledge/src/search.test.ts
git commit -m "feat: add deterministic knowledge retrieval"
```

---

### Task 6: 建立受控导入、审核报告和发布命令

**Files:**
- Create: `scripts/knowledge-import.mjs`
- Create: `scripts/knowledge-validate.mjs`
- Create: `scripts/knowledge-review-report.mjs`
- Create: `scripts/knowledge-publish.mjs`
- Create: `scripts/knowledge-check-availability.mjs`
- Create: `scripts/knowledge-creator-deficit.mjs`
- Create: `tests/integration/knowledge-cli.test.ts`
- Modify: `package.json`

**Interfaces:**
- `knowledge:import -- --input <json> --repository-root <path>`：解析严格候选包，写入前验证，绝不发布。
- `knowledge:validate --candidate|--published`：输出 JSON 计数和排序错误，错误时退出 `1`；`--published` 从已纳入快照指纹的 `manifest.validationSummary` 复核发布前候选数量与发布数量，不把已从运行时快照剔除的候选作品误判为缺失。
- `knowledge:review --output <md>`：输出原链接、摘录来源、观点、证据、广告/风险/身份警告和审核动作清单。
- `knowledge:publish --version YYYY-MM-DD.N`：正式阈值通过才切换活动指针。
- `knowledge:availability -- --input <json>`：仅访问明确输入 URL；30 秒超时；`401/403/429` 或页面出现 `验证码/登录后继续/captcha` 时记录 `access-blocked` 并停止该 URL，不重试。
- `knowledge:creator-deficit`：输出每位创作者 `candidateLinksRequired` 与 `publishedWorksRequired`。

- [ ] **Step 1: 写 CLI 失败集成测试**

用临时目录和子进程断言：未知参数退出 `2`；非法输入退出 `1` 且不写候选；导入合法候选只写 candidates；缺口报告在空作品时精确返回两人各 `20 / 10`；非法发布不创建活动指针；availability 使用注入的本地测试服务器验证 429 不重试。

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test:integration tests/integration/knowledge-cli.test.ts`

Expected: FAIL，脚本不存在。

- [ ] **Step 3: 实现命令并接入根脚本**

根 `package.json` 增加：

```json
{
  "knowledge:import": "node scripts/knowledge-import.mjs",
  "knowledge:validate": "node scripts/knowledge-validate.mjs",
  "knowledge:review": "node scripts/knowledge-review-report.mjs",
  "knowledge:publish": "node scripts/knowledge-publish.mjs",
  "knowledge:availability": "node scripts/knowledge-check-availability.mjs",
  "knowledge:deficit": "node scripts/knowledge-creator-deficit.mjs"
}
```

参数解析只接受上述固定开关；路径均通过 `path.resolve` 后验证位于传入 repository root 内；导入使用临时文件后 rename；审核记录只追加 JSONL；所有日志不得打印正文之外的凭证（本切片也不接受凭证参数）。

- [ ] **Step 4: 运行 CLI 集成测试**

Run: `corepack pnpm test:integration tests/integration/knowledge-cli.test.ts`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add package.json scripts/knowledge-*.mjs tests/integration/knowledge-cli.test.ts
git commit -m "feat: add controlled knowledge workflow"
```

---

### Task 7: 添加只读搜索接口

**Files:**
- Create: `apps/web/src/app/api/knowledge/search/route.ts`
- Create: `tests/integration/knowledge-route.test.ts`
- Create: `tests/fixtures/knowledge/published/active.json`
- Create: `tests/fixtures/knowledge/published/2026-08-06.1/snapshot.json`

**Interfaces:**
- `POST /api/knowledge/search` 只接受 `application/json` 和 `knowledgeSearchRequestSchema`；成功返回 `KnowledgeSearchResponse`；非法请求 `400`；未发布 `503 KNOWLEDGE_NOT_PUBLISHED`；非法活动快照 `500 KNOWLEDGE_SNAPSHOT_INVALID`；始终 `Cache-Control: no-store`。

- [ ] **Step 1: 写 Route Handler 失败测试**

断言 content-type、malformed JSON、未知字段、超长 query 返回 400；测试夹具返回 matched/insufficient/medical 三类；候选正文不出现；无 active 返回 503；内部文件路径和 Zod 细节不出现在响应。

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test:integration tests/integration/knowledge-route.test.ts`

Expected: FAIL，route 模块不存在。

- [ ] **Step 3: 实现接口**

Route Handler 使用 Node runtime，在 `APP_ENV === 'test'` 时读取 `tests/fixtures/knowledge/published`，其他环境读取 `content/knowledge/published`；两者都经 `loadActiveSnapshot`。禁止在 route 内自行读取候选目录、复制排名或自动访问外网。

- [ ] **Step 4: 运行接口测试与构建**

Run: `corepack pnpm test:integration tests/integration/knowledge-route.test.ts && corepack pnpm build`

Expected: PASS，构建路由清单包含 `/api/knowledge/search`。

- [ ] **Step 5: 提交**

```bash
git add apps/web/src/app/api/knowledge/search/route.ts tests/integration/knowledge-route.test.ts tests/fixtures/knowledge/published
git commit -m "feat: expose read-only knowledge search"
```

---

### Task 8: 实现低噪音知识检索页

**Files:**
- Create: `apps/web/src/app/knowledge/page.tsx`
- Create: `apps/web/src/features/knowledge/knowledge-search.tsx`
- Create: `apps/web/src/features/knowledge/knowledge-result.tsx`
- Create: `apps/web/src/features/knowledge/knowledge.module.css`
- Create: `tests/e2e/knowledge-page.spec.ts`

**Interfaces:**
- 页面默认不搜索、不持久化、不访问外部站点；用户提交后只请求同源 `/api/knowledge/search`。
- 显示 query、topic/movement filters、结论、适用范围、证据强度、来源详情、`已核验的博主观点`、动作演示和三类 outcome。

- [x] **Step 1: 写四视口失败验收**

Playwright 断言：初始页无自动搜索；提交“新手一周练几次”得到 matched；展开来源可见机构/作者、标题、版本、类型、适用范围和安全原链接；医疗查询只显示安全边界；creator 标签与权威来源文字不同；外链 `target=_blank rel="noreferrer noopener"`；无 Cookie/LocalStorage/SessionStorage/IndexedDB/CacheStorage；无横向溢出、页面错误或非用户触发外部请求。

- [x] **Step 2: 运行并观察失败**

Run: `corepack pnpm test:e2e tests/e2e/knowledge-page.spec.ts`

Expected: FAIL，`/knowledge` 为 404。

- [x] **Step 3: 实现页面**

`knowledge-search.tsx` 只持有 `idle/loading/result/error` 页面内存状态和一个 AbortController；新提交取消旧请求；卸载取消请求；输入为空聚焦并就地报错。`knowledge-result.tsx` 只输出 React 文本节点；creator 视频默认是安全外链，不 autoplay、不 iframe，只有未来单独核验 official embed 后才允许嵌入。CSS 使用现有 tokens，阅读列最大宽 `840px`、搜索区最大宽 `960px`、发丝线分段、橙色面积不超过约 3%，960px 以下单列。

- [x] **Step 4: 运行浏览器验收**

Run: `corepack pnpm test:e2e tests/e2e/knowledge-page.spec.ts`

Expected: 四项目中适用测试全部 PASS，无外部自动请求。

- [x] **Step 5: 提交**

```bash
git add apps/web/src/app/knowledge apps/web/src/features/knowledge tests/e2e/knowledge-page.spec.ts
git commit -m "feat: add curated knowledge search page"
```

---

### Task 9: 核验并填充至少 25 份权威资料

**Files:**
- Create/Modify: `content/knowledge/candidates/authoritative-bundle.json`
- Create: `content/knowledge/source-notes/*.md`
- Create: `content/knowledge/reviews/reviews.jsonl`
- Create: `docs/qa/2026-08-06-authoritative-source-audit.md`

**Interfaces:**
- 每份来源必须有可访问原始页面、真实标题、机构/作者、存在时的日期/版本、publisher domain、SHA-256 指纹、许可/使用说明、适用人群和明确支持范围。

- [ ] **Step 1: 建立首批已核验基线记录**

先录入已经实测可访问的三份来源，不扩写其未核验结论：WHO `https://www.who.int/publications/i/item/9789240015128`、ACSM/PubMed PMID `19204579` `https://pubmed.ncbi.nlm.nih.gov/19204579/`、NIH ODS `https://ods.od.nih.gov/factsheets/ExerciseAndAthleticPerformance-HealthProfessional/`。ACSM 只支持已从摘要核验的新手每周 2–3 天、8–12RM 和渐进负荷范围。

- [ ] **Step 2: 按主题逐页核验剩余来源**

仅从中国政府/卫生机构、中国营养学会、WHO、ACSM、NSCA、CDC、NIH/ODS 和原始期刊/索引页中选取。每次打开原始页面后立即写 source note；无法确认标题、版本、适用范围或许可时保持 candidate 并记录排除原因，不补写日期。每条材料结论必须被两个独立 Tier A/B content item 关系覆盖，或满足单指南理由规则。

- [ ] **Step 3: 运行机械计数**

Run: `corepack pnpm knowledge:validate --candidate`

Expected: JSON 中 `authoritativeSourceCount >= 25`、固定 13 个主题全部出现；若不足则命令退出 `1` 并列出准确缺口，不能继续声称权威语料已填满。

- [ ] **Step 4: 人工抽查与审核记录**

逐条对照原始页面和 source note，审核 actor 写 `product-owner` 或实际审核人，不使用 `ai` 冒充人类批准。把检查日期、失败链接、许可证边界和单证据例外写入审计文档。

- [ ] **Step 5: 提交**

```bash
git add content/knowledge/candidates/authoritative-bundle.json content/knowledge/source-notes content/knowledge/reviews/reviews.jsonl docs/qa/2026-08-06-authoritative-source-audit.md
git commit -m "content: add reviewed authoritative fitness sources"
```

---

### Task 10: 建立两名抖音创作者的受控导入与缺口报告

**Files:**
- Modify: `packages/contracts/src/knowledge.ts`
- Modify: `packages/contracts/src/knowledge.test.ts`
- Modify: `scripts/knowledge-creator-deficit.mjs`
- Modify: `tests/integration/knowledge-cli.test.ts`
- Create/Modify: `content/knowledge/candidates/creator-bundle.json`
- Create: `content/knowledge/candidates/creator-share-links.json`
- Create: `docs/qa/2026-08-06-douyin-creator-deficit.md`

**Interfaces:**
- 初始创作者固定为谭成义 / `nishitiantan` 与凯圣王 / `68028191395`，初始状态 `candidate`。
- `creator-share-links.json` 每条只含 `creatorId`、`publicShareUrl`、`providedAt`、`providedBy`，未知字段拒绝；没有用户提供的公开分享链接时数组为空。

- [x] **Step 1: 录入候选账号但不伪造 canonical profile**

两个 CreatorRecord 只保存截图已证明的 displayed name/id，canonical URL、profile fingerprint、身份背景和 admitted 状态必须等公开页面或用户分享链接可核验后再写。

- [x] **Step 2: 运行当前缺口报告**

Run: `corepack pnpm knowledge:deficit`

Expected: 在尚无作品链接时，两名创作者各输出 `candidateLinksRequired: 20`、`publishedWorksRequired: 10`，命令退出 `1`；报告写明抖音搜索页已进入验证码中间页，因此不再自动搜索或绕过。

- [ ] **Step 3: 仅处理用户提供或无需登录可访问的公开分享链接**

每条链接通过受控 import 进入 candidate；无字幕时只保留元数据或带 `manual-transcription` 来源标记的人工摘录；广告、商店导流、医学高风险、身份不匹配、不可访问作品留在 candidate/rejected。每个可发布 creator claim 必须关联 Tier A/B 的 supports/qualifies；动作演示还必须有文本步骤和安全说明。

- [ ] **Step 4: 重跑缺口和发布前校验**

Run: `corepack pnpm knowledge:deficit && corepack pnpm knowledge:validate --candidate`

Expected: 只有两人各达到 20 个候选且 10 个审核通过作品时两条命令才退出 `0`；否则精确报告差值且保持 No-Go。

- [ ] **Step 5: 提交当前诚实状态**

```bash
git add content/knowledge/candidates/creator-bundle.json content/knowledge/candidates/creator-share-links.json docs/qa/2026-08-06-douyin-creator-deficit.md
git commit -m "content: record controlled douyin creator intake"
```

---

### Task 11: 发布第一个完整快照并验证检索

**Files:**
- Create: `content/knowledge/published/<version>/snapshot.json`
- Create/Modify: `content/knowledge/published/active.json`
- Create: `docs/qa/2026-08-06-knowledge-retrieval-audit.md`

**Interfaces:**
- 只有 Task 9 和 Task 10 的正式阈值均为零错误时执行；否则本任务明确停在 No-Go，不生成半成品 active snapshot。

- [ ] **Step 1: 生成审核报告并人工确认**

Run: `corepack pnpm knowledge:review --output docs/qa/2026-08-06-knowledge-retrieval-audit.md`

Expected: 报告逐 claim 显示来源、支持/限定/冲突、适用范围、creator/广告/风险警告和 proposed summary。

- [ ] **Step 2: 发布新版本**

Run: `corepack pnpm knowledge:publish --version 2026-08-06.1`

Expected: 校验通过时生成不可变版本并原子更新 `active.json`；任何缺口时退出 `1`，旧活动指针不变。若实际完成日不同，版本使用实际日期和递增序号，但不得覆盖既有目录。

- [ ] **Step 3: 验证活动快照和代表性查询**

Run: `corepack pnpm knowledge:validate --published`

Expected: 全部阈值和指纹通过。

Run: `corepack pnpm test packages/knowledge/src/search.test.ts && corepack pnpm test:integration tests/integration/knowledge-route.test.ts`

Expected: 训练频率、训练量、恢复、减脂、蛋白质与七个动作查询全部 PASS；医疗和不足证据返回不同 outcome。

- [ ] **Step 4: 提交快照**

```bash
git add content/knowledge/published docs/qa/2026-08-06-knowledge-retrieval-audit.md
git commit -m "content: publish first curated knowledge snapshot"
```

如果阈值未满足，不运行本提交；在 `PROJECT_STATUS.md` 记录准确缺口，允许工程能力标记 implemented，但知识库填充和发布保持 incomplete。

---

### Task 12: 聚合门槛、四视口验收和文档同步

**Files:**
- Modify: `package.json`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`
- Create: `docs/qa/2026-08-06-local-curated-knowledge-base-acceptance.md`

**Interfaces:**
- `corepack pnpm verify` 增加知识合同、候选/活动快照校验、CLI 集成、检索和知识页浏览器检查；若正式活动快照尚未发布，正式语料校验以明确 `No-Go: creator link deficit` 结束，测试夹具只证明工程行为。

- [ ] **Step 1: 扩展聚合门槛**

在根脚本增加 `knowledge:check`，顺序为合同/包单测、CLI/Route 集成、真实候选校验、存在时的活动快照校验；把它放在 build 前。不得用测试夹具满足真实 content 计数。

- [ ] **Step 2: 运行聚焦与完整回归**

Run: `corepack pnpm format:check && corepack pnpm lint && corepack pnpm typecheck && corepack pnpm test && corepack pnpm test:integration && corepack pnpm db:check && corepack pnpm build && corepack pnpm test:e2e && corepack pnpm verify:structure && corepack pnpm verify:prototype`

Expected: 全部退出 `0`。

Run: `corepack pnpm verify`

Expected: 工程与正式语料阈值都满足时退出 `0`；若只缺抖音链接，知识语料门槛必须退出非零并在验收文档记录，不能把其余测试通过描述成“完整知识库已完成”。

- [ ] **Step 3: 人工浏览器检查**

在 1440×1000、1024×1000、720×500、390×844 检查知识页；另记录原生浏览器 200% 缩放和真实触屏设备是否完成。确认来源和博主标签不依赖颜色、外链只在点击后打开、视频不自动播放、不可用视频不影响权威文字。

- [ ] **Step 4: 同步长期文档**

`ARCHITECTURE.md` 写真实接口和依赖方向；`DESIGN.md` 写知识页状态与组件；`PROJECT_STATUS.md` 分别记录 implemented、focused checks passed、regression passed、corpus filled、snapshot published。若 creator 阈值未满足，明确写出每人缺少的链接/发布作品数，不使用“已完成知识库”。

- [ ] **Step 5: 最终差异审查与提交**

Run: `git diff --check && git status --short`

Expected: 无空白错误；状态只包含本任务文档与验收记录。

```bash
git add package.json scripts/verify-project-contracts.mjs ARCHITECTURE.md DESIGN.md PROJECT_STATUS.md docs/qa/2026-08-06-local-curated-knowledge-base-acceptance.md
git commit -m "docs: record curated knowledge delivery state"
```

---

## Execution Order and Stop Conditions

1. Tasks 1–8 可在没有抖音分享链接时完成，并能用明确标记的 synthetic test fixture 证明工程合同、发布失败保护、检索和页面行为。
2. Task 9 只有真实原始页面完成核验后才算权威语料完成；不可访问或无法确认的信息不凭记忆填充。
3. Task 10 遇验证码即停止；用户未提供足量公开分享链接时输出差值，不尝试绕过。
4. Task 11 是正式发布硬门槛；任一内容阈值未满足时不得生成首个 active snapshot。
5. Task 12 可以交付“工程能力已实现”的状态，但只有 Task 11 完成且完整回归通过，才能声称“本地知识库已填充、审核并发布”。

## Self-Review

- Spec coverage: 七类对象、来源层级、创作者白名单、最小存储、审核、原子发布、确定性检索、医疗边界、页面、更新/可访问检查和四视口验收均映射到任务。
- Placeholder scan: 无 TODO/TBD；未知的真实来源与抖音作品被建模为可观察的核验/缺口门槛，没有虚构记录。
- Type consistency: 所有后续任务只消费 Task 1 固定的 `CandidateBundle`、`KnowledgeSnapshot`、`KnowledgeSearchRequest`、`KnowledgeSearchResponse` 和三种 outcome；发布、API 与 UI 不建立第二套字段。
