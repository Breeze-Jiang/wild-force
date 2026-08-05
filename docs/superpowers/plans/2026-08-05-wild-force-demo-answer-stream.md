# Wild Force Demo Answer Stream Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在正式 `/chat` 页面实现一个只回答“新手一周练几次力量训练合适？”的本地确定性流式演示，并完整证明停止、失败、重试、来源、复制、反馈和四视口边界。

**Architecture:** `packages/contracts` 定义严格的请求与 NDJSON 事件合同；同源 Node.js Route Handler 只发送本地静态内容；客户端以纯解析器和 reducer 验证顺序并管理 `idle / generating / stopped / failed / complete` 状态。`ChatWelcome` 只负责编排既有身份和侧边栏，新拆分的 composer、transcript、sources 和 actions 组件负责各自交互，所有数据只存在 React 内存。

**Tech Stack:** Node.js `24.15.0`、pnpm `11.20.0`、Next.js `16.2.12`、React `19.2.8`、TypeScript `6.0.3`、Zod `4.4.3`、Vitest `4.1.10`、Playwright `1.62.1`、CSS Modules。

## Global Constraints

- 唯一支持的问题必须精确归一化为 `新手一周练几次力量训练合适？`；其他非空问题停留在欢迎页，且不得发起请求或创建回答节点。
- 只使用同源 `POST /api/chat/demo` 和静态演示内容；不得接入真实模型、知识库、数据库、队列、外部搜索、凭证、环境变量或付费服务。
- 不新增依赖，不新增 `packages/contracts/src/index.ts`，正式运行时代码不得导入 `prototypes/`。
- 请求格式错误返回 `400`；合法但不支持的问题返回 `422`；成功响应为 `application/x-ndjson; charset=utf-8` 且带 `Cache-Control: no-store`。
- 成功流必须依次包含开始事件、索引 `0 / 1 / 2` 的三段回答、恰好两条来源和完成事件；失败流在索引 `0` 后结束于受控错误。
- 解析器必须拒绝未知字段、未知事件、超过 32 KiB 的单行、超过 16 个事件、重复或不匹配的回答 ID、乱序块、提前来源和无来源完成。
- 问题、回答、来源展开和反馈只存在 React 页面内存；不得写 Cookie、Local Storage、Session Storage、IndexedDB 或 Cache Storage。
- 来源链接仅在用户点击时以新标签页打开，并同时使用 `target="_blank"` 和 `rel="noreferrer noopener"`；流内容只能按纯文本渲染。
- 保留现有身份归一化、桌面侧栏、移动焦点陷阱、低动效和门户 WebGL 清理行为；不得重设计已批准页面。
- 每项实现均遵循失败测试 → 观察失败 → 最小实现 → 观察通过 → 提交；最终关键门槛仍为 `corepack pnpm verify`。

---

## File Map

| 文件 | 单一职责 |
| --- | --- |
| `packages/contracts/src/demo-chat.ts` | 请求、错误、回答块、来源和五类流事件的严格 Zod 合同 |
| `packages/contracts/src/demo-chat.test.ts` | 合同接受、拒绝和未知字段测试 |
| `packages/contracts/package.json` | 只增加 `./demo-chat` 子路径导出 |
| `apps/web/src/features/formal-shell/demo-answer-content.ts` | 服务端本地批准回答和两条静态来源 |
| `apps/web/src/app/api/chat/demo/route.ts` | 请求验证、可取消定时和 NDJSON 流输出 |
| `tests/integration/demo-chat-route.test.ts` | Route Handler 的状态码、事件顺序、响应头和取消行为 |
| `apps/web/src/features/formal-shell/demo-answer-reducer.ts` | 纯状态机、代际隔离和事件转换 |
| `apps/web/src/features/formal-shell/demo-ndjson-parser.ts` | 分块解码、Zod 校验和事件序列约束 |
| `tests/integration/demo-answer-state.test.ts` | reducer 与解析器的成功、失败、停止和恶意顺序测试 |
| `apps/web/src/features/formal-shell/use-demo-answer.ts` | 单一 AbortController、请求代际、停止、重试和卸载清理 |
| `apps/web/src/features/formal-shell/chat-composer.tsx` | 输入、资格校验、发送/停止和字段错误 |
| `apps/web/src/features/formal-shell/chat-transcript.tsx` | 欢迎态、单一问题和渐进回答阅读列 |
| `apps/web/src/features/formal-shell/answer-sources.tsx` | 默认折叠的两条静态来源 |
| `apps/web/src/features/formal-shell/answer-actions.tsx` | 复制、点赞、点踩和本地反馈对话框 |
| `apps/web/src/features/formal-shell/chat-welcome.tsx` | 身份、侧边栏、新建对话和回答流的高层编排 |
| `apps/web/src/features/formal-shell/chat-welcome.module.css` | 既有 Token 下的阅读列、流状态、来源和对话框样式 |
| `apps/web/src/app/chat/page.tsx` | 服务端解析 `identity` 和受控 `demo=failure` 查询 |
| `tests/e2e/formal-shell.spec.ts` | 四项目真实浏览器验收与原有外壳回归 |
| `scripts/verify-project-contracts.mjs` | 机械保护演示流与真实服务的表述边界 |
| `ARCHITECTURE.md`、`DESIGN.md`、`PROJECT_STATUS.md` | 同步已实现接口、视觉状态和诚实交付状态 |
| `docs/qa/2026-08-05-demo-answer-stream-acceptance.md` | 最终实测命令、结果、未测项和剩余风险 |

---

### Task 1: 严格共享合同

**Files:**
- Create: `packages/contracts/src/demo-chat.ts`
- Create: `packages/contracts/src/demo-chat.test.ts`
- Modify: `packages/contracts/package.json`

**Interfaces:**
- Consumes: `z` from `zod@4.4.3`。
- Produces: `DEMO_CHAT_QUESTION`、`DEMO_ANSWER_ID`、`demoChatRequestSchema`、`demoChatErrorSchema`、`demoAnswerBlockSchema`、`demoSourceSchema`、`demoChatEventSchema` 及其 `z.infer` 类型；通过 `@wild-force/contracts/demo-chat` 导入。

- [ ] **Step 1: 写合同失败测试**

在 `packages/contracts/src/demo-chat.test.ts` 写入以下测试：

```ts
import { describe, expect, it } from 'vitest';
import {
  DEMO_ANSWER_ID,
  DEMO_CHAT_QUESTION,
  demoChatEventSchema,
  demoChatRequestSchema,
} from './demo-chat';

const block = {
  id: 'conclusion',
  kind: 'lead',
  paragraphs: ['结论', '解释'],
  bullets: [],
} as const;

const source = {
  id: 'who-2020',
  institution: 'World Health Organization',
  title: 'WHO guidelines on physical activity and sedentary behaviour',
  publication: '25 November 2020',
  sourceType: 'public-health guideline',
  url: 'https://www.who.int/publications/i/item/9789240015128',
  identifier: 'ISBN 9789240015128',
  supportedClaim: '成年人每周至少两天进行主要肌群强化活动。',
} as const;

describe('demoChatRequestSchema', () => {
  it('trims and accepts the exact strict request shape', () => {
    expect(
      demoChatRequestSchema.parse({
        question: ` ${DEMO_CHAT_QUESTION} `,
        scenario: 'success',
      }),
    ).toEqual({ question: DEMO_CHAT_QUESTION, scenario: 'success' });
  });

  it.each([
    {},
    { question: '', scenario: 'success' },
    { question: DEMO_CHAT_QUESTION, scenario: 'other' },
    { question: DEMO_CHAT_QUESTION, scenario: 'success', secret: true },
  ])('rejects invalid or unknown request fields: %j', (value) => {
    expect(demoChatRequestSchema.safeParse(value).success).toBe(false);
  });
});

describe('demoChatEventSchema', () => {
  it.each([
    { type: 'answer-start', answerId: DEMO_ANSWER_ID, evidenceKind: 'static-demo' },
    { type: 'answer-block', answerId: DEMO_ANSWER_ID, index: 0, block },
    { type: 'answer-sources', answerId: DEMO_ANSWER_ID, sources: [source, { ...source, id: 'acsm-2009' }] },
    { type: 'answer-complete', answerId: DEMO_ANSWER_ID },
    {
      type: 'answer-error',
      answerId: DEMO_ANSWER_ID,
      code: 'DEMO_STREAM_INTERRUPTED',
      message: '本地演示流已中断，请重试。',
    },
  ])('accepts event variant %j', (event) => {
    expect(demoChatEventSchema.safeParse(event).success).toBe(true);
  });

  it('rejects unknown event fields and types', () => {
    expect(
      demoChatEventSchema.safeParse({
        type: 'answer-complete',
        answerId: DEMO_ANSWER_ID,
        html: '<script>alert(1)</script>',
      }).success,
    ).toBe(false);
    expect(demoChatEventSchema.safeParse({ type: 'token' }).success).toBe(false);
  });
});
```

- [ ] **Step 2: 运行测试并确认因模块不存在而失败**

Run: `corepack pnpm vitest run packages/contracts/src/demo-chat.test.ts`

Expected: FAIL，错误包含 `Cannot find module './demo-chat'`。

- [ ] **Step 3: 写最小严格合同并增加子路径导出**

在 `packages/contracts/src/demo-chat.ts` 定义：

```ts
import { z } from 'zod';

export const DEMO_CHAT_QUESTION = '新手一周练几次力量训练合适？' as const;
export const DEMO_ANSWER_ID = 'training-frequency-v1' as const;

export const demoChatRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    scenario: z.enum(['success', 'failure']),
  })
  .strict();

export const demoChatErrorSchema = z
  .object({
    error: z.enum(['INVALID_REQUEST', 'UNSUPPORTED_QUESTION']),
    message: z.string().min(1),
  })
  .strict();

export const demoAnswerBlockSchema = z
  .object({
    id: z.enum(['conclusion', 'getting-started', 'adjustment']),
    kind: z.enum(['lead', 'section', 'boundary']),
    title: z.string().min(1).optional(),
    paragraphs: z.array(z.string().min(1)).max(2),
    bullets: z.array(z.string().min(1)).max(4),
  })
  .strict();

export const demoSourceSchema = z
  .object({
    id: z.enum(['who-2020', 'acsm-2009']),
    institution: z.string().min(1),
    title: z.string().min(1),
    publication: z.string().min(1),
    sourceType: z.string().min(1),
    url: z.url(),
    identifier: z.string().min(1),
    supportedClaim: z.string().min(1),
  })
  .strict();

const startEventSchema = z
  .object({
    type: z.literal('answer-start'),
    answerId: z.literal(DEMO_ANSWER_ID),
    evidenceKind: z.literal('static-demo'),
  })
  .strict();
const blockEventSchema = z
  .object({
    type: z.literal('answer-block'),
    answerId: z.literal(DEMO_ANSWER_ID),
    index: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    block: demoAnswerBlockSchema,
  })
  .strict();
const sourcesEventSchema = z
  .object({
    type: z.literal('answer-sources'),
    answerId: z.literal(DEMO_ANSWER_ID),
    sources: z.tuple([demoSourceSchema, demoSourceSchema]),
  })
  .strict();
const completeEventSchema = z
  .object({ type: z.literal('answer-complete'), answerId: z.literal(DEMO_ANSWER_ID) })
  .strict();
const errorEventSchema = z
  .object({
    type: z.literal('answer-error'),
    answerId: z.literal(DEMO_ANSWER_ID),
    code: z.literal('DEMO_STREAM_INTERRUPTED'),
    message: z.literal('本地演示流已中断，请重试。'),
  })
  .strict();

export const demoChatEventSchema = z.discriminatedUnion('type', [
  startEventSchema,
  blockEventSchema,
  sourcesEventSchema,
  completeEventSchema,
  errorEventSchema,
]);

export type DemoChatRequest = z.infer<typeof demoChatRequestSchema>;
export type DemoChatError = z.infer<typeof demoChatErrorSchema>;
export type DemoAnswerBlock = z.infer<typeof demoAnswerBlockSchema>;
export type DemoSource = z.infer<typeof demoSourceSchema>;
export type DemoChatEvent = z.infer<typeof demoChatEventSchema>;
```

在 `packages/contracts/package.json` 的 `exports` 中加入且只加入：

```json
"./demo-chat": "./src/demo-chat.ts"
```

- [ ] **Step 4: 运行合同测试、类型检查和格式检查**

Run: `corepack pnpm vitest run packages/contracts/src/demo-chat.test.ts && corepack pnpm --filter @wild-force/contracts typecheck && corepack pnpm format:check`

Expected: 三项均退出 `0`，Vitest 报告全部合同用例 PASS。

- [ ] **Step 5: 提交共享合同**

```bash
git add packages/contracts/package.json packages/contracts/src/demo-chat.ts packages/contracts/src/demo-chat.test.ts
git commit -m "feat: add demo chat stream contracts"
```

---

### Task 2: 静态回答内容与可取消 NDJSON Route Handler

**Files:**
- Create: `apps/web/src/features/formal-shell/demo-answer-content.ts`
- Create: `apps/web/src/app/api/chat/demo/route.ts`
- Create: `tests/integration/demo-chat-route.test.ts`

**Interfaces:**
- Consumes: `DemoChatRequest`、`DemoChatEvent`、`DEMO_CHAT_QUESTION` from `@wild-force/contracts/demo-chat`。
- Produces: `DEMO_ANSWER_BLOCKS`（固定长度 3）、`DEMO_SOURCES`（固定长度 2）、`POST(request: Request): Promise<Response>` 和供集成测试注入零延迟的 `createDemoChatResponse(payload, signal, delay)`。

- [ ] **Step 1: 写 Route Handler 失败集成测试**

在 `tests/integration/demo-chat-route.test.ts` 覆盖以下断言：

```ts
import { describe, expect, it, vi } from 'vitest';
import { DEMO_CHAT_QUESTION } from '@wild-force/contracts/demo-chat';
import { createDemoChatResponse, POST } from '../../apps/web/src/app/api/chat/demo/route';

const request = (body: string, signal?: AbortSignal) =>
  new Request('http://localhost/api/chat/demo', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    signal,
  });

const events = async (response: Response) =>
  (await response.text())
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as { type: string; index?: number; sources?: unknown[] });

describe('demo chat route', () => {
  it('streams three ordered blocks, two sources and completion', async () => {
    const response = createDemoChatResponse(
      { question: DEMO_CHAT_QUESTION, scenario: 'success' },
      new AbortController().signal,
      async () => true,
    );
    expect(response.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const output = await events(response);
    expect(output.map((event) => event.type)).toEqual([
      'answer-start',
      'answer-block',
      'answer-block',
      'answer-block',
      'answer-sources',
      'answer-complete',
    ]);
    expect(output.filter((event) => event.type === 'answer-block').map((event) => event.index)).toEqual([0, 1, 2]);
    expect(output.at(-2)?.sources).toHaveLength(2);
  });

  it('ends the controlled failure after block zero', async () => {
    const output = await events(
      createDemoChatResponse(
        { question: DEMO_CHAT_QUESTION, scenario: 'failure' },
        new AbortController().signal,
        async () => true,
      ),
    );
    expect(output.map((event) => [event.type, event.index])).toEqual([
      ['answer-start', undefined],
      ['answer-block', 0],
      ['answer-error', undefined],
    ]);
  });

  it('returns 400 for malformed or unknown fields and 422 for unsupported questions', async () => {
    expect((await POST(request('{'))).status).toBe(400);
    expect(
      (await POST(request(JSON.stringify({ question: DEMO_CHAT_QUESTION, scenario: 'success', extra: true })))).status,
    ).toBe(400);
    const unsupported = await POST(
      request(JSON.stringify({ question: '另一个合法问题', scenario: 'success' })),
    );
    expect(unsupported.status).toBe(422);
    expect(await unsupported.json()).toEqual({
      error: 'UNSUPPORTED_QUESTION',
      message: '当前本地演示仅支持指定问题。',
    });
  });

  it('stops awaiting and writing when the reader cancels', async () => {
    let release: (() => void) | undefined;
    const delay = vi.fn(
      () => new Promise<boolean>((resolve) => { release = () => resolve(true); }),
    );
    const response = createDemoChatResponse(
      { question: DEMO_CHAT_QUESTION, scenario: 'success' },
      new AbortController().signal,
      delay,
    );
    const reader = response.body?.getReader();
    expect(reader).toBeDefined();
    await reader?.read();
    await reader?.cancel();
    release?.();
    await Promise.resolve();
    expect(delay).toHaveBeenCalledTimes(1);
  });
});
```

- [ ] **Step 2: 运行集成测试并确认 Route Handler 不存在**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/demo-chat-route.test.ts`

Expected: FAIL，错误包含 `Cannot find module '../../apps/web/src/app/api/chat/demo/route'`。

- [ ] **Step 3: 写批准的静态内容**

在 `demo-answer-content.ts` 使用 `satisfies` 固定元组，逐字写入已批准规格中的三段中文内容与两条来源。稳定字段必须为：

```ts
import type { DemoAnswerBlock, DemoSource } from '@wild-force/contracts/demo-chat';

export const DEMO_ANSWER_BLOCKS = [
  {
    id: 'conclusion',
    kind: 'lead',
    paragraphs: [
      '大多数健康成年新手可以从每周 2–3 次全身力量训练开始。这通常足以让主要肌群得到规律刺激，也为恢复和动作学习留出空间。',
      '世界卫生组织给成年人的一般健康建议包含每周至少 2 天的主要肌群强化活动。美国运动医学会针对健康成年人的力量训练进阶建议，则把新手全身训练频率放在每周 2–3 天。这里的 2–3 次是便于开始和观察恢复的范围，不是对每个人都必须执行的固定处方。',
    ],
    bullets: [],
  },
  {
    id: 'getting-started',
    kind: 'section',
    title: '怎么开始',
    paragraphs: [],
    bullets: [
      '如果此前没有规律训练，先从每周 2 次开始，比直接安排很多天更容易观察身体反应。',
      '将两次全身训练错开安排，例如不要连续两天重复同样的高强度全身训练。',
      '每次先覆盖主要动作类型并使用自己能够稳定控制的训练量，优先学习动作和形成习惯。',
      '记录下一次训练前的疲劳、酸痛、睡眠和动作稳定性，再决定是否增加训练。',
    ],
  },
  {
    id: 'adjustment',
    kind: 'boundary',
    title: '什么时候调整',
    paragraphs: [
      '这是面向健康成年新手的一般信息，不是个体化训练计划。已经存在疼痛、受伤、疾病或医生限制时，应先依据专业医疗意见决定是否训练。',
    ],
    bullets: [
      '如果疲劳或酸痛持续影响下一次训练、动作明显变差，先减少单次训练量或回到每周 2 次。',
      '如果连续一段时间恢复稳定、动作可控且日程允许，可以先小幅增加训练量，或再尝试每周第 3 次。',
      '增加频率不是唯一进步方式；动作质量、逐步增加的训练刺激和持续执行同样重要。',
    ],
  },
] satisfies [DemoAnswerBlock, DemoAnswerBlock, DemoAnswerBlock];

export const DEMO_SOURCES = [
  {
    id: 'who-2020',
    institution: 'World Health Organization',
    title: 'WHO guidelines on physical activity and sedentary behaviour',
    publication: '25 November 2020',
    sourceType: 'public-health guideline',
    url: 'https://www.who.int/publications/i/item/9789240015128',
    identifier: 'ISBN 9789240015128',
    supportedClaim: '成年人一般健康建议包含每周至少两天、涉及主要肌群的肌肉强化活动。',
  },
  {
    id: 'acsm-2009',
    institution: 'American College of Sports Medicine',
    title: 'American College of Sports Medicine position stand. Progression models in resistance training for healthy adults.',
    publication: 'Medicine and Science in Sports and Exercise 41(3), 687–708 · 2009 Mar',
    sourceType: 'practice guideline / position stand / review',
    url: 'https://pubmed.ncbi.nlm.nih.gov/19204579/',
    identifier: 'PubMed 19204579 · DOI 10.1249/MSS.0b013e3181915670',
    supportedClaim: '健康成年新手可采用每周 2–3 天的全身抗阻训练频率。',
  },
] satisfies [DemoSource, DemoSource];
```

- [ ] **Step 4: 实现验证、定时、取消与 NDJSON 输出**

在 `route.ts` 实现 `runtime = 'nodejs'`。`createDemoChatResponse` 使用 `TextEncoder` 将每个严格事件编码为 ``JSON.stringify(event) + '\n'``；生产延迟依次为 `650 / 650 / 650 / 350ms`。内部 `AbortController` 同时监听请求 signal 和 `ReadableStream.cancel()`，每次等待和写入前检查取消状态。成功序列使用三个块、两条来源和完成事件；失败序列只使用开始、块 `0` 和错误事件。该文件不得调用 `fetch`、数据库、队列、provider 或 `console.*`，也不得记录问题和回答正文。`POST` 必须：

```ts
export async function POST(request: Request): Promise<Response> {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json(
      { error: 'INVALID_REQUEST', message: '请求格式无效。' },
      { status: 400 },
    );
  }

  const parsed = demoChatRequestSchema.safeParse(input);
  if (!parsed.success) {
    return Response.json(
      { error: 'INVALID_REQUEST', message: '请求格式无效。' },
      { status: 400 },
    );
  }
  if (parsed.data.question !== DEMO_CHAT_QUESTION) {
    return Response.json(
      { error: 'UNSUPPORTED_QUESTION', message: '当前本地演示仅支持指定问题。' },
      { status: 422 },
    );
  }
  return createDemoChatResponse(parsed.data, request.signal);
}
```

可注入延迟的精确接口为：

```ts
export type DemoDelay = (milliseconds: number, signal: AbortSignal) => Promise<boolean>;
export function createDemoChatResponse(
  payload: DemoChatRequest,
  requestSignal: AbortSignal,
  delay: DemoDelay = abortableDelay,
): Response;
```

- [ ] **Step 5: 运行聚焦测试和类型检查**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/demo-chat-route.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: 集成测试全部 PASS，类型检查退出 `0`。

- [ ] **Step 6: 提交服务端演示流**

```bash
git add apps/web/src/features/formal-shell/demo-answer-content.ts apps/web/src/app/api/chat/demo/route.ts tests/integration/demo-chat-route.test.ts
git commit -m "feat: stream deterministic demo answer"
```

---

### Task 3: 纯 reducer 与防御性 NDJSON 解析器

**Files:**
- Create: `apps/web/src/features/formal-shell/demo-answer-reducer.ts`
- Create: `apps/web/src/features/formal-shell/demo-ndjson-parser.ts`
- Create: `tests/integration/demo-answer-state.test.ts`

**Interfaces:**
- Consumes: `DemoAnswerBlock`、`DemoSource`、`DemoChatEvent` 和 `demoChatEventSchema`。
- Produces: `DemoAnswerState`、`DemoAnswerAction`、`INITIAL_DEMO_ANSWER_STATE`、`demoAnswerReducer(state, action)`、`parseDemoChatResponse(response, onEvent)` 和 `DemoStreamProtocolError`。

- [ ] **Step 1: 写状态机与协议失败测试**

`tests/integration/demo-answer-state.test.ts` 必须用由合法事件拼成的 `Response` 证明：

```ts
it('reaches complete only after three blocks and sources', async () => {
  const accepted: DemoChatEvent[] = [];
  await parseDemoChatResponse(ndjson(successEvents), (event) => accepted.push(event));
  const state = accepted.reduce(
    (current, event) => demoAnswerReducer(current, { type: 'event', generation: 1, event }),
    demoAnswerReducer(INITIAL_DEMO_ANSWER_STATE, {
      type: 'begin', generation: 1, question: DEMO_CHAT_QUESTION,
    }),
  );
  expect(state.status).toBe('complete');
  if (state.status === 'complete') {
    expect(state.blocks).toHaveLength(3);
    expect(state.sources).toHaveLength(2);
  }
});

it('retains a partial block after stop and ignores stale generations', () => {
  const begun = demoAnswerReducer(INITIAL_DEMO_ANSWER_STATE, {
    type: 'begin', generation: 3, question: DEMO_CHAT_QUESTION,
  });
  const started = demoAnswerReducer(begun, { type: 'event', generation: 3, event: successEvents[0] });
  const partial = demoAnswerReducer(started, { type: 'event', generation: 3, event: successEvents[1] });
  const stopped = demoAnswerReducer(partial, { type: 'stop', generation: 3 });
  if (stopped.status !== 'stopped') throw new Error('expected stopped state');
  expect(stopped.blocks).toHaveLength(1);
  expect(demoAnswerReducer(stopped, { type: 'event', generation: 3, event: successEvents[2] })).toBe(stopped);
  expect(demoAnswerReducer(stopped, { type: 'event', generation: 2, event: successEvents[2] })).toBe(stopped);
});

it.each([
  ['sources before blocks', [successEvents[0], successEvents[4]]],
  ['duplicate block index', [successEvents[0], successEvents[1], successEvents[1]]],
  ['completion without sources', [...successEvents.slice(0, 4), successEvents[5]]],
  ['premature eof', successEvents.slice(0, 2)],
])('rejects %s', async (_name, streamEvents) => {
  await expect(parseDemoChatResponse(ndjson(streamEvents), () => undefined)).rejects.toBeInstanceOf(DemoStreamProtocolError);
});

it('rejects oversized lines and more than sixteen events', async () => {
  const oversized = `${JSON.stringify({ type: 'answer-start', answerId: DEMO_ANSWER_ID, evidenceKind: 'static-demo', padding: 'x'.repeat(33 * 1024) })}\n`;
  await expect(parseDemoChatResponse(new Response(oversized), () => undefined)).rejects.toBeInstanceOf(DemoStreamProtocolError);
  const repeated = new Array(17).fill(JSON.stringify(successEvents[0])).join('\n') + '\n';
  await expect(parseDemoChatResponse(new Response(repeated), () => undefined)).rejects.toBeInstanceOf(DemoStreamProtocolError);
});
```

测试夹具 `successEvents` 必须由 `demoChatEventSchema.parse` 创建，不能用 `as DemoChatEvent` 绕过合同。

- [ ] **Step 2: 运行测试并确认两个模块不存在**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/demo-answer-state.test.ts`

Expected: FAIL，错误指出 reducer 或 parser 模块不存在。

- [ ] **Step 3: 实现纯状态机**

状态联合必须完整且不让 stopped/failed 冒充 complete：

```ts
type ActiveDemoAnswer = {
  generation: number;
  question: string;
  answerId: typeof DEMO_ANSWER_ID | null;
  blocks: DemoAnswerBlock[];
};

export type DemoAnswerState =
  | { status: 'idle' }
  | (ActiveDemoAnswer & { status: 'generating'; sources: DemoSource[] })
  | (ActiveDemoAnswer & { status: 'stopped'; sources: [] })
  | (ActiveDemoAnswer & { status: 'failed'; sources: []; message: string })
  | (Omit<ActiveDemoAnswer, 'answerId'> & {
      status: 'complete';
      answerId: typeof DEMO_ANSWER_ID;
      sources: [DemoSource, DemoSource];
    });

export type DemoAnswerAction =
  | { type: 'begin'; generation: number; question: string }
  | { type: 'event'; generation: number; event: DemoChatEvent }
  | { type: 'stop'; generation: number }
  | { type: 'fail'; generation: number; message: string }
  | { type: 'reset' };
```

`begin` 建立空 generating；`answer-start` 只设置 ID；`answer-block` 追加；`answer-sources` 保存元组；`answer-complete` 转 complete；`answer-error` 转 failed 并清空来源。除 `begin/reset` 外，代际不匹配或非 generating 的 action 原样返回旧对象。

- [ ] **Step 4: 实现流解析与顺序验证**

`parseDemoChatResponse` 先验证 `content-type` 以 `application/x-ndjson` 开头，再用 `response.body.getReader()` 和流式 `TextDecoder` 缓冲半行。每获得一条完整非空行时按顺序执行：

```ts
const MAX_LINE_BYTES = 32 * 1024;
const MAX_EVENTS = 16;

function assertLineSize(line: string) {
  if (new TextEncoder().encode(line).byteLength > MAX_LINE_BYTES) {
    throw new DemoStreamProtocolError('演示流单行超过 32 KiB');
  }
}

const parsed = demoChatEventSchema.safeParse(JSON.parse(line));
if (!parsed.success) throw new DemoStreamProtocolError('演示流事件格式无效');
sequence.accept(parsed.data);
onEvent(parsed.data);
```

`sequence.accept` 必须强制首事件为 `answer-start`，保存唯一 `answerId`，只接受期望的下一个 block index，三块后才接受一次 sources，sources 后才接受 complete；error 只能在恰好接收 block `0`、尚无来源时作为终止事件；终止后不能再有事件。读取完成时，只有 complete 或 answer-error 终止状态成功返回；其他状态抛出 premature EOF。无 body、无效 content type、JSON 失败、超长未换行 buffer 和第 17 个事件同样抛 `DemoStreamProtocolError`。

- [ ] **Step 5: 运行聚焦测试和类型检查**

Run: `corepack pnpm vitest run --config vitest.integration.config.ts tests/integration/demo-answer-state.test.ts && corepack pnpm --filter @wild-force/web typecheck`

Expected: 所有状态和协议测试 PASS；类型检查退出 `0`。

- [ ] **Step 6: 提交客户端协议层**

```bash
git add apps/web/src/features/formal-shell/demo-answer-reducer.ts apps/web/src/features/formal-shell/demo-ndjson-parser.ts tests/integration/demo-answer-state.test.ts
git commit -m "feat: add defensive demo answer state machine"
```

---

### Task 4: 请求、取消、失败一次和重试生命周期

**Files:**
- Create: `apps/web/src/features/formal-shell/use-demo-answer.ts`
- Modify: `apps/web/src/app/chat/page.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: `parseDemoChatResponse`、`demoAnswerReducer`、`DEMO_CHAT_QUESTION`。
- Produces: `useDemoAnswer({ failFirstRequest })` 返回 `{ state, announcement, start, stop, retry, reset }`；`ChatWelcome` 新增 `failFirstRequest: boolean` prop。

- [ ] **Step 1: 先写真实浏览器生命周期失败测试**

在 `formal-shell.spec.ts` 增加一个仅在 `desktop-1440` 执行的聚焦测试：

```ts
test('streams, stops and retries one supported question', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');
  await page.getByRole('button', { name: /新手一周练几次/ }).click();
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="generating"]')).toBeVisible();
  await expect(page.locator('[data-answer-block]')).toHaveCount(1);
  await page.getByRole('button', { name: '停止生成' }).click();
  await expect(page.locator('[data-answer-status="stopped"]')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);
  await page.getByRole('button', { name: '重新尝试' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);
  await expect(page.locator('[data-answer-block]')).toHaveCount(3);
});
```

- [ ] **Step 2: 运行测试并确认当前页面没有生成态**

Run: `corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 -g "streams, stops and retries"`

Expected: FAIL，找不到 `[data-answer-status="generating"]`。

- [ ] **Step 3: 实现 hook 的单控制器和单调代际**

`useDemoAnswer` 必须使用 `useReducer`、`useRef<AbortController | null>` 和 `useRef(0)`。`run(question, scenario)` 的精确生命周期：先 abort 旧 controller；递增 generation；dispatch `begin`；创建 controller；`fetch('/api/chat/demo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, scenario }), signal })`；`422` 映射为 `当前本地演示仅支持指定问题。`，其他非 2xx 映射为 `演示请求无效，请重试。`，两者都不显示服务端正文；调用 parser，并把每个事件连同 generation dispatch。受控 `answer-error` 由 reducer 进入 failed；协议、网络和提前 EOF 进入 `fail`；AbortError 不进入 failed。

`start` 第一次在 `failFirstRequest=true` 时用 `failure` 并立刻消耗该标志，其他情况用 `success`；`retry` 始终使用当前可见 question 和 `success`；`stop` 先 abort 再 dispatch `stop`；`reset` 先 abort、递增 generation、重置失败一次标志并 dispatch `reset`；effect cleanup 只 abort 和递增 generation，不显示错误。

```ts
export type UseDemoAnswerResult = {
  state: DemoAnswerState;
  announcement: string;
  start: (question: string) => void;
  stop: () => void;
  retry: () => void;
  reset: () => void;
};

export function useDemoAnswer({
  failFirstRequest,
}: {
  failFirstRequest: boolean;
}): UseDemoAnswerResult;
```

announcement 精确映射为 generating `正在核验演示资料`、stopped `已停止生成，保留已显示内容`、failed 的安全错误文案、complete `演示回答已完成`、idle 空字符串。

- [ ] **Step 4: 让页面解析受控失败查询并临时接入最小 DOM 钩子**

把 `ChatPageProps` 改为：

```ts
type ChatPageProps = {
  searchParams: Promise<{
    identity?: string | string[];
    demo?: string | string[];
  }>;
};
```

只在 `demo === 'failure'` 时传 `failFirstRequest`。在 `ChatWelcome` 中调用 hook；提交已批准问题时调用 `start`；生成时按钮改成 `停止生成` 并调用 `stop`；非 idle 时渲染 `data-user-question`、`data-answer-status={state.status}`、每个 `data-answer-block` 和 stopped/failed 的 `重新尝试`。新建对话调用 `reset`。这一步先使用现有阅读区和 composer，Task 5 再拆组件和完成视觉层级。

- [ ] **Step 5: 运行生命周期测试和回归类型检查**

Run: `corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 -g "streams, stops and retries" && corepack pnpm --filter @wild-force/web typecheck`

Expected: 浏览器用例 PASS，问题节点始终为 1；类型检查退出 `0`。

- [ ] **Step 6: 提交生命周期**

```bash
git add apps/web/src/features/formal-shell/use-demo-answer.ts apps/web/src/features/formal-shell/chat-welcome.tsx apps/web/src/app/chat/page.tsx tests/e2e/formal-shell.spec.ts
git commit -m "feat: manage demo answer request lifecycle"
```

---

### Task 5: 拆分 composer 与编辑式 transcript

**Files:**
- Create: `apps/web/src/features/formal-shell/chat-composer.tsx`
- Create: `apps/web/src/features/formal-shell/chat-transcript.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: `DemoAnswerState` 和 `DEMO_CHAT_QUESTION`。
- Produces: `ChatComposer` 的受控输入/发送/停止接口；`ChatTranscript` 的欢迎、单问题、渐进块和重试接口。

- [ ] **Step 1: 写资格与阅读层级失败测试**

```ts
test('keeps unsupported input on welcome and renders the supported answer as a reading column', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill('我想问另一个问题');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('当前切片仅演示“新手一周练几次力量训练合适？”，不会用固定内容回答其他问题。')).toBeVisible();
  await expect(page.locator('[data-user-question], [data-answer]')).toHaveCount(0);

  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('QUESTION / 01')).toBeVisible();
  await expect(page.getByText('AYE / DEMO RESPONSE')).toBeVisible();
  await expect(page.getByText('静态演示依据 · 尚未接入知识库')).toBeVisible();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
});
```

从 `@wild-force/contracts/demo-chat` 导入 `DEMO_CHAT_QUESTION`，不在测试重复问题常量。

- [ ] **Step 2: 运行测试并确认资格文案或阅读标签缺失**

Run: `corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 -g "reading column"`

Expected: FAIL，缺少精确范围提示或 `AYE / DEMO RESPONSE`。

- [ ] **Step 3: 实现 ChatComposer**

Props 固定为：

```ts
type ChatComposerProps = {
  value: string;
  generating: boolean;
  announcement: string;
  onChange: (value: string) => void;
  onSupportedSubmit: (question: typeof DEMO_CHAT_QUESTION) => void;
  onStop: () => void;
};
```

表单 submit 顺序必须为：trim 后为空，显示 `请先输入一个健身问题`、`role="alert"` 并 focus textarea；不等于常量，显示精确范围提示、保持欢迎页且不调用 callback；等于常量，清错并调用 `onSupportedSubmit(DEMO_CHAT_QUESTION)`。生成时 textarea disabled，主按钮 `type="button"`、文字 `停止生成`、调用 `onStop`；否则为提交按钮。`aria-describedby` 同时关联 error 和 `role="status" aria-live="polite"` 的 announcement。Enter 提交沿用 form，Shift+Enter 保留原生换行。

- [ ] **Step 4: 实现 ChatTranscript 并简化 ChatWelcome**

Props 固定为：

```ts
type ChatTranscriptProps = {
  state: DemoAnswerState;
  onSelectPrompt: (question: string) => void;
  onRetry: () => void;
};
```

idle 渲染现有 `ASK. VERIFY. MOVE.`、标题和四条 prompts；其他状态渲染一个 `data-user-question` 区域和一个 `data-answer data-answer-status` 区域。标题必须为 `QUESTION / 01`、`AYE / DEMO RESPONSE`、`静态演示依据 · 尚未接入知识库`。每个块以 `data-answer-block={block.id}` 输出纯文本 paragraph 和 list；lead 依次渲染两个 paragraph，section 渲染 title 后的 bullets，boundary 先渲染 title 和 bullets，再以可见的 `一般信息边界` 标签渲染其 paragraph。generating 显示 2px 线；stopped 显示不完整说明和重试；failed 显示安全 message 和重试；complete 此时只显示完成状态，来源与操作留给 Task 6。

`ChatWelcome` 只保留 sidebar、topbar、受控 input、hook 编排和 `ChatTranscript`/`ChatComposer` 组合；删除旧 submit/error/status 细节。

- [ ] **Step 5: 添加克制阅读列 CSS**

在现有 module 中新增 `.transcript` 最大宽度 `840px`、独立滚动和底部空间；`.question` / `.answer` 不使用气泡、阴影或大圆角；`.answerLead` 为 `20–24px`、正文 `16px/1.75`；`.progress` 为 2px 熔岩橙线；`.partialState` 使用发丝线和文字。`@media (max-width: 760px)` 下内容 `width: calc(100% - 36px)` 且所有块单列；`prefers-reduced-motion` 下 progress 取消 keyframes 但仍可见。

- [ ] **Step 6: 运行 UI 聚焦测试、lint 和类型检查**

Run: `corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 -g "reading column" && corepack pnpm lint && corepack pnpm --filter @wild-force/web typecheck`

Expected: 用例 PASS，lint 和 typecheck 退出 `0`。

- [ ] **Step 7: 提交阅读页组件**

```bash
git add apps/web/src/features/formal-shell/chat-composer.tsx apps/web/src/features/formal-shell/chat-transcript.tsx apps/web/src/features/formal-shell/chat-welcome.tsx apps/web/src/features/formal-shell/chat-welcome.module.css tests/e2e/formal-shell.spec.ts
git commit -m "feat: render demo answer reading flow"
```

---

### Task 6: 来源、剪贴板与页面内存反馈

**Files:**
- Create: `apps/web/src/features/formal-shell/answer-sources.tsx`
- Create: `apps/web/src/features/formal-shell/answer-actions.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-transcript.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: complete 状态的 `[DemoSource, DemoSource]`、回答块和问题。
- Produces: `AnswerSources({ sources })`；`AnswerActions({ question, blocks, sources })`，所有选择只保存在组件 state。

- [ ] **Step 1: 写来源、复制与反馈失败测试**

测试先用 `page.addInitScript` 把 `navigator.clipboard.writeText` 替换为可观察成功函数；完成回答后断言：

```ts
await expect(page.getByRole('button', { name: '展开 2 条来源' })).toHaveAttribute('aria-expanded', 'false');
await page.getByRole('button', { name: '展开 2 条来源' }).click();
const sources = page.getByRole('region', { name: '静态演示来源' });
await expect(sources.getByText('World Health Organization')).toBeVisible();
await expect(sources.getByText('American College of Sports Medicine')).toBeVisible();
for (const link of await sources.getByRole('link').all()) {
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noreferrer noopener');
}
await page.getByRole('button', { name: '复制回答' }).click();
await expect(page.getByText('回答已复制')).toBeVisible();
await page.getByRole('button', { name: '需改进' }).click();
const dialog = page.getByRole('dialog', { name: '告诉我们哪里需要改进' });
await expect(dialog.getByRole('heading')).toBeFocused();
await expect(dialog.getByText('本地演示，不会上传')).toBeVisible();
await dialog.getByRole('button', { name: '提交本地反馈' }).click();
await expect(dialog.getByText('请至少选择一个原因')).toBeVisible();
await expect(dialog.getByLabel('内容错误')).toBeFocused();
await dialog.getByLabel('内容错误').check();
await dialog.getByRole('button', { name: '提交本地反馈' }).click();
await expect(page.getByText('已记录在当前页面，刷新后清空')).toBeVisible();
await expect(page.getByRole('button', { name: '需改进' })).toBeFocused();
```

- [ ] **Step 2: 运行测试并确认来源入口不存在**

Run: `corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 -g "sources, copy and feedback"`

Expected: FAIL，找不到 `展开 2 条来源`。

- [ ] **Step 3: 实现 AnswerSources**

默认 `open=false`，button 文案为 `SOURCES / 02` 与辅助名称 `展开 2 条来源`，设置 `aria-expanded` 和 `aria-controls="demo-answer-sources"`。展开区域必须是 `role="region" aria-label="静态演示来源"`；每条显示 `静态演示引用`、institution、title、publication、sourceType、identifier、supportedClaim。链接的可见文本包含机构名或标题，使用合同 URL、`target="_blank" rel="noreferrer noopener"`，组件 mount 时不调用 fetch。

- [ ] **Step 4: 实现 AnswerActions 与焦点恢复**

状态只允许：`vote: 'up' | 'down' | null`、`dialogOpen`、`selectedReasons: Set<FeedbackReason>`、`note`、`feedbackError`、`announcement`。对话框在五个 checkbox 后提供 `补充说明（可选）` textarea，并把受控值写入 `note`；关闭或新建对话时不保存该文本。原因联合精确为：

```ts
type FeedbackReason =
  | '内容错误'
  | '依据不足'
  | '没有回答问题'
  | '难以理解'
  | '存在风险';
```

`复制回答` 调用 `navigator.clipboard.writeText`，文本依次包含问题、三段回答和来源标题；成功提示 `回答已复制`，拒绝或 API 不可用提示 `复制失败，请手动选择文字复制`，不得抛出未捕获异常。`有帮助` 只更新内存并宣布 `已记录为有帮助，刷新后清空`。`需改进` 打开 `role="dialog" aria-modal="true"`，下一帧 focus `tabIndex={-1}` heading；关闭、取消和成功提交均 focus 原触发按钮。空原因提交保持 dialog、显示 `请至少选择一个原因`，focus 第一 checkbox。成功提交清空错误、关闭并宣布 `已记录在当前页面，刷新后清空`。组件不使用 storage、Cookie 或请求。

- [ ] **Step 5: 只在 complete 状态挂载来源和操作**

`ChatTranscript` 在 `state.status === 'complete'` 时渲染：

```tsx
<AnswerSources sources={state.sources} />
<AnswerActions
  question={state.question}
  blocks={state.blocks}
  sources={state.sources}
/>
```

stopped、failed、generating 不得出现上述组件。新建对话使 transcript 回到 idle 并卸载它们，因此来源展开、投票和反馈自然清空。

- [ ] **Step 6: 补充来源和对话框响应式样式**

来源条目只使用发丝线和 `paper-raised`，桌面可用两列元数据、760px 以下单列。反馈浮层使用全屏低透明遮罩和最大宽度 560px 的骨白对话框；focus-visible 沿用 2px 煤黑加熔岩橙偏移；禁用阴影卡片和大面积橙色。

- [ ] **Step 7: 运行交互测试、lint 和 typecheck**

Run: `corepack pnpm playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 -g "sources, copy and feedback" && corepack pnpm lint && corepack pnpm --filter @wild-force/web typecheck`

Expected: 来源、复制和反馈用例 PASS；静态检查退出 `0`。

- [ ] **Step 8: 提交来源与反馈**

```bash
git add apps/web/src/features/formal-shell/answer-sources.tsx apps/web/src/features/formal-shell/answer-actions.tsx apps/web/src/features/formal-shell/chat-transcript.tsx apps/web/src/features/formal-shell/chat-welcome.module.css tests/e2e/formal-shell.spec.ts
git commit -m "feat: add demo sources and local feedback"
```

---

### Task 7: 四视口、失败边界、隐私和原有外壳回归

**Files:**
- Modify: `tests/e2e/formal-shell.spec.ts`
- Modify: `scripts/verify-project-contracts.mjs`

**Interfaces:**
- Consumes: Playwright 四个既有 project、`/chat?identity=guest|account&demo=failure`、正式 DOM 钩子。
- Produces: 每个验收视口上的成功/停止/失败/重试/不支持/无持久化/无外联断言，以及演示与真实服务的机械文档边界。

- [ ] **Step 1: 把旧固定占位断言改成诚实范围断言**

在 `keeps every formal route local, ephemeral and overflow-free` 和 `normalizes identity` 中，将 `问答服务将在下一切片接入` 改为完整范围提示，并继续断言 `[data-answer]` 为 `0`。不得删除 `observeBrowser`、`expectNoOverflow`、`expectNoPersistence` 或既有登录、侧栏、移动焦点、狼头回归用例。

- [ ] **Step 2: 写四项目综合失败测试**

新增不带 project skip 的测试，依次证明：

```ts
test('meets the complete demo answer boundary at every configured viewport', async ({ page }, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') throw new Error('Playwright baseURL must be configured');
  const observed = observeBrowser(page, new URL(baseURL).origin);

  await page.goto('/chat?identity=guest&demo=failure');
  await page.getByRole('button', { name: /新手一周练几次/ }).click();
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="failed"]')).toBeVisible();
  await expect(page.locator('[data-answer-block]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '展开 2 条来源' })).toHaveCount(0);
  await page.getByRole('button', { name: '重新尝试' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);
  await expect(page.locator('[data-answer-block]')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '展开 2 条来源' })).toBeVisible();

  await expectNoOverflow(page);
  await expectNoPersistence(page);
  expect(observed.external).toEqual([]);
  expect(observed.errors).toEqual([]);
});
```

同一文件增加：停止后保留块且无 sources/actions；retry 不重复问题；clipboard reject 显示手工复制提示；点赞/点踩后 reload 状态清空；`新建对话` 清空回答并让 `demo=failure` 再次可用；reduced motion 下仍经历 generating/complete；所有来源链接属性安全但测试不点击外链。

- [ ] **Step 3: 运行四视口测试并修复只属于本切片的失败**

Run: `corepack pnpm test:e2e`

Expected: `desktop-1440`、`desktop-1024`、`desktop-short-720`、`mobile-390` 全部 PASS；无 console error、page error、未处理 rejection、页面级横向溢出、外域请求或浏览器持久化。

- [ ] **Step 4: 扩展项目合同守卫**

向 `scripts/verify-project-contracts.mjs` 的 `files` 加入批准规格：

```js
demoAnswer: path.join(
  root,
  'docs',
  'superpowers',
  'specs',
  '2026-08-05-wild-force-demo-answer-stream-design.md',
),
```

读取后用 `assertHasLines` 锁定：唯一问题、`静态演示依据 · 尚未接入知识库`、`corepack pnpm verify` 和最终允许声明。增加对 `ARCHITECTURE.md`、`DESIGN.md`、`PROJECT_STATUS.md` 的否定断言，拒绝把演示描述为真实知识库、任意问答、模型调用、持久反馈、发布就绪或已部署。

- [ ] **Step 5: 运行结构与合同守卫**

Run: `node scripts/verify-project-contracts.mjs && corepack pnpm db:check && corepack pnpm verify:structure`

Expected: 三项退出 `0`，并保留无数据库、无 prototype 正式导入边界。

- [ ] **Step 6: 提交浏览器与机械边界**

```bash
git add tests/e2e/formal-shell.spec.ts scripts/verify-project-contracts.mjs
git commit -m "test: verify demo answer browser boundaries"
```

---

### Task 8: 同步架构、设计、状态和最终 QA 证据

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`
- Create: `docs/qa/2026-08-05-demo-answer-stream-acceptance.md`

**Interfaces:**
- Consumes: 已观察的聚焦测试、四视口 Playwright 和聚合门槛输出。
- Produces: 后续实现者可依赖的当前真实状态；允许声明仅为“一个普通回答演示流已实现并通过回归验证”。

- [ ] **Step 1: 先更新合同文档到预期实现状态**

`ARCHITECTURE.md` 增加 `@wild-force/contracts/demo-chat`、`POST /api/chat/demo`、五种事件、三块后两来源、客户端状态机、单控制器/代际取消和失败语义；明确 Route Handler 不调用外部服务且反馈只在 React 内存。

`DESIGN.md` 将“普通问答仍是下一独立切片”改为“唯一批准问题的本地普通回答演示已实现”，并把普通回答标签校正为 `AYE / DEMO RESPONSE` 与 `静态演示依据 · 尚未接入知识库`；保留真实普通问答、知识库和模型服务未实现。

`PROJECT_STATUS.md` 把正式演示流、停止、失败重试、两条静态来源、复制和本地反馈列入已完成，把“任意问题普通问答、真实检索、模型编排和持久反馈”保留在尚未开始。不得写“真实 Agent 已实现”“知识库已接入”“发布就绪”或“已部署”。

- [ ] **Step 2: 运行合同守卫并确认文档措辞精确**

Run: `node scripts/verify-project-contracts.mjs`

Expected: PASS，并输出演示流与真实服务边界已同步的成功行。

- [ ] **Step 3: 运行完整关键门槛**

Run: `corepack pnpm verify`

Expected: formatting、lint、workspace typecheck、unit、integration、no-database、Next build、四项目 Playwright、structure 和 prototype/contract gates 全部退出 `0`。

- [ ] **Step 4: 记录真实 QA 结果**

仅在 Step 3 实际退出 `0` 后创建 `docs/qa/2026-08-05-demo-answer-stream-acceptance.md`，写入：

```markdown
# 本地普通回答演示流验收记录

## 已验证范围

- 唯一支持问题的成功流：3 个回答块、2 条静态来源、1 个完成事件。
- 停止保留部分内容；受控失败首次发生；手动重试不重复用户问题。
- 来源安全属性、复制成功/失败、页面内存点赞点踩和反馈校验。
- 1440×1000、1024×1000、720×500、390×844 四个 Chromium 项目。
- 无页面级横向溢出、浏览器错误、非同源自动请求或浏览器持久化。

## 观察到的命令

- `corepack pnpm verify` — 退出 0。
- `git diff --check` — 退出 0。

## 未验证

- 原生浏览器精确 200% 缩放。
- 真实触屏手机的软键盘、刘海安全区与触摸体验。
- 真实认证、数据库、知识检索、模型调用、任意问题回答、生产发布与部署。

## 交付判断

一个普通回答演示流已实现并通过回归验证。真实认证、持久历史、知识检索、模型编排、任意问题回答、发布就绪和部署仍未实现。
```

若 Step 3 失败，QA 文件必须记录失败命令、失败摘要和未通过门槛，且不得使用“通过回归验证”的交付判断。

- [ ] **Step 5: 检查最终 diff 和文档一致性**

Run: `git diff --check && git status --short && git diff --stat`

Expected: `git diff --check` 退出 `0`；变更只包含本计划文件清单；无凭证、锁文件变化、新依赖、数据库文件或 prototype 正式导入。

- [ ] **Step 6: 提交同步后的系统记录**

```bash
git add ARCHITECTURE.md DESIGN.md PROJECT_STATUS.md docs/qa/2026-08-05-demo-answer-stream-acceptance.md
git commit -m "docs: record verified demo answer stream"
```

---

## Final Review Gate

- [ ] 对照 `docs/superpowers/specs/2026-08-05-wild-force-demo-answer-stream-design.md` 逐条确认范围、非目标、五类事件、五种状态、停止、失败一次、重试、来源、复制、反馈、焦点、隐私和四视口均有可观察测试。
- [ ] 确认 `packages/contracts/src/demo-chat.ts` 是唯一 on-wire 合同来源，客户端和服务端都没有重复手写事件类型。
- [ ] 确认三段回答之后才出现两条来源；stopped/failed 不显示完成操作；retry 不创建第二个用户问题。
- [ ] 确认无 `dangerouslySetInnerHTML`、外部自动请求、storage/Cookie 写入、provider/database/queue 依赖和 `prototypes/` 正式导入。
- [ ] 再运行 `corepack pnpm verify` 和 `git diff --check`；只有两者都退出 `0` 才能声称本地演示流通过回归。
