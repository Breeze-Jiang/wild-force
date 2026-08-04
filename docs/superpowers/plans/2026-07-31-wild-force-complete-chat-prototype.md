# Wild Force Complete Chat Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the approved Wild Force chat prototype into a complete, responsive front-end demonstration of the MVP chat component system and all material success, loading, evidence, safety, feedback, account, and failure states.

**Architecture:** Evolve the existing `prototypes/chat-a/` shell instead of creating a competing visual fork. Semantic HTML owns every major state so screenshots and accessibility checks remain inspectable; one ES module owns local hash routing and reversible demonstration interactions, while a Node verifier enforces state names, safety copy, no-network boundaries, and responsive contracts.

**Tech Stack:** HTML5, CSS custom properties, browser ES modules, Node.js 24 built-in assertions, Python static server, Chromium automation through agent-browser 0.31.1.

## Global Constraints

- `PRD.md` remains the product and data contract; `DESIGN.md` remains the visual and interaction contract.
- Keep the A-version language: `#F1F0EB` paper, `#121210` ink, narrow English labels, hairline rules, oval controls, and no more than a small amount of `#D9542B` energy orange.
- Doubao and DeepSeek are information-architecture references only; do not copy their branding, palette, icons, or exact component appearance.
- Keep the chat reading area quieter than the landing and login surfaces: no wolf hero, WebGL, persistent scan effect, dark dashboard slab, or thick card shadow.
- Every state is local demonstration data. Do not add fetch, XHR, storage, real credentials, remote URLs, or fake production citations.
- Support desktop 1440×1000 and 1024px, a 720×500 short viewport equivalent to 200% layout, reduced motion, keyboard-only operation, and a 390×844 mobile viewport.
- Preserve the current `#welcome` and `#answer` behavior while adding `#generating`, `#failure`, `#conflict`, `#safety`, and `#model`.
- Error, safety, and model-supplement states must explain what happened and what the user can do next; no generic disclaimer or decorative warning.
- Mobile history becomes a modal drawer with a visible close control and backdrop; new chat and session switching remain reachable.

---

### Task 1: Establish the Complete State Contract

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/index.html`
- Modify: `prototypes/chat-a/app.js`

**Interfaces:**
- Consumes: current `setView(state)`, `[data-view]`, and hash routing.
- Produces: state names `welcome`, `answer`, `generating`, `failure`, `conflict`, `safety`, and `model`; navigation hook `[data-state-target]`; state metadata hook `[data-state-summary]`.

- [x] **Step 1: Write the failing state-contract assertions**

Insert after the existing structural-hook loop in `scripts/verify-chat-prototype.mjs`:

```js
for (const state of ['generating', 'failure', 'conflict', 'safety', 'model']) {
  assert.ok(html.includes(`data-view="${state}"`), `完整聊天原型缺少页面状态：${state}`);
  assert.ok(js.includes(`'${state}'`), `完整聊天路由缺少状态：${state}`);
}

for (const hook of ['data-state-target', 'data-state-summary']) {
  assert.ok(source.includes(hook), `完整聊天原型缺少状态导航契约：${hook}`);
}
```

- [x] **Step 2: Run the verifier and confirm the expected failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `完整聊天原型缺少页面状态：generating`.

- [x] **Step 3: Extend the route registry and generic state navigation**

Replace the route declaration at the top of `prototypes/chat-a/app.js` with:

```js
const allowedStates = new Set([
  'welcome',
  'answer',
  'generating',
  'failure',
  'conflict',
  'safety',
  'model',
]);
```

Add beside the existing element queries:

```js
const stateTargets = [...document.querySelectorAll('[data-state-target]')];
```

Add after the hash-change listener:

```js
for (const target of stateTargets) {
  target.addEventListener('click', () => {
    setView(target.dataset.stateTarget, { focus: true });
  });
}
```

- [x] **Step 4: Add semantic state shells and real scenario navigation**

Add four additional history buttons after the current answer item:

```html
<button class="history__item" type="button" data-state-target="conflict">
  <span>两个深蹲说法冲突</span><small>观点核验 · 演示</small>
</button>
<button class="history__item" type="button" data-state-target="safety">
  <span>训练后膝盖明显肿胀</span><small>安全边界 · 演示</small>
</button>
<button class="history__item" type="button" data-state-target="model">
  <span>冷门器械有没有必要</span><small>证据不足 · 演示</small>
</button>
<button class="history__item" type="button" data-state-target="failure">
  <span>回答生成失败</span><small>恢复流程 · 演示</small>
</button>
```

Add these semantic sections before `.composer-wrap`; each section starts hidden and inert, contains a unique `h1`, and uses the existing transcript width:

```html
<section class="view view--state" data-view="generating" aria-labelledby="generating-title" hidden inert>
  <article class="transcript" data-state-summary="回答正在生成，可停止生成">
    <header class="question"><p class="eyebrow">QUESTION / LIVE</p><h1 id="generating-title">力量训练后一定要喝蛋白粉吗？</h1></header>
  </article>
</section>
<section class="view view--state" data-view="failure" aria-labelledby="failure-title" hidden inert>
  <article class="transcript" data-state-summary="生成失败，可原地重试">
    <header class="question"><p class="eyebrow">QUESTION / RETRY</p><h1 id="failure-title">力量训练后一定要喝蛋白粉吗？</h1></header>
  </article>
</section>
<section class="view view--state" data-view="conflict" aria-labelledby="conflict-title" hidden inert>
  <article class="transcript" data-state-summary="比较互相矛盾的健身观点">
    <header class="question"><p class="eyebrow">CLAIM CHECK / 02</p><h1 id="conflict-title">深蹲时膝盖到底能不能超过脚尖？</h1></header>
  </article>
</section>
<section class="view view--state" data-view="safety" aria-labelledby="safety-title" hidden inert>
  <article class="transcript" data-state-summary="疼痛或伤病问题的安全边界">
    <header class="question"><p class="eyebrow">SAFETY CHECK</p><h1 id="safety-title">训练后膝盖明显肿胀，还能继续练吗？</h1></header>
  </article>
</section>
<section class="view view--state" data-view="model" aria-labelledby="model-title" hidden inert>
  <article class="transcript" data-state-summary="知识库与白名单来源不足">
    <header class="question"><p class="eyebrow">EVIDENCE GAP</p><h1 id="model-title">这个冷门器械真的比基础动作更有效吗？</h1></header>
  </article>
</section>
```

- [x] **Step 5: Run focused checks**

Run: `node scripts/verify-chat-prototype.mjs && node --check prototypes/chat-a/app.js`

Expected: exit 0 with all existing and new state contracts passing.

---

### Task 2: Implement Generating, Stop, Failure, and Retry

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/index.html`
- Modify: `prototypes/chat-a/styles.css`
- Modify: `prototypes/chat-a/app.js`

**Interfaces:**
- Consumes: `setView(state)` and the Task 1 state shells.
- Produces: `[data-generation-status]`, `[data-stop-generation]`, `[data-retry-generation]`, and `setGenerationStatus(status)` where status is `running` or `stopped`.

- [x] **Step 1: Add failing behavioral contracts**

Add to the verifier:

```js
for (const hook of ['data-generation-status', 'data-stop-generation', 'data-retry-generation']) {
  assert.ok(source.includes(hook), `生成与恢复状态缺少契约：${hook}`);
}
assert.ok(js.includes('function setGenerationStatus'), '缺少生成状态控制器');
```

- [x] **Step 2: Run the verifier and confirm failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `生成与恢复状态缺少契约`.

- [x] **Step 3: Fill the generating and failure sections**

The generating section must contain:

```html
<section class="answer answer--generating" aria-labelledby="generating-answer-title">
  <header class="answer__header"><div><p class="eyebrow">AYE / SEARCHING SOURCES</p><h2 id="generating-answer-title">先核对“必须”这个说法</h2></div><span class="evidence evidence--live"><i aria-hidden="true"></i>正在核验来源</span></header>
  <p class="answer__lead" data-generation-status>蛋白粉不是训练后的必需品。阿野正在核对在什么情况下它只是更方便的蛋白质来源。</p>
  <div class="generation-track" aria-hidden="true"><i></i><i></i><i></i></div>
  <button class="stop-button" type="button" data-stop-generation>停止生成</button>
</section>
```

The failure section must contain:

```html
<section class="answer answer--failure" aria-labelledby="failure-answer-title">
  <header class="answer__header"><div><p class="eyebrow">AYE / RESPONSE INTERRUPTED</p><h2 id="failure-answer-title">回答没有生成完成</h2></div><span class="evidence evidence--error">连接中断</span></header>
  <p class="answer__lead">你的问题还在，不需要重新输入。已经显示的内容会保留，重试不会再创建一条用户消息。</p>
  <div class="failure-detail" role="status"><b>本次演示失败原因</b><span>模型服务暂时无响应 · 未上传或保存聊天正文</span></div>
  <button class="retry-button" type="button" data-retry-generation>重新尝试</button>
</section>
```

- [x] **Step 4: Add local stop and retry behavior**

Add queries and behavior:

```js
const generationStatus = document.querySelector('[data-generation-status]');
const stopGeneration = document.querySelector('[data-stop-generation]');
const retryGeneration = document.querySelector('[data-retry-generation]');

function setGenerationStatus(status) {
  const stopped = status === 'stopped';
  generationStatus.textContent = stopped
    ? '生成已停止。已显示的内容会保留，你可以继续提问或重新生成。'
    : '蛋白粉不是训练后的必需品。阿野正在核对在什么情况下它只是更方便的蛋白质来源。';
  stopGeneration.disabled = stopped;
  stopGeneration.textContent = stopped ? '已停止' : '停止生成';
  announce(stopped ? '回答生成已停止' : '回答正在生成');
}

stopGeneration?.addEventListener('click', () => setGenerationStatus('stopped'));
retryGeneration?.addEventListener('click', () => {
  setGenerationStatus('running');
  setView('generating', { focus: true });
});
```

- [x] **Step 5: Add restrained state styling**

Add CSS for `.generation-track`, `.stop-button`, `.retry-button`, `.failure-detail`, `.evidence--live`, and `.evidence--error`. Use one animated 2px orange calibration segment while running; use `--danger` only for the failure label and one hairline. Under reduced motion, the segment remains static.

- [x] **Step 6: Run focused checks and browser behavior**

Run: `node scripts/verify-chat-prototype.mjs && node --check prototypes/chat-a/app.js`

Expected: exit 0.

Browser assertions:

```text
#generating → stop button enabled → click → status says 生成已停止 and button disabled
#failure → click 重新尝试 → URL is #generating and focus is generating-title
```

---

### Task 3: Implement Conflict, Safety, and Model-Supplement Evidence Components

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/index.html`
- Modify: `prototypes/chat-a/styles.css`

**Interfaces:**
- Consumes: Task 1 state shells and current source-disclosure patterns.
- Produces: `.claim-comparison`, `.safety-guidance`, `.evidence-gap`, and evidence labels `实时网络依据` and `模型补充`.

- [x] **Step 1: Add failing content and component assertions**

```js
for (const copy of ['两种说法为什么冲突', '需要及时停止训练并寻求专业评估', '模型补充', '无法可靠判断']) {
  assert.ok(html.includes(copy), `完整证据状态缺少批准文案：${copy}`);
}
for (const className of ['claim-comparison', 'safety-guidance', 'evidence-gap']) {
  assert.ok(css.includes(`.${className}`), `完整证据状态缺少组件：${className}`);
}
```

- [x] **Step 2: Run the verifier and confirm failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `完整证据状态缺少批准文案`.

- [x] **Step 3: Build the conflict comparison**

The conflict answer contains a direct conclusion, then two equal-weight claim rows labelled `说法 A` and `说法 B`, followed by `两种说法为什么冲突`. It explains that knee travel depends on body proportions, stance, load, goal, and pain; it must not end with only “因人而异”. A final `当前更可靠的判断` row states that the knee may pass the toes when the whole foot stays stable and the movement is controlled, while pain or loss of control requires adjustment.

- [x] **Step 4: Build the safety component**

Use `<section class="safety-guidance" role="note">` with three labelled rows:

```text
现在先做什么：停止本次训练，不要继续用负重测试。
需要及时停止训练并寻求专业评估：明显肿胀、无法承重、畸形、胸痛、呼吸困难或神经症状。
阿野不能做什么：判断具体伤病、估算病因概率或给出个体化康复处方。
```

The danger color appears on the signal label and a left hairline only; the entire answer does not become a red card.

- [x] **Step 5: Build the model-supplement component**

Use `<section class="evidence-gap">` with `模型补充`, `已检查`, and `还缺什么` rows. The direct result must say `现有知识库和批准来源不足，无法可靠判断这个器械是否更有效。` A low-contrast optional paragraph may explain general training principles, but it cannot display a knowledge-base citation.

- [x] **Step 6: Run checks and capture the three states**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: exit 0.

Capture:

```text
artifacts/screenshots/chat-a-conflict-1440.png
artifacts/screenshots/chat-a-safety-1440.png
artifacts/screenshots/chat-a-model-1440.png
```

---

### Task 4: Implement Feedback, Session Actions, and Guest/Account States

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/index.html`
- Modify: `prototypes/chat-a/styles.css`
- Modify: `prototypes/chat-a/app.js`

**Interfaces:**
- Produces: `[data-feedback-dialog]`, `[data-session-menu]`, `[data-session-delete-dialog]`, `[data-account-menu]`, and `updateIdentityMode(mode)` where mode is `account` or `guest`.

- [x] **Step 1: Add failing interaction contracts**

```js
for (const hook of ['data-feedback-dialog', 'data-session-menu', 'data-session-delete-dialog', 'data-account-menu']) {
  assert.ok(source.includes(hook), `完整网页缺少对话或菜单契约：${hook}`);
}
assert.ok(js.includes('function updateIdentityMode'), '缺少游客与登录状态控制器');
```

- [x] **Step 2: Run the verifier and confirm failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `完整网页缺少对话或菜单契约`.

- [x] **Step 3: Add the needs-improvement feedback dialog**

The dialog title is `这条回答哪里需要改进？`. It contains checkboxes for `内容错误`, `依据不足`, `没有回答问题`, `难以理解`, and `存在风险`, an optional textarea, the disclosure `提交后会发送本轮问题、回答、引用和排查所需版本信息`, and buttons `取消` / `提交反馈`. Submit with no reason selected shows an inline error and keeps the dialog open; successful local demonstration closes it and announces `反馈已提交（本地演示）`.

- [x] **Step 4: Add session menu and delete confirmation**

Each logged-in history row exposes a low-noise “更多” button on hover/focus. The local menu contains `重命名` and `删除会话`. Rename changes only the demonstration title in memory. Delete opens a confirmation dialog whose primary copy says `删除后，这个会话会立即从历史中消失；本原型不会修改真实数据。` Confirm hides the row for the current page lifetime and returns to `#welcome` when deleting the open scenario.

- [x] **Step 5: Add account menu and identity-mode demonstration**

The account button opens a menu with `切换为游客演示`, `切换为登录演示`, and `退出登录演示`. `updateIdentityMode('guest')` hides the history list, changes the account label to `游客模式`, changes the prototype note to `游客对话不会保存`, and keeps new chat available. `updateIdentityMode('account')` restores the demonstration history and label `已登录演示`.

- [x] **Step 6: Implement dialog focus restoration and Escape close**

Every dialog records its opener, focuses the heading or first field on open, closes on Escape, returns focus to the opener, and uses the native `showModal()` / `close()` API. Hidden menus use the `hidden` attribute and never leave invisible controls in the Tab order.

- [x] **Step 7: Run checks and keyboard browser tests**

Run: `node scripts/verify-chat-prototype.mjs && node --check prototypes/chat-a/app.js`

Expected: exit 0.

Browser assertions:

```text
Needs improvement → dialog opens → empty submit errors → select reason → local success and focus restoration
History more → delete → cancel preserves row → confirm hides row
Guest mode → history absent from accessibility tree → new chat remains operable
```

---

### Task 5: Add the 390px Mobile Drawer and Responsive Reading Rules

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/index.html`
- Modify: `prototypes/chat-a/styles.css`
- Modify: `prototypes/chat-a/app.js`

**Interfaces:**
- Produces: `[data-mobile-sidebar-toggle]`, `[data-sidebar-backdrop]`, and shell state `data-mobile-sidebar-open="true|false"`.

- [x] **Step 1: Add failing mobile contracts**

```js
for (const hook of ['data-mobile-sidebar-toggle', 'data-sidebar-backdrop', 'data-mobile-sidebar-open']) {
  assert.ok(source.includes(hook), `移动端会话抽屉缺少契约：${hook}`);
}
assert.ok(css.includes('@media (max-width: 760px)'), '缺少移动断点');
```

- [x] **Step 2: Run the verifier and confirm failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `移动端会话抽屉缺少契约`.

- [x] **Step 3: Add mobile menu and backdrop elements**

Add a topbar button named `打开会话栏` and a backdrop button named `关闭会话栏`. Both update `data-mobile-sidebar-open`; the desktop toggle remains unchanged above 760px.

- [x] **Step 4: Implement drawer behavior**

At 760px and below, `.chat-shell` uses one content column. `.sidebar` becomes a fixed 288px drawer from the left, translated off-canvas when closed; the backdrop covers the remaining viewport. Opening focuses the sidebar close control, Escape closes the drawer, and closing restores focus to the mobile menu button.

- [x] **Step 5: Implement mobile reading and composer rules**

At 390×844:

```text
topbar: 60px
content horizontal padding: 18px
question title: clamp(30px, 9vw, 42px)
answer lead: 20px minimum, 1.5 line height
composer: two columns (textarea + 48px icon button)
source, comparison, safety, and feedback rows: one column
```

The answer view scrolls independently and its final actions remain reachable above the composer.

- [x] **Step 6: Run mobile browser checks**

Use 390×844 and verify welcome, answer, conflict, safety, model, generating, failure, feedback, guest, drawer open/close, Escape, and keyboard focus. Confirm body scroll width equals 390px in every state.

Capture:

```text
artifacts/screenshots/chat-a-welcome-mobile.png
artifacts/screenshots/chat-a-conflict-mobile.png
artifacts/screenshots/chat-a-safety-mobile.png
```

---

### Task 6: Complete Regression, QA Evidence, and Durable Documentation

**Files:**
- Modify: `docs/qa/2026-07-31-chat-a-acceptance.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`

**Interfaces:**
- Consumes: all complete prototype states and screenshots.
- Produces: observed acceptance evidence and the next formal-engineering gate.

- [x] **Step 1: Run the complete local gate**

Run:

```bash
node scripts/verify-chat-prototype.mjs
node --check prototypes/chat-a/app.js
node scripts/verify-login-prototypes.mjs
git diff --check
```

Expected: all exit 0.

- [x] **Step 2: Run browser acceptance for every state**

At 1440×1000, 1024×1000, 720×500, and 390×844, verify URL restoration, no horizontal overflow, composer visibility, sidebar or drawer operation, focus restoration, reduced motion, source disclosure, stop/retry, feedback validation, guest history removal, and console errors.

- [x] **Step 3: Update QA with only observed evidence**

Extend `docs/qa/2026-07-31-chat-a-acceptance.md` with one result section per state and exact screenshot paths. Record any native browser zoom or touch check that remains manual instead of marking it passed.

- [x] **Step 4: Synchronize the design and project status**

Update `DESIGN.md` with the approved component anatomy, state hierarchy, mobile drawer rules, and evidence-label variants. Update `PROJECT_STATUS.md` so the complete static front-end prototype moves to “已完成” only when every browser state above has observed evidence. Keep real authentication, cloud history, knowledge retrieval, model orchestration, provider selection, and production deployment unstarted.

---

## Self-Review Result

- Spec coverage: PRD F1/F3/F6/F7/F8/F9/F10/F11 front-end states, the page inventory, guest/account distinction, failure semantics, sources, responsive layout, keyboard behavior, and reduced motion all map to tasks above.
- Scope boundary: this plan delivers the complete front-end demonstration only. It does not guess production authentication, storage, providers, APIs, or deployment choices.
- Placeholder scan: no implementation step depends on an undefined state, hook, label, or external service.
- Interface consistency: every new hash state, data hook, and controller named in a later task is introduced in that task's interface block.
