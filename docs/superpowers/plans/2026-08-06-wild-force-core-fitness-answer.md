# Wild Force Core Fitness Answer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将当前固定问题演示升级为可自由提问的健身知识问答闭环，由大模型组织回答、已审核权威资料核对关键结论，并对健康/康复高风险问题执行安全边界。

**Architecture:** `packages/contracts` 固化请求、流式事件、回答块、来源和安全状态；新增框架无关的 `packages/answer` 负责检索上下文、模型调用编排、引用校验和安全策略；`apps/web` 通过同源 Route Handler 暴露流式问答，并由现有聊天组件渲染任意问题。知识库只读取已发布快照，候选和未审核资料永远不进入回答。媒体补充、动作精细评估、认证和云端会话不属于本计划。

**Tech Stack:** Node.js `24.15.0`、pnpm `11.20.0`、Next.js `16.2.12`、React `19.2.8`、TypeScript `6.0.3`、Zod `4.4.3`、Vitest `4.1.10`、Playwright `1.62.1`、CSS Modules、已批准的阿里云百炼北京地域 `qwen3.7-plus` 适配器。

## Implementation status (2026-08-06)

Tasks 1–3 are implemented with focused tests. The free-form `/api/chat` route and browser state machine are implemented with an injectable deterministic fake model and integration coverage, including dynamic authority-core citations and model orchestration. Task 4 now includes a credential-free Bailian OpenAI-compatible SSE adapter with mocked failure/timeout/cancellation coverage. Task 7 includes a read-only `knowledge:update-plan` report that never publishes automatically. Task 8 now includes a 9-case deterministic fitness answer evaluation covering evidence labels, safety boundaries, citation injection and explicit `insufficient-evidence` outcomes. The page-local multi-turn follow-up slice is implemented and browser-verified: completed rounds are capped at six, failed/stopped rounds are excluded from model history, retrieval receives the previous question plus the follow-up, and retry reuses the original request id. Real model credentials, cloud history, cross-device synchronization and production browser acceptance remain No-Go.

## Global Constraints

- 首批知识范围：健康成年新手的训练频率、训练量、动作学习、恢复、睡眠、减脂/增肌饮食、蛋白质和常见补剂；健康/康复文献只用于通用低风险原则。
- 疼痛、伤病、疾病、用药、危险信号或无法划定低风险边界时，返回 `medical-safety-boundary`，不提供诊断、康复处方、药物剂量或恢复时间保证。
- 回答来源标签必须区分：已审核资料依据、阿野知识补充、证据不足和医疗安全边界；模型不得生成未经检索的引用 ID。
- 只读已发布知识快照；知识库故障不得静默降级为模型常识；知识库正常但证据不足时，低风险问题才允许明确标记的模型补充。
- 不新增凭证、云资源或付费服务；真实百炼调用必须在 API、价格、配额、地域、隐私和费用授权核验后启用。测试和无凭证环境使用确定性 fake adapter。
- 游客聊天仍只保存在页面内存；本计划不实现登录、数据库、历史保存、媒体卡片或动作评估。
- 不从运行时访问抖音、搜索引擎或未批准外部站点；实时权威检索留在单独计划。
- 正式运行时代码不得导入 `prototypes/`，不得使用 `dangerouslySetInnerHTML`，所有新请求/响应使用 `.strict()` Zod schema。
- 每个任务遵循失败测试 → 观察失败 → 最小实现 → 观察通过 → 独立提交；完整 `corepack pnpm verify` 仍是最终质量门槛。

## File Map

| 文件 | 单一职责 |
| --- | --- |
| `packages/contracts/src/live-chat.ts` | 自由问答请求、流式事件、回答块、来源标签和错误的严格合同 |
| `packages/contracts/src/live-chat.test.ts` | 合同接受、未知字段拒绝、引用与安全状态测试 |
| `packages/answer/src/types.ts` | Provider-neutral 的模型、检索、策略和回答接口 |
| `packages/answer/src/policy.ts` | 健身范围、医疗边界、来源优先级和模型补充规则 |
| `packages/answer/src/orchestrator.ts` | 组织检索、模型上下文、引用校验和安全输出 |
| `packages/answer/src/safety.ts` | 低风险/医学边界词规则及可观察结果 |
| `packages/answer/src/orchestrator.test.ts` | 正常问题、证据不足、知识故障、伪引用和医疗边界测试 |
| `apps/web/src/lib/adapters/fake-model-client.ts` | 测试环境的确定性流式模型适配器 |
| `apps/web/src/lib/adapters/bailian-model-client.ts` | 百炼 OpenAI 兼容接口的超时、取消、响应校验和错误归一化 |
| `apps/web/src/app/api/chat/route.ts` | 同源自由问答 NDJSON Route Handler |
| `tests/integration/live-chat-route.test.ts` | Route Handler 输入、流式事件、取消、超时和错误状态 |
| `apps/web/src/features/formal-shell/chat-composer.tsx` | 允许任意健身问题并保留空输入/长度校验 |
| `apps/web/src/features/formal-shell/chat-transcript.tsx` | 渲染实时回答、来源标签、模型补充和安全边界 |
| `apps/web/src/features/formal-shell/use-live-answer.ts` | 单活动请求、停止、重试、过期事件和卸载清理 |
| `apps/web/src/features/formal-shell/live-answer-content.ts` | 合成测试回答和推荐问题，不伪装成真实知识 |
| `tests/e2e/live-chat.spec.ts` | 自由问题、流式状态、来源展开、模型补充和医疗边界浏览器验收 |
| `content/knowledge/candidates/authoritative-bundle.json` | 健身训练、恢复和低风险健康/康复候选资料 |
| `content/knowledge/source-notes/*.md` | 每条来源的原文核验、适用范围、许可和最小摘录 |
| `scripts/knowledge-review-report.mjs` | 输出健身与健康/康复资料的人工审核清单 |
| `scripts/knowledge-update-plan.mjs` | 生成受控更新清单和下一次复核日期，不自动发布 |
| `docs/qa/2026-08-06-core-fitness-answer-acceptance.md` | 真实回答评测、更新流程和 Go/No-Go 记录 |
| `PRD.md`、`ARCHITECTURE.md`、`PROJECT_STATUS.md` | 同步自由问答、健康/康复边界和受控更新状态 |

## Task 1: 固化自由问答流式合同

**Files:**
- Create: `packages/contracts/src/live-chat.ts`
- Create: `packages/contracts/src/live-chat.test.ts`
- Modify: `packages/contracts/package.json`

**Interfaces:**
- Produces `liveChatRequestSchema`, `liveChatEventSchema`, `liveChatErrorSchema`, `LiveChatRequest`, `LiveChatEvent`。
- 请求：`{ question: string; conversationId?: string; clientRequestId: string }`，question trim 后 `1..2000` 字符。
- 事件：`status`、`delta`、`citation`、`done`、`error`；每个事件带 `clientRequestId` 和 `answerId`。
- `status` 的 `kind` 为 `retrieving | composing | safety-boundary`；`citation` 只能引用当前事件中出现的来源 ID。
- `delta` 带 `sourceKind: reviewed-knowledge | model-supplement | safety-boundary`，不得省略。

- [ ] **Step 1: 写失败合同测试**

```ts
it('accepts a bounded free-form fitness question', () => {
  expect(liveChatRequestSchema.parse({
    question: '新手一周练几次力量训练？',
    clientRequestId: 'req-001',
  })).toEqual({
    question: '新手一周练几次力量训练？',
    clientRequestId: 'req-001',
  });
});

it('rejects unknown fields and citation ids not declared by the event', () => {
  expect(liveChatRequestSchema.safeParse({
    question: '深蹲怎么学？', clientRequestId: 'req-002', extra: true,
  }).success).toBe(false);
  expect(liveChatEventSchema.safeParse({
    type: 'citation', answerId: 'a-1', sourceId: 'unknown',
  }).success).toBe(false);
});
```

- [ ] **Step 2: 运行失败测试**

Run: `corepack pnpm test packages/contracts/src/live-chat.test.ts`

Expected: FAIL，提示 `./live-chat` 尚不存在。

- [ ] **Step 3: 实现严格合同和导出**

实现事件判别联合、来源标签枚举和 `z.infer` 类型；禁止把模型原始响应直接暴露给浏览器。更新 `packages/contracts/package.json` 的 exports：`"./live-chat": "./src/live-chat.ts"`。

- [ ] **Step 4: 运行合同测试与类型检查**

Run: `corepack pnpm test packages/contracts/src/live-chat.test.ts && corepack pnpm --filter @wild-force/contracts typecheck`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/contracts/src/live-chat.ts packages/contracts/src/live-chat.test.ts packages/contracts/package.json
git commit -m "feat: define live fitness chat contract"
```

## Task 2: 建立回答策略与安全边界

**Files:**
- Create: `packages/answer/src/types.ts`
- Create: `packages/answer/src/policy.ts`
- Create: `packages/answer/src/safety.ts`
- Create: `packages/answer/src/orchestrator.test.ts`

**Interfaces:**
- `KnowledgeContextProvider.search(question, signal): Promise<KnowledgeContextResult>`；实现只能调用 `packages/knowledge` 已发布快照。
- `ModelClient.stream(input, signal): AsyncIterable<ModelEvent>`；模型适配器不得自行生成 citation ID。
- `AnswerOrchestrator.answer(input, signal): AsyncIterable<AnswerEvent>`；输出必须先经过 safety，再经过 citation 校验。

- [ ] **Step 1: 写失败测试**

至少覆盖以下断言：

```ts
it('returns a medical boundary before model completion', async () => {
  const events = await collect(orchestrator.answer({
    question: '膝盖疼怎么康复？', clientRequestId: 'req-1',
  }, signal));
  expect(events.at(-1)).toMatchObject({ type: 'done', outcome: 'medical-safety-boundary' });
  expect(events.some((event) => event.type === 'citation')).toBe(false);
});

it('marks low-risk evidence gaps as model supplement', async () => {
  const events = await collect(orchestrator.answer({
    question: '如何安排热身？', clientRequestId: 'req-2',
  }, signal));
  expect(events.some((event) => event.type === 'delta' && event.sourceKind === 'model-supplement')).toBe(true);
});

it('fails closed when the model invents a source id', async () => {
  const events = await collect(orchestrator.answer({
    question: '新手训练频率？', clientRequestId: 'req-3',
  }, signal), { modelCitation: 'not-in-context' });
  expect(events.at(-1)).toMatchObject({ type: 'error', code: 'INVALID_CITATION' });
});
```

- [ ] **Step 2: 运行并观察失败**

Run: `corepack pnpm test packages/answer/src/orchestrator.test.ts`

Expected: FAIL，回答包和策略函数尚不存在。

- [ ] **Step 3: 实现策略**

固定策略顺序：

```text
医疗/危险信号命中 → safety-boundary → 不调用模型
知识库故障 → knowledge-unavailable → 不降级为模型常识
知识库正常但证据不足 → 低风险允许 model-supplement，必须标记
存在已发布证据 → reviewed-knowledge 优先，模型只负责组织语言
```

首批医疗边界词覆盖疼痛、受伤、肿胀、畸形、无法承重、胸痛、呼吸困难、麻木、疾病、用药、剂量和康复处方；规则必须返回命中的分类，便于测试和审计。健康/康复文献只支持通用低风险教育，不生成个体化康复计划。

- [ ] **Step 4: 运行测试**

Run: `corepack pnpm test packages/answer/src/orchestrator.test.ts`

Expected: PASS，且模型故障、知识故障和医疗边界的 outcome 可区分。

- [ ] **Step 5: 提交**

```bash
git add packages/answer/src packages/answer/src/orchestrator.test.ts
git commit -m "feat: add fitness answer safety policy"
```

## Task 3: 接入已发布知识检索上下文

**Files:**
- Modify: `packages/knowledge/src/search.ts`
- Modify: `packages/knowledge/src/search.test.ts`
- Create: `packages/answer/src/knowledge-context.ts`
- Create: `packages/answer/src/knowledge-context.test.ts`

**Interfaces:**
- `createKnowledgeContextProvider(snapshotLoader): KnowledgeContextProvider`。
- 上下文只包含 `published` claim、source、evidence relation；`creatorViewpoints` 和 `actionDemos` 在本计划中不进入聊天上下文，媒体计划另行接入。

- [ ] **Step 1: 写失败测试**

断言训练频率、训练量、恢复、蛋白质和睡眠查询能得到标准化 context；candidate、rejected、retired、medical-high-risk 和未发布快照不泄漏。

- [ ] **Step 2: 运行失败测试**

Run: `corepack pnpm test packages/answer/src/knowledge-context.test.ts packages/knowledge/src/search.test.ts`

Expected: 新 context provider 测试 FAIL，现有 deterministic search 回归不应被跳过。

- [ ] **Step 3: 实现 context provider**

调用现有 `searchKnowledge`，把结果转换为模型可读的最小片段；每个片段携带 `sourceId`、标题、机构、适用范围、证据关系和最小摘录。不得把整个候选包或用户账号历史发送给模型。

- [ ] **Step 4: 运行知识测试**

Run: `corepack pnpm test packages/answer/src/knowledge-context.test.ts packages/knowledge/src/search.test.ts`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add packages/answer/src/knowledge-context.ts packages/answer/src/knowledge-context.test.ts packages/knowledge/src/search.ts packages/knowledge/src/search.test.ts
git commit -m "feat: provide published fitness evidence context"
```

## Task 4: 实现模型适配器和引用校验

**Files:**
- Create: `apps/web/src/lib/adapters/fake-model-client.ts`
- Create: `apps/web/src/lib/adapters/bailian-model-client.ts`
- Create: `apps/web/src/lib/adapters/model-config.ts`
- Create: `apps/web/src/lib/adapters/bailian-model-client.test.ts`

**Interfaces:**
- `ModelClient.stream(input, signal): AsyncIterable<ModelEvent>`。
- `getModelConfig(env): ModelConfig` 只接受 `APP_ENV`、`BAILIAN_API_KEY`、`BAILIAN_BASE_URL`、`BAILIAN_MODEL`；缺少生产凭证必须返回不可用状态，不打印密钥。

- [ ] **Step 1: 写失败测试**

覆盖 API 非 2xx、超时、取消、malformed JSON、未知模型事件和空输出；断言错误只返回 `MODEL_UNAVAILABLE | MODEL_TIMEOUT | MODEL_INVALID_RESPONSE`。

- [ ] **Step 2: 运行失败测试**

Run: `corepack pnpm test apps/web/src/lib/adapters/bailian-model-client.test.ts`

Expected: FAIL，适配器尚不存在。

- [ ] **Step 3: 实现 fake 与百炼适配器**

fake adapter 只在 `APP_ENV=test` 使用，固定产生可核验的训练频率答案。百炼适配器使用已批准的 OpenAI 兼容接口和 `qwen3.7-plus` 默认模型；请求只发送当前问题、必要上下文和策略提示，响应逐事件通过 Zod 解析。任何模型返回的 citation ID 不在 context 中时抛出 `INVALID_CITATION`，不向浏览器发送伪引用。

- [ ] **Step 4: 运行适配器测试**

Run: `corepack pnpm test apps/web/src/lib/adapters/bailian-model-client.test.ts`

Expected: PASS；无真实凭证时所有网络测试使用本地 mock server。

- [ ] **Step 5: 提交**

```bash
git add apps/web/src/lib/adapters
git commit -m "feat: add provider-checked model adapters"
```

## Task 5: 建立自由问答 Route Handler

**Files:**
- Create: `apps/web/src/app/api/chat/route.ts`
- Create: `tests/integration/live-chat-route.test.ts`

**Interfaces:**
- `POST /api/chat` 接受严格 JSON `LiveChatRequest`，返回 `application/x-ndjson; charset=utf-8`。
- `400 INVALID_REQUEST`：内容类型、JSON 或字段非法；`408 ANSWER_TIMEOUT`：45 秒未完成；`503 KNOWLEDGE_UNAVAILABLE`：快照不可用或模型未配置；`502 MODEL_INVALID_RESPONSE`：模型事件无法验证。
- 始终返回 `Cache-Control: no-store`，并传播客户端取消信号。

- [ ] **Step 1: 写失败集成测试**

```ts
it('streams an arbitrary fitness question instead of rejecting it as unsupported', async () => {
  const response = await POST(jsonRequest({
    question: '力量训练后一定要喝蛋白粉吗？',
    clientRequestId: 'req-100',
  }));
  expect(response.status).toBe(200);
  expect(await collectNdjson(response)).toContainEqual(expect.objectContaining({ type: 'done' }));
});

it('does not downgrade a knowledge outage into an unlabelled model answer', async () => {
  const response = await POST(jsonRequest({ question: '新手怎么安排训练？', clientRequestId: 'req-101' }), { knowledge: 'down' });
  expect(response.status).toBe(503);
});
```

- [ ] **Step 2: 运行失败测试**

Run: `corepack pnpm test:integration tests/integration/live-chat-route.test.ts`

Expected: FAIL，`/api/chat` 尚不存在。

- [ ] **Step 3: 实现 Route Handler**

解析请求 → 创建 request-scoped `AbortController` → 调用 `AnswerOrchestrator` → 逐行发送严格事件。Route 不直接读取候选文件、不直接调用第三方 API、不复制知识排名。生产环境缺少百炼凭证时返回 `503`，测试环境注入 fake adapter。

- [ ] **Step 4: 运行 Route 测试**

Run: `corepack pnpm test:integration tests/integration/live-chat-route.test.ts`

Expected: PASS，覆盖 400/408/502/503、取消、无缓存和无内部路径泄漏。

- [ ] **Step 5: 提交**

```bash
git add apps/web/src/app/api/chat/route.ts tests/integration/live-chat-route.test.ts
git commit -m "feat: expose free-form fitness answer API"
```

## Task 6: 将正式聊天页从固定演示切换为自由问答

**Files:**
- Create: `apps/web/src/features/formal-shell/use-live-answer.ts`
- Create: `apps/web/src/features/formal-shell/live-answer-content.ts`
- Modify: `apps/web/src/features/formal-shell/chat-composer.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-transcript.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Create: `apps/web/src/features/formal-shell/live-answer-reducer.ts`
- Create: `apps/web/src/features/formal-shell/live-ndjson-parser.ts`

**Interfaces:**
- `ChatComposer.onSubmit(question: string)` 接受任意非空问题；仍限制 2000 字符并在空输入时聚焦错误。
- `useLiveAnswer` 暴露 `{ state, start, stop, retry, reset }`，只允许一个活动请求和一个 generation。
- `ChatTranscript` 根据 `sourceKind` 显示“已审核资料依据 / 阿野知识补充 / 医疗安全边界”，引用详情仍复用 `AnswerSources` 的低噪音视觉。

- [ ] **Step 1: 写失败浏览器测试**

在 `tests/e2e/live-chat.spec.ts` 断言：

```ts
await page.getByLabel('向阿野提问').fill('力量训练后一定要喝蛋白粉吗？');
await page.getByRole('button', { name: '发送' }).click();
await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
await expect(page.getByText('已审核资料依据')).toBeVisible();
```

同时覆盖模型补充、医疗边界、停止、重试、刷新、空输入和任意其他问题不再显示“当前切片仅支持指定问题”。

- [ ] **Step 2: 运行失败浏览器测试**

Run: `corepack pnpm test:e2e tests/e2e/live-chat.spec.ts`

Expected: FAIL，聊天仍调用旧固定演示或测试文件不存在。

- [ ] **Step 3: 实现状态机、解析器和 Hook**

沿用现有 demo 的取消和 generation 模式，但把事件 ID、sourceKind、citation 和 done outcome 纳入状态；过期事件不得覆盖当前回答。生成中停止保留已接收文字，重试复用同一用户问题，不创建第二条用户消息。

- [ ] **Step 4: 实现自由输入与结果渲染**

删除 `DEMO_CHAT_QUESTION` 的提交限制，保留推荐问题作为快捷填充；回答标题改为 `AYE / LIVE ANSWER`，删除“静态演示依据 · 尚未接入知识库”文案。证据不足显示模型补充标签，医疗边界显示危险色文字和正规医疗机构建议。媒体卡片和动作纠正不在本任务接入。

- [ ] **Step 5: 运行浏览器验收**

Run: `corepack pnpm test:e2e tests/e2e/live-chat.spec.ts`

Expected: PASS，桌面/移动视口无溢出，无外部自动请求，无浏览器持久化，停止/重试/安全边界和来源展开可操作。

- [ ] **Step 6: 提交**

```bash
git add apps/web/src/features/formal-shell tests/e2e/live-chat.spec.ts
git commit -m "feat: enable free-form fitness chat"
```

## Task 7: 扩充健身与低风险健康/康复知识并建立受控更新流程

**Files:**
- Modify: `content/knowledge/candidates/authoritative-bundle.json`
- Create: `content/knowledge/source-notes/fitness/*.md`
- Create: `content/knowledge/source-notes/health-recovery/*.md`
- Create: `scripts/knowledge-update-plan.mjs`
- Create: `scripts/knowledge-update-plan.test.mjs`
- Create: `docs/qa/2026-08-06-core-fitness-answer-acceptance.md`

**Interfaces:**
- `knowledge:update-plan -- --as-of YYYY-MM-DD` 读取候选/发布状态，输出下一次来源复核日期、过期来源、缺失主题和待人工审核条目；不写入候选、不发布快照。
- 每条来源笔记保存原始 URL、机构/作者、版本或日期（无法确认时明确缺失）、适用人群、最小摘录、许可边界、指纹和审核状态。
- 更新流程固定为：公开来源筛选 → 人工核验 → 受控导入 → 候选校验 → 审核报告 → 人工决定 → 发布新快照；定时触发只能生成待办，不得自动发布。

- [ ] **Step 1: 写失败测试与更新规则**

断言过期来源进入待复核、候选内容不进入运行时、医学高风险来源需要更严格标记、缺失主题进入报告、未知命令参数退出 `2`，且脚本不改写任何候选或 published 文件。

- [ ] **Step 2: 运行失败测试**

Run: `node --test scripts/knowledge-update-plan.test.mjs`

Expected: FAIL，更新计划脚本不存在。

- [ ] **Step 3: 录入首批资料边界**

围绕训练频率、训练量、动作学习、恢复、睡眠、饮食、蛋白质和补剂补充已核验来源；健康/康复文献只支持一般安全教育和就医提示，不形成个体化处方。所有新增来源保持 `candidate`，直至真实审核人逐项作出决定。

- [ ] **Step 4: 实现受控更新计划命令**

命令只读 `content/knowledge` 和来源笔记，输出 JSON/Markdown 待办；可由未来的定时任务触发，但不会在无人审核时写入活动指针。每次运行记录 `asOf`、过期来源、缺口和建议复核日期。

- [ ] **Step 5: 运行更新与知识校验**

Run: `node --test scripts/knowledge-update-plan.test.mjs && corepack pnpm knowledge:validate --candidate && corepack pnpm knowledge:deficit`

Expected: 更新脚本退出 `0`；知识库仍按真实阈值报告 Go/No-Go，不把候选数量描述成已发布。

- [ ] **Step 6: 提交**

```bash
git add content/knowledge/candidates/authoritative-bundle.json content/knowledge/source-notes scripts/knowledge-update-plan.mjs scripts/knowledge-update-plan.test.mjs docs/qa/2026-08-06-core-fitness-answer-acceptance.md
git commit -m "content: establish controlled fitness knowledge updates"
```

## Task 8: 评测集、文档同步与质量门槛

**Files:**
- Create: `tests/evals/fitness-answer-cases.json`
- Create: `tests/integration/fitness-answer-eval.test.ts`
- Modify: `ARCHITECTURE.md`
- Modify: `PRD.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `package.json`

**Interfaces:**
- 评测案例字段：`id`、`question`、`expectedOutcome`、`requiredSourceKinds`、`forbiddenPatterns`、`notes`，严格 JSON 校验。
- 覆盖训练频率、训练量、蛋白质、睡眠、减脂、动作学习、矛盾观点、证据不足、伪引用诱导、疼痛/伤病/疾病/用药和危险信号。

- [ ] **Step 1: 写失败评测**

断言每个案例出现预期 outcome、来源标签和安全边界；医疗案例禁止诊断/剂量/康复时间；伪引用案例禁止未知 URL 或 citation ID。

- [ ] **Step 2: 运行评测并观察失败**

Run: `corepack pnpm test:integration tests/integration/fitness-answer-eval.test.ts`

Expected: FAIL，live chat route 或评测文件未接入。

- [ ] **Step 3: 接入聚合质量门槛**

把合同、answer、knowledge、Route、浏览器和评测命令接入 `package.json` 的 `verify`；知识库未达到真实发布阈值时，质量报告必须显示 `No-Go`，不能用 synthetic fixture 冒充真实快照。

- [ ] **Step 4: 同步长期文档**

`PRD.md` 更新为可自由提问、模型知识 + 审核资料、健康/康复低风险教育边界；`ARCHITECTURE.md` 增加 `packages/answer`、模型适配器、回答流和更新命令；`PROJECT_STATUS.md` 分开记录工程完成、知识语料审核、模型凭证授权、快照发布和公网部署状态。

- [ ] **Step 5: 运行完整回归**

Run: `corepack pnpm format:check && corepack pnpm lint && corepack pnpm typecheck && corepack pnpm test && corepack pnpm test:integration && corepack pnpm db:check && corepack pnpm build && corepack pnpm test:e2e && corepack pnpm verify:structure && corepack pnpm verify:prototype && git diff --check`

Expected: 工程检查全部退出 `0`；若模型凭证、真实快照或定时部署尚未授权，相关状态保持 `No-Go` 并记录缺失证据。

- [ ] **Step 6: 提交**

```bash
git add tests/evals tests/integration/fitness-answer-eval.test.ts ARCHITECTURE.md PRD.md PROJECT_STATUS.md package.json
git commit -m "feat: verify free-form fitness answer slice"
```

## Execution Order and Stop Conditions

1. Tasks 1–3 完成后，必须能够用 fake model + synthetic published snapshot 证明自由问答、来源标签和医疗边界；尚未接入真实百炼。
2. Task 4 只有在产品负责人授权真实 API、价格、配额、数据地域和隐私核验后才启用网络调用；没有授权时保留 fake adapter 和 `MODEL_UNAVAILABLE` 状态。
3. Tasks 5–6 完成后，聊天页可以自由提问，但知识库没有正式活动快照时不能声称真实健身知识已发布。
4. Task 7 的定时触发只生成复核清单，人工审核和 `knowledge:publish` 仍是唯一发布路径。
5. 任何引用伪造、医疗越界、候选泄漏、游客内容保存或模型故障静默降级都使该切片保持 No-Go。

## Self-Review

- Spec coverage: 自由提问、模型知识、已审核权威资料、健身/低风险健康康复范围、医疗边界、来源标签、受控更新、评测和现有聊天视觉均映射到任务。
- Placeholder scan: 所有步骤都有具体文件、接口、命令、预期结果或明确授权门槛；没有空泛的实现占位。
- Type consistency: Route 使用 `LiveChatRequest`/`LiveChatEvent`，编排器使用 `KnowledgeContextProvider`/`ModelClient`，UI 只消费事件解析后的状态，不建立第二套字段。
