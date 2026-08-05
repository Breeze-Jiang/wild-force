# Wild Force Demo Answer Stream Design

## Status and responsibility

This design records the approved next vertical slice after the formal Wild Force page shell: one honest, locally streamed ordinary-answer demonstration. The product owner approved the scope, architecture, content, failure behavior and acceptance sections in conversation on 2026-08-05. The written specification still requires the product owner's final review before an implementation plan is created.

`PRD.md` remains authoritative for MVP product behavior, `DESIGN.md` for the visual system, `ARCHITECTURE.md` for implemented interfaces and dependency direction, and `PROJECT_STATUS.md` for observed delivery state. Update this document if the demonstration question, answer content, source records, stream contract, state transitions or acceptance boundary changes.

## Outcome

The formal `/chat` page will support one end-to-end ordinary-answer demonstration for the exact question:

> 新手一周练几次力量训练合适？

Submitting that question creates one visible user question, immediately enters a generating state, consumes a same-origin deterministic NDJSON stream and progressively renders an evidence-labelled answer. The user can stop the stream, observe a controlled failure, retry without duplicating the question, expand two real source records, copy the completed answer and submit page-memory-only feedback.

This slice proves the browser interaction, streaming contract, cancellation, failure recovery, evidence presentation and accessibility surfaces that a later model-backed answer will need. It does not claim to answer arbitrary questions or provide a real fitness Agent backend.

## Confirmed current evidence

- The formal routes `/`, `/login`, `/chat?identity=guest|account` and `/api/health` are implemented and regression-verified at commit `2933948`.
- `ChatWelcome` currently owns the welcome prompts, composer, field error and the honest `问答服务将在下一切片接入` status; it does not create an answer.
- `packages/contracts` exports strict Zod-backed on-wire contracts through package subpaths and currently has no root index.
- The aggregate gate is `corepack pnpm verify`; it includes formatting, lint, type checks, unit and integration tests, the no-database boundary, build, Playwright, structure and retained prototype checks.
- No database, knowledge corpus, provider adapter, model credential or production resource exists in the executable workspace.
- Paid services, credentials and production resources require separate authorization and are outside this design.

## Scope

The slice includes:

- exact-question eligibility and an honest unsupported-question notice;
- one same-origin deterministic streaming Route Handler;
- strict request and stream-event contracts;
- client states for idle, generating, stopped, failed and complete;
- stop, controlled failure and successful retry;
- three progressive answer blocks followed by two source records;
- safe source links that are never fetched automatically;
- real clipboard interaction with success and failure feedback;
- page-memory-only thumbs-up, thumbs-down and optional feedback reasons;
- the existing four responsive acceptance viewports;
- preservation of the formal shell's identity, sidebar, privacy, reduced-motion and WebGL cleanup boundaries.

## Explicit non-goals

This slice does not add:

- a real model, model SDK, provider credential or paid request;
- a knowledge base, embedding, reranker, database, queue or migration;
- runtime retrieval from WHO, PubMed, a search engine or any other external site;
- arbitrary-question answering, multi-turn follow-up or cross-conversation context;
- account authorization, cloud history, browser persistence or feedback upload;
- real answer regeneration versions, rate limiting, billing or cost accounting;
- production deployment, domain, ICP filing or monitoring.

## User flow

### Supported question

1. The user selects or types the exact approved question.
2. The composer submits once and the transcript creates exactly one user-question region.
3. The page announces `正在核验演示资料` and starts `POST /api/chat/demo`.
4. Three answer blocks appear over approximately 2–3 seconds.
5. The two source records arrive only after all answer blocks.
6. The stream completes and the answer becomes eligible for source expansion, copy and feedback.

### Unsupported question

Any other non-empty input remains on the welcome view and displays:

> 当前切片仅演示“新手一周练几次力量训练合适？”，不会用固定内容回答其他问题。

The client does not call `/api/chat/demo`, create a user-question transcript or render an answer node for unsupported input. Empty input retains the existing `请先输入一个健身问题` error and composer focus.

### Controlled failure

`/chat?identity=guest&demo=failure` and `/chat?identity=account&demo=failure` make the first supported-question request use the failure scenario. The stream sends its start event and first answer block, then sends a controlled error. The page retains the question and partial block, labels the answer incomplete and offers retry.

Retry uses the same visible question, replaces the failed assistant attempt and sends the success scenario. It does not create a second user question. The failure scenario is consumed once per conversation and becomes available again only after `新建对话` resets the page-memory state.

## Approved answer content

### Evidence label

The completed and partial answer uses this exact label:

> 静态演示依据 · 尚未接入知识库

It must not use `知识库依据`, `实时网络依据` or `模型补充`, because this slice performs no knowledge-base lookup, live retrieval or model call.

### Block 1: direct conclusion and reason

**Lead**

> 大多数健康成年新手可以从每周 2–3 次全身力量训练开始。这通常足以让主要肌群得到规律刺激，也为恢复和动作学习留出空间。

**Explanation**

> 世界卫生组织给成年人的一般健康建议包含每周至少 2 天的主要肌群强化活动。美国运动医学会针对健康成年人的力量训练进阶建议，则把新手全身训练频率放在每周 2–3 天。这里的 2–3 次是便于开始和观察恢复的范围，不是对每个人都必须执行的固定处方。

### Block 2: how to start

**Title**

> 怎么开始

**Points**

- 如果此前没有规律训练，先从每周 2 次开始，比直接安排很多天更容易观察身体反应。
- 将两次全身训练错开安排，例如不要连续两天重复同样的高强度全身训练。
- 每次先覆盖主要动作类型并使用自己能够稳定控制的训练量，优先学习动作和形成习惯。
- 记录下一次训练前的疲劳、酸痛、睡眠和动作稳定性，再决定是否增加训练。

### Block 3: adjustment and boundary

**Title**

> 什么时候调整

**Points**

- 如果疲劳或酸痛持续影响下一次训练、动作明显变差，先减少单次训练量或回到每周 2 次。
- 如果连续一段时间恢复稳定、动作可控且日程允许，可以先小幅增加训练量，或再尝试每周第 3 次。
- 增加频率不是唯一进步方式；动作质量、逐步增加的训练刺激和持续执行同样重要。

**Boundary**

> 这是面向健康成年新手的一般信息，不是个体化训练计划。已经存在疼痛、受伤、疾病或医生限制时，应先依据专业医疗意见决定是否训练。

## Verified static source records

The source metadata was read from official public pages on 2026-08-05. The application stores these records as static demonstration data and does not fetch the pages at runtime.

### Source 1

- Institution: World Health Organization
- Title: `WHO guidelines on physical activity and sedentary behaviour`
- Publication date: `25 November 2020`
- Type: public-health guideline
- ISBN: `9789240015128`
- Original URL: `https://www.who.int/publications/i/item/9789240015128`
- Supported claim: adults should perform muscle-strengthening activity involving major muscle groups on two or more days per week as part of general health guidance.
- Verification excerpt from the official guideline PDF: `involve all major muscle groups on 2 or more days a week`.

### Source 2

- Institution: American College of Sports Medicine
- Title: `American College of Sports Medicine position stand. Progression models in resistance training for healthy adults.`
- Publication: `Medicine and Science in Sports and Exercise`, volume 41, issue 3, pages 687–708
- Publication date: `2009 Mar`
- Type: practice guideline / position stand / review
- PubMed: `19204579`
- DOI: `10.1249/MSS.0b013e3181915670`
- Original URL: `https://pubmed.ncbi.nlm.nih.gov/19204579/`
- Supported claim: novice healthy adults can use whole-body resistance training two to three days per week.
- Verification excerpt from the PubMed abstract: `The recommendation for training frequency is 2-3 d x wk(-1) for novice training`.

Source details display `静态演示引用` and the specific supported claim. Links open only after a user action in a new tab with `target="_blank"` and `rel="noreferrer noopener"`.

## Shared contracts

Create `packages/contracts/src/demo-chat.ts` and export it as `@wild-force/contracts/demo-chat`. No root `index.ts` is added.

The request contract is strict:

```ts
export const DEMO_CHAT_QUESTION = '新手一周练几次力量训练合适？' as const;

export const demoChatRequestSchema = z
  .object({
    question: z.string().trim().min(1).max(200),
    scenario: z.enum(['success', 'failure']),
  })
  .strict();

export type DemoChatRequest = z.infer<typeof demoChatRequestSchema>;
```

The schema establishes the safe request shape; the Route Handler compares the normalized question with `DEMO_CHAT_QUESTION` and returns `422` when it does not match. This keeps malformed input (`400`) distinct from a well-formed but unsupported question (`422`).

The response content type is `application/x-ndjson; charset=utf-8`. Every event is one JSON object followed by `\n`. Each object uses a strict discriminated union:

```ts
export type DemoChatEvent =
  | {
      type: 'answer-start';
      answerId: 'training-frequency-v1';
      evidenceKind: 'static-demo';
    }
  | {
      type: 'answer-block';
      answerId: 'training-frequency-v1';
      index: 0 | 1 | 2;
      block: DemoAnswerBlock;
    }
  | {
      type: 'answer-sources';
      answerId: 'training-frequency-v1';
      sources: [DemoSource, DemoSource];
    }
  | {
      type: 'answer-complete';
      answerId: 'training-frequency-v1';
    }
  | {
      type: 'answer-error';
      answerId: 'training-frequency-v1';
      code: 'DEMO_STREAM_INTERRUPTED';
      message: '本地演示流已中断，请重试。';
    };
```

`DemoAnswerBlock` is a strict object containing a stable id, `lead | section | boundary` kind, optional title, plain-text paragraphs and plain-text bullet items. `DemoSource` is a strict object containing the static id, institution, title, publication label, source type, original URL, identifier label and supported claim.

The parser rejects unknown event types, unknown fields, event lines larger than 32 KiB, more than 16 total events, a repeated or mismatched `answerId`, out-of-order block indexes, sources before all three blocks, and completion without sources. No event field is rendered with `dangerouslySetInnerHTML`.

## Same-origin demonstration Route Handler

Create `apps/web/src/app/api/chat/demo/route.ts` on the Node.js runtime.

- Accept only `POST` with JSON matching `demoChatRequestSchema`.
- Return `400` with a small typed error body for malformed JSON or invalid shape.
- Return `422` for a non-approved question if a caller bypasses the client eligibility check.
- Return a non-cacheable NDJSON stream with `Cache-Control: no-store` for valid input.
- Emit `answer-start` immediately.
- Emit one answer block at a time so the successful stream completes in approximately 2–3 seconds.
- Emit both sources and `answer-complete` only in the success scenario.
- Emit `answer-error` after block index `0` in the failure scenario.
- Stop scheduling events when the request signal is aborted or the stream is cancelled.
- Do not call `fetch`, a model, a database, a queue, a source URL or any provider.
- Do not log the question or answer body.

Production timing is not inferred from this deterministic stream. It exists only to exercise browser lifecycle and progressive rendering.

## Client state and lifecycle

`demo-answer-reducer.ts` owns a discriminated state union:

```ts
type DemoAnswerState =
  | { status: 'idle' }
  | GeneratingDemoAnswer
  | StoppedDemoAnswer
  | FailedDemoAnswer
  | CompleteDemoAnswer;
```

Generating, stopped, failed and complete states carry the single question, answer id, accepted blocks and accepted sources appropriate to that state. Only complete state can expose copy and feedback operations. Stopped and failed states retain received blocks but never claim the answer or sources are complete.

`use-demo-answer.ts` owns exactly one active `AbortController` and one monotonically increasing request generation. New chat, explicit stop and component unmount abort the controller. Reducer actions include their generation; actions from an old or cancelled generation are ignored.

The client NDJSON parser buffers incomplete chunks, validates each complete line with `demoChatEventSchema`, validates sequence rules and dispatches only accepted events. End-of-stream without `answer-complete` is a failure unless the user explicitly stopped the request.

While generating, the composer cannot submit again and its primary action changes to `停止生成`. After stopped or failed, the transcript offers retry. Retry replaces the assistant attempt while preserving exactly one user question.

## Component boundaries

- `chat-welcome.tsx`: identity, sidebar and high-level chat orchestration; it no longer owns detailed answer rendering.
- `chat-composer.tsx`: textarea, eligibility validation, send/stop action, field error and status association.
- `chat-transcript.tsx`: welcome state, one user question, progressive blocks, stopped/failed/complete presentation and retry entry.
- `demo-answer-reducer.ts`: pure state transitions and stale-generation rejection.
- `use-demo-answer.ts`: request, stream parsing, cancellation, retry and cleanup.
- `answer-sources.tsx`: disclosure state and two static source records.
- `answer-actions.tsx`: clipboard, thumbs and feedback dialog in page memory.
- `demo-answer-content.ts`: server-only approved fixture and source metadata.

These modules stay under a focused formal chat feature directory and continue to use the existing `chat-welcome.module.css` Design Tokens. The implementation plan may split that CSS file only if a new module owns the moved selectors; it may not redesign the approved page.

## Visual and interaction behavior

- The transcript uses the existing editing-style reading column, not chat bubbles.
- User question uses `QUESTION / 01`; the answer uses `AYE / DEMO RESPONSE` and the exact static-demo evidence label.
- A 2px restrained progress line may run while generating. Reduced motion removes its movement without skipping stream states.
- Partial stopped or failed content remains visibly incomplete and never shows the completed-answer action row.
- Sources default to collapsed and expose their count as `SOURCES / 02`.
- Copy uses the Clipboard API. Success announces `回答已复制`; failure announces `复制失败，请手动选择文字复制` without throwing an uncaught error.
- Thumbs-up records only a page-memory state and announces success.
- Thumbs-down opens a local dialog with `内容错误`, `依据不足`, `没有回答问题`, `难以理解`, `存在风险` and optional text.
- The feedback dialog says `本地演示，不会上传`; empty submit focuses the first reason and explains that one reason is required.
- Feedback, source disclosure and retry state reset on new chat and page reload.

## Accessibility and focus

- The existing skip link, desktop sidebar and mobile focus trap remain unchanged.
- Composer errors use `role="alert"`; generation, stop, failure, completion, copy and feedback outcomes use a polite live region.
- Progressive blocks do not steal focus.
- The stop button remains reachable at the composer's primary-action position.
- Opening feedback focuses its heading; close, cancel and successful local submit restore the thumbs-down trigger.
- Source disclosure exposes `aria-expanded` and an associated region.
- External-link text includes the institution or title; icon-only links are not allowed.
- At 760px and below, all answer blocks, source records and dialog fields use one column.

## Failure semantics

- Empty question: field error and composer focus; no transcript or request.
- Unsupported question: exact scope notice; no transcript or request.
- Malformed request or `422`: readable unsupported/invalid-request status; no server details.
- Invalid content type, invalid JSON line, invalid schema, invalid sequence, oversized event or premature EOF: retain accepted blocks, mark failed and allow retry.
- User stop: abort without error announcement, retain accepted blocks and mark stopped.
- Network or server interruption: retain accepted blocks, mark failed and allow retry.
- Clipboard denial: keep the answer unchanged and show the manual-copy instruction.
- Feedback submit without a reason: keep the dialog open, show an inline error and focus the first reason.
- New chat or unmount: abort and discard late events without user-visible error.

There is no automatic retry. The user initiates retry so the demonstration never duplicates a request silently.

## Privacy, security and external-state boundaries

- The question, answer, source disclosure and feedback live only in React memory.
- The browser writes no Cookie, Local Storage, Session Storage, IndexedDB or Cache Storage.
- The Route Handler writes no database, file, queue, telemetry body or remote log.
- No credential or environment variable is added.
- The application performs only its same-origin demonstration request. Source sites are contacted only after an explicit user link click.
- Strict schemas and plain-text rendering prevent unvalidated stream data from becoming executable markup.
- `target="_blank"` links always include `rel="noreferrer noopener"`.
- Existing account/guest query values remain presentation state, not authorization.

## Testing and observable acceptance

### Contract and reducer tests

- strict request acceptance and rejection;
- all five event variants and unknown-field rejection;
- successful ordered transition to complete;
- controlled failure after block `0`;
- stop retains blocks and rejects later events;
- retry increments generation and rejects events from the old generation;
- sources-before-blocks, duplicate indexes, oversized lines and premature EOF fail safely.

### Route integration tests

- success emits start, exactly three ordered blocks, exactly two sources and complete;
- failure emits start, block `0` and the controlled error only;
- malformed JSON and unknown fields return `400`;
- unsupported question returns `422` and no answer fixture;
- response uses NDJSON and `Cache-Control: no-store`;
- cancellation stops further scheduled writes;
- no provider or persistence dependency is introduced.

### Four-viewport Playwright acceptance

At `1440×1000`, `1024×1000`, `720×500` and `390×844`:

- the exact question enters generating immediately and completes in approximately 2–3 seconds;
- stopping after the first block retains partial content, hides sources and exposes retry;
- retry completes without a duplicate question;
- `demo=failure` fails once after the first block and retry completes;
- unsupported input shows the exact scope notice and creates no answer node;
- source disclosure contains exactly the two verified records and safe link attributes;
- copy success and clipboard-denial feedback are observable;
- thumbs and feedback work in memory and clear after reload;
- no page-level horizontal overflow, console error, page error or unhandled rejection occurs;
- Cookies, Local Storage, Session Storage, IndexedDB and Cache Storage remain empty;
- no request origin outside the configured local origin occurs unless the test explicitly exercises an external link, which the aggregate gate does not do;
- keyboard, mobile drawer, reduced motion, login flow and portal renderer cleanup continue to pass.

The aggregate critical gate remains:

```text
corepack pnpm verify
```

A failed contract, integration, build or browser gate leaves the slice unproved.

## Reuse decision and alternatives

The approved approach is a same-origin deterministic stream plus a client reducer.

- A client-only timer was rejected because it would not prove stream framing, response validation, cancellation or server failure behavior and would be largely replaced by a real API.
- Immediate static rendering was rejected because it cannot verify generating, stop or retry behavior.
- A real provider or full retrieval pipeline was rejected for this slice because credentials, paid-service authorization, database schema, corpus, adapter contracts and evidence evaluation are not yet implemented.

The deterministic Route Handler is not a fake provider abstraction. It is a narrow testable transport seam whose contract can be consumed by a separately approved model/retrieval orchestrator later.

## Documentation synchronization after implementation

After all gates pass, implementation must update:

- `ARCHITECTURE.md` with the demo stream contract, state machine, request flow and failure behavior;
- `DESIGN.md` to distinguish the implemented ordinary-answer demonstration from unimplemented real answers;
- `PROJECT_STATUS.md` with the exact implemented state and retained No-Go claims;
- `scripts/verify-project-contracts.mjs` so it protects the demonstration/real-service distinction;
- a dated QA record with observed commands, counts, four-viewport evidence, checks not run and remaining risks.

The allowed delivery claim is: one ordinary-answer demonstration stream is implemented and regression-verified. Real authentication, persistent history, knowledge retrieval, model orchestration, arbitrary question answering, release readiness and deployment remain absent.
