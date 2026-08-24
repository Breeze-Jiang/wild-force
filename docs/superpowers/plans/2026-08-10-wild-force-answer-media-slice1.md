# Wild Force Answer Media Slice 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 在不嵌入播放器、不访问抖音、不改变主要回答安全边界的前提下，把已发布且已审核的动作演示作为安全外链卡展示在正式聊天回答之后。

**Architecture:** `packages/knowledge` 继续负责从活动快照返回已发布 `ActionDemo`，`packages/answer` 将动作演示投影为带创作者显示名的 `ReferenceMedia`，并由严格的 `LiveChatEvent` 以独立事件传输。前端解析器、状态机和聊天转录只保存并渲染安全外链卡；任何媒体失败都不影响回答正文。真实 authority-core 快照没有创作者补充时，正式环境不显示媒体区域；合成测试快照只用于证明链路。

**Tech Stack:** Node.js `24.15.0`、pnpm `11.20.0`、Next.js `16.2.12`、React `19.2.8`、TypeScript `6.0.3`、Zod `4.4.3`、Vitest `4.1.10`、Playwright；不新增依赖。

## Global Constraints

- 仅允许 `publicationState=published`、`availability=available`、`commercialContent=false`、`risk=ordinary` 的作品进入媒体事件。
- 首个切片只使用 `external-original`；`official-embed` 保留为后续独立批准切片，不生成 iframe。
- 原始链接必须是 `http` 或 `https`，前端使用新标签页、`noopener`/`noreferrer`，不自动打开外部站点。
- 医疗、疼痛、伤病、疾病或用药安全边界回答不发送媒体事件。
- 不下载、重新托管、解析或绕过抖音登录、验证码、反爬和播放器限制。
- 媒体事件是可选附加数据；媒体缺失、解析失败或渲染失败不能使主要回答失败。
- 不写 Cookie、Local Storage、Session Storage、IndexedDB、Cache Storage，不保存点击记录。
- 真实活动 `authority-core` 快照保持不变；合成媒体夹具不得冒充正式语料。
- 不提交 Git，不写凭证，不创建云资源。

---

### Task 1: 严格媒体事件合同

**Files:**
- Modify: `packages/contracts/src/live-chat.ts`
- Modify: `packages/contracts/src/live-chat.test.ts`
- Modify: `packages/contracts/src/index.ts`（如当前导出入口需要同步）

**Interfaces:**
- Consumes: `PublishedActionDemo` 的安全字段和既有 `LiveChatEvent` 标识字段。
- Produces: `LiveChatReferenceMedia`、`reference-media` 事件和严格解析合同。

- [x] **Step 1: 写失败合同测试**

覆盖：合法 `external-original` 卡片通过；未知字段、危险协议、`official-embed`、`unavailable`、商业/高风险标记和空标题被拒绝；事件的 `answerId`/`clientRequestId` 必须与当前回答一致。

- [ ] **Step 2: 运行聚焦测试观察失败**（未单独捕获初始失败；合同与测试在同一轮落地后直接观察到通过，保留为流程债务）

运行：`corepack pnpm exec vitest run packages/contracts/src/live-chat.test.ts`

预期：因 `reference-media` 类型和 schema 尚不存在而失败。

- [x] **Step 3: 实现最小严格合同**

新增媒体载荷字段：`mediaId`、`creatorName`、`title`、`summaryZh`、`purpose`、`originalUrl`、`playbackMode='external-original'`、`conflictState`（`aligned|different|not-applicable`）。事件保持 `answerId`、`clientRequestId`，并置于 `citation` 事件之后、`done` 事件之前。

- [x] **Step 4: 运行合同测试和类型检查**

运行：`corepack pnpm exec vitest run packages/contracts/src/live-chat.test.ts && corepack pnpm typecheck`

预期：合同测试通过，未知字段与危险协议失败闭合。

### Task 2: 知识上下文媒体投影与编排

**Files:**
- Modify: `packages/answer/src/types.ts`
- Modify: `packages/answer/src/knowledge-context.ts`
- Modify: `packages/answer/src/orchestrator.ts`
- Modify: `packages/answer/src/knowledge-context.test.ts`
- Modify: `packages/answer/src/orchestrator.test.ts`
- Modify: `apps/web/src/app/api/chat/route.ts`

**Interfaces:**
- Consumes: `KnowledgeSearchResponse.results[*].actionDemos` 和活动快照 `creators`。
- Produces: `ReferenceMedia[]`，以及在安全回答完成前发出的 `reference-media` 事件。

- [x] **Step 1: 写失败投影测试**

构造一个合成 `published` 创作者、一个可用 `external-original` 动作演示和一个过滤项，断言只投影合格作品，并把 `creatorId` 映射为 `displayedName`；医学安全边界和无匹配结果返回空媒体列表。

- [x] **Step 2: 写失败编排测试**

断言：普通回答顺序为 `status → delta/citation → reference-media（可选） → done`；安全边界没有媒体；模型失败时不发送媒体；未知媒体不会被模型事件伪造或注入。

- [x] **Step 3: 实现上下文投影**

扩展 `KnowledgeContextResult` 的 `matched` 分支，增加 `media`。`createKnowledgeContextProvider` 接受只读的创作者名称映射，按动作演示 ID 去重并只转换已发布、可用、普通风险、非商业、外链播放记录。缺失创作者映射的记录丢弃，不把 ID 当显示名。

- [x] **Step 4: 实现编排事件**

在模型流正常结束后、`done` 前发送媒体事件；仅当 `context.outcome='matched'` 且存在媒体时发送。媒体 schema 解析失败时丢弃该卡并继续 `done`，不把媒体错误升级为回答错误。

- [x] **Step 5: 接入运行时名称映射**

`createRuntimeDependencies` 从已加载快照生成 `creatorId -> displayedName` 的内存映射传入上下文提供者；不改变 authority-core 快照加载、检索权重或模型请求格式。

- [x] **Step 6: 运行 answer/API 聚焦测试**

运行：`corepack pnpm exec vitest run packages/answer packages/contracts/src/live-chat.test.ts tests/integration/live-chat-route.test.ts`

预期：普通回答媒体事件可验证，医疗和模型失败路径无媒体，现有引用校验保持通过。

### Task 3: 前端解析、状态与安全外链卡

**Files:**
- Modify: `apps/web/src/features/formal-shell/live-answer-reducer.ts`
- Modify: `apps/web/src/features/formal-shell/live-ndjson-parser.ts`
- Modify: `apps/web/src/features/formal-shell/chat-transcript.tsx`
- Create: `apps/web/src/features/formal-shell/reference-media.tsx`
- Create: `apps/web/src/features/formal-shell/reference-media.module.css`
- Modify: `tests/integration/live-ndjson-parser.test.ts`

**Interfaces:**
- Consumes: 严格 `reference-media` 事件。
- Produces: 完成回答状态中的 `media` 列表和可访问的外链卡。

- [x] **Step 1: 写失败解析与 reducer 测试**

覆盖：媒体事件只能在当前回答中被接受；重复 `mediaId` 去重；`done` 后媒体事件失败；停止、失败和过期代际不能写入媒体状态。

- [x] **Step 2: 实现解析与状态扩展**

为 parser 增加媒体事件顺序检查，为 reducer 增加 `media` 字段；初始值为空数组，旧响应不含媒体时保持兼容。

- [x] **Step 3: 实现安全卡片**

卡片显示标题、博主、用途、中文说明和“打开抖音原页面”；无封面使用低噪音占位，不加载外部图片。链接使用 `target='_blank'`、`rel='noreferrer noopener'` 和可读的屏幕阅读器名称。

- [x] **Step 4: 运行前端聚焦检查**

运行：`corepack pnpm exec vitest run tests/integration/live-ndjson-parser.test.ts && corepack pnpm typecheck && corepack pnpm lint`

预期：媒体卡不影响回答完成、停止和重试状态。

### Task 4: 浏览器验收与文档同步

**Files:**
- Modify: `tests/e2e/formal-shell.spec.ts`
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `docs/superpowers/specs/2026-08-06-wild-force-answer-media-supplement-design.md`

- [x] **Step 1: 增加桌面/移动浏览器断言**

在 `APP_ENV=test` 合成快照下验证 1440px、1024px、390px：媒体卡默认展开、无横向溢出、键盘可达、链接属性安全；医学边界、无媒体和模型失败不显示卡片；页面不产生外部自动请求。

- [x] **Step 2: 同步架构与视觉规范**

记录 `reference-media` 事件、媒体投影边界、外链降级策略、无封面占位和“媒体失败不影响回答”的失败语义；明确正式 authority-core 无创作者记录时不显示媒体。

- [x] **Step 3: 更新项目状态与机械合同**

只有在聚焦测试、完整 verify 和浏览器验收均通过后，才把 Slice 1 标记为 implemented；保留 Slice 2 官方嵌入和真实创作者审核为 No-Go。

- [x] **Step 4: 运行完整门槛**

运行：`corepack pnpm verify && git diff --check`

预期：所有已有门槛通过，集成测试数量按实际输出更新。

## Self-review

- 未引入 iframe、模型、数据库、外部请求或浏览器持久化。
- 主要回答链路仍由服务端证据和安全策略决定，媒体只是可选附加事件。
- 真实活动快照不因测试夹具而改变；没有把候选抖音作品标记为已审核。
- `official-embed`、图片/视频上传和动作识别均不在本计划范围内。
