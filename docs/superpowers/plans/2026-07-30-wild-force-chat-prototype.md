# Wild Force Desktop Chat Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a standalone, high-fidelity desktop prototype for the approved Wild Force signed-in welcome and ordinary Q&A chat states.

**Architecture:** Add an isolated static prototype at `prototypes/chat-a/` so the approved `login-a` iframe, reference bundle, and login flow remain untouched. Semantic HTML provides a readable `#welcome` fallback, CSS implements the approved editorial shell, and one ES module owns hash routing and local-only interactions; a Node assertion script mechanically enforces the prototype contract.

**Tech Stack:** HTML5, CSS custom properties, browser ES modules, Node.js 24 built-in assertions, Python static server, Chromium browser automation.

## Global Constraints

- Use `DESIGN.md` as the visual and interaction source of truth and `PRD.md` as the product/data source of truth.
- Create only `prototypes/chat-a/`; do not modify `prototypes/login-a/original.html`, the approved login flow, or unknown-license wolf assets.
- Provide exactly two URL states: `#welcome` and `#answer`.
- Target 1440×1000 first and remain usable at 1024px desktop width and 200% browser zoom.
- Sidebar width is 272px expanded and 72px collapsed; reading width is at most 840px and composer width at most 960px.
- Use `#F1F0EB`, `#121210`, `#75604D`, `#85847D`, and `#D9542B`; visible energy orange stays below roughly 3% of the ordinary chat page.
- Do not add WebGL, wolf imagery, remote fonts, external URLs, network requests, storage APIs, upload, voice, model selection, or production authentication.
- All source entries and account/history data are visibly marked as local demonstration content.
- Enter sends a non-empty message; Shift+Enter inserts a line break.
- Respect `prefers-reduced-motion`; all controls must have names, visible focus, and keyboard operation.

---

## File Map

- `prototypes/chat-a/index.html`: semantic page shell, approved Chinese sample content, and no-script fallback.
- `prototypes/chat-a/styles.css`: visual tokens, desktop grid, collapsed sidebar, welcome/answer layouts, source disclosure, focus, zoom, and reduced-motion behavior.
- `prototypes/chat-a/app.js`: `#welcome/#answer` routing, sidebar state, form validation, recommendation/history navigation, source disclosure, and local feedback.
- `scripts/verify-chat-prototype.mjs`: structural, copy, style-token, interaction-hook, and no-network/no-storage assertions.
- `docs/qa/2026-07-30-chat-a-acceptance.md`: observed automated and browser verification results.
- `PROJECT_STATUS.md`: implementation and review status after browser acceptance.

---

### Task 1: Establish the Static Prototype Contract and Semantic Shell

**Files:**
- Create: `scripts/verify-chat-prototype.mjs`
- Create: `prototypes/chat-a/index.html`
- Create: `prototypes/chat-a/styles.css`
- Create: `prototypes/chat-a/app.js`

**Interfaces:**
- Produces HTML hooks: `[data-chat-shell]`, `[data-sidebar]`, `[data-view="welcome"]`, `[data-view="answer"]`, `[data-chat-form]`, `[data-chat-input]`, `[data-source-toggle]`, `[data-live-region]`.
- Produces URL state names consumed by Task 3: `welcome` and `answer`.

- [ ] **Step 1: Write the failing structural verifier**

Create `scripts/verify-chat-prototype.mjs` with:

```js
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const files = {
  html: path.join(root, 'prototypes', 'chat-a', 'index.html'),
  css: path.join(root, 'prototypes', 'chat-a', 'styles.css'),
  js: path.join(root, 'prototypes', 'chat-a', 'app.js'),
};

for (const file of Object.values(files)) await access(file);

const [html, css, js] = await Promise.all([
  readFile(files.html, 'utf8'),
  readFile(files.css, 'utf8'),
  readFile(files.js, 'utf8'),
]);
const source = [html, css, js].join('\n');

for (const hook of [
  'data-chat-shell',
  'data-sidebar',
  'data-view="welcome"',
  'data-view="answer"',
  'data-chat-form',
  'data-chat-input',
  'data-source-toggle',
  'data-live-region',
]) {
  assert.ok(source.includes(hook), `聊天原型缺少结构契约：${hook}`);
}

for (const copy of [
  'WILD FORCE',
  '今天想弄明白什么？',
  '新手一周练几次力量训练合适？',
  '知识库依据',
  '本地界面原型',
  '演示来源',
]) {
  assert.ok(html.includes(copy), `聊天原型缺少批准文案：${copy}`);
}

assert.doesNotMatch(source, /https?:\/\//i, '聊天原型不得包含远程地址');
assert.doesNotMatch(
  js,
  /\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB)\b/,
  '聊天原型不得发送请求或持久化聊天数据',
);

console.log('✓ 聊天原型结构、批准文案和本地数据边界齐全');
```

- [ ] **Step 2: Run the verifier and confirm the expected failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `ENOENT` for `prototypes/chat-a/index.html`.

- [ ] **Step 3: Create the complete semantic HTML shell**

Create `prototypes/chat-a/index.html` with these exact structural regions:

```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#f1f0eb" />
    <title>阿野 · 野性力量聊天原型</title>
    <link rel="icon" href="../shared/favicon.svg" />
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <div class="prototype-note" role="note">本地界面原型 · 不连接真实账号、知识库或云端历史</div>
    <div class="chat-shell" data-chat-shell data-sidebar-state="expanded">
      <aside class="sidebar" data-sidebar aria-label="会话历史">
        <header class="sidebar__brand">
          <a class="brand" href="#welcome" aria-label="野性力量聊天首页">
            <span class="brand__mark" aria-hidden="true">WF</span>
            <span class="brand__copy"><b>WILD FORCE</b><small>阿野</small></span>
          </a>
          <button class="icon-button" type="button" data-sidebar-toggle aria-expanded="true" aria-label="收起会话栏">←</button>
        </header>
        <button class="new-chat" type="button" data-new-chat><span aria-hidden="true">＋</span><span>新建对话</span></button>
        <nav class="history" aria-label="演示会话">
          <p class="eyebrow">TODAY</p>
          <button class="history__item" type="button" data-history-answer>
            <span>新手训练频率</span><small>演示历史</small>
          </button>
        </nav>
        <footer class="sidebar__account">
          <span class="avatar" aria-hidden="true">AY</span>
          <span><b>演示用户</b><small>已登录演示</small></span>
        </footer>
      </aside>

      <main class="workspace">
        <header class="topbar">
          <div><span class="calibration" aria-hidden="true"></span><b>KNOWLEDGE MODE</b><small>已审核知识优先</small></div>
          <div class="account-state"><span>AY</span><span>已登录演示</span></div>
        </header>

        <section class="view view--welcome" data-view="welcome" aria-labelledby="welcome-title">
          <div class="welcome">
            <p class="eyebrow">ASK. VERIFY. MOVE.</p>
            <span class="welcome__line" aria-hidden="true"></span>
            <h1 id="welcome-title">今天想弄明白什么？</h1>
            <div class="prompts" aria-label="推荐问题">
              <button type="button" data-example-answer><span>01</span>新手一周练几次力量训练合适？<i aria-hidden="true">↗</i></button>
              <button type="button" data-compose-prompt="深蹲时膝盖到底能不能超过脚尖？"><span>02</span>深蹲时膝盖到底能不能超过脚尖？<i aria-hidden="true">↗</i></button>
              <button type="button" data-compose-prompt="力量训练后一定要喝蛋白粉吗？"><span>03</span>力量训练后一定要喝蛋白粉吗？<i aria-hidden="true">↗</i></button>
              <button type="button" data-compose-prompt="帮我比较两个互相矛盾的健身说法。"><span>04</span>帮我比较两个互相矛盾的健身说法。<i aria-hidden="true">↗</i></button>
            </div>
          </div>
        </section>

        <section class="view view--answer" data-view="answer" aria-labelledby="answer-question" hidden inert>
          <article class="transcript">
            <header class="question">
              <p class="eyebrow">QUESTION / 01</p>
              <h1 id="answer-question">新手一周练几次力量训练合适？</h1>
            </header>
            <section class="answer" aria-labelledby="answer-title">
              <header class="answer__header">
                <div><p class="eyebrow">AYE / VERIFIED RESPONSE</p><h2 id="answer-title">先从能稳定恢复的频率开始</h2></div>
                <span class="evidence"><i aria-hidden="true"></i>知识库依据</span>
              </header>
              <p class="answer__lead">大多数新手从每周 2–3 次全身力量训练开始更容易坚持，也更方便观察恢复情况。</p>
              <div class="answer__body">
                <section><h3>为什么是 2–3 次</h3><p>刚开始训练时，动作学习和恢复能力比堆训练次数更重要。每周两次已经能让主要肌群得到规律刺激；恢复良好、时间充足时，可以增加到三次。</p></section>
                <section><h3>怎么开始</h3><ul><li>每次覆盖推、拉、蹲、髋和核心等基础动作。</li><li>相邻训练日尽量留出至少一天恢复。</li><li>先记录完成度、疲劳和动作稳定性，再决定是否增加训练量。</li></ul></section>
                <section><h3>什么时候需要调整</h3><p>如果连续几次训练都明显乏力、睡眠变差或同一部位疼痛，不要只靠意志加练。先减少训练量并检查动作；持续疼痛需要寻求专业评估。</p></section>
              </div>
              <div class="sources">
                <button type="button" class="sources__toggle" data-source-toggle aria-expanded="false" aria-controls="source-list"><span>SOURCES / 02</span><span data-source-label>展开</span></button>
                <div id="source-list" class="sources__list" data-source-list hidden>
                  <article><span>演示来源 · 知识库</span><h3>新手抗阻训练频率基础条目</h3><p>野性力量内部演示条目 · 版本 0.1</p><code>原始链接：正式知识库接入后提供</code></article>
                  <article><span>演示来源 · 指南</span><h3>成年人肌力活动频率摘要</h3><p>公开指南的界面演示摘要 · 不作为当前正式证据</p><code>原始链接：正式知识库接入后提供</code></article>
                </div>
              </div>
              <div class="answer-actions" aria-label="回答操作">
                <button type="button" data-answer-action="已复制">复制</button>
                <button type="button" data-answer-action="已重新生成演示回答">重新生成</button>
                <button type="button" data-answer-action="感谢反馈">有帮助</button>
                <button type="button" data-answer-action="已记录需改进">需改进</button>
              </div>
            </section>
          </article>
        </section>

        <div class="composer-wrap">
          <form class="composer" data-chat-form novalidate>
            <label for="chat-input">问阿野</label>
            <textarea id="chat-input" data-chat-input rows="1" placeholder="问一个健身问题，或粘贴两个矛盾说法" aria-describedby="composer-help composer-error"></textarea>
            <button type="submit" data-send-button aria-label="发送问题"><span>发送</span><i aria-hidden="true">↗</i></button>
          </form>
          <div class="composer-meta"><p id="composer-help">Enter 发送 · Shift+Enter 换行 · 阿野会区分知识库、实时来源与模型补充</p><p id="composer-error" data-input-error role="alert"></p></div>
        </div>
      </main>
    </div>
    <p class="sr-only" data-live-region aria-live="polite"></p>
    <noscript><p class="noscript-note">JavaScript 未启用；你仍可查看欢迎页，交互演示暂不可用。</p></noscript>
    <script type="module" src="./app.js"></script>
  </body>
</html>
```

- [ ] **Step 4: Add minimal valid companion files**

Create `prototypes/chat-a/styles.css`:

```css
:root { color-scheme: light; --paper: #f1f0eb; --ink: #121210; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); }
[hidden] { display: none !important; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
```

Create `prototypes/chat-a/app.js`:

```js
const allowedStates = new Set(['welcome', 'answer']);
document.documentElement.dataset.chatPrototype = allowedStates.has(location.hash.slice(1))
  ? location.hash.slice(1)
  : 'welcome';
```

- [ ] **Step 5: Run focused checks**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: PASS with `✓ 聊天原型结构、批准文案和本地数据边界齐全`.

Run: `node --check prototypes/chat-a/app.js`

Expected: exit code 0.

- [ ] **Step 6: Commit the semantic shell**

```bash
git add prototypes/chat-a scripts/verify-chat-prototype.mjs
git commit -m "feat: add Wild Force chat prototype shell"
```

---

### Task 2: Implement the Approved Editorial Visual System

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/styles.css`

**Interfaces:**
- Consumes the HTML hooks from Task 1.
- Produces CSS state contract: `[data-sidebar-state="collapsed"]`, `.view--welcome`, `.view--answer`, `.sources__list`, and `prefers-reduced-motion`.

- [ ] **Step 1: Extend the verifier with visual invariants**

Insert before the verifier's final `console.log`:

```js
for (const token of ['#f1f0eb', '#121210', '#75604d', '#85847d', '#d9542b']) {
  assert.ok(css.toLowerCase().includes(token), `聊天原型缺少批准色值：${token}`);
}
for (const contract of [
  '--sidebar-expanded: 272px',
  '--sidebar-collapsed: 72px',
  '--reading-width: 840px',
  '--composer-width: 960px',
  'data-sidebar-state="collapsed"',
  'prefers-reduced-motion',
  ':focus-visible',
]) {
  assert.ok(css.includes(contract), `聊天原型缺少视觉契约：${contract}`);
}
assert.doesNotMatch(css, /box-shadow:\s*0\s+\d+px\s+\d+px/i, '聊天正文不得使用厚重卡片阴影');
```

- [ ] **Step 2: Run the verifier and confirm the visual-contract failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `聊天原型缺少批准色值` or `聊天原型缺少视觉契约`.

- [ ] **Step 3: Replace the minimal stylesheet with the complete visual implementation**

Implement these exact CSS sections in `prototypes/chat-a/styles.css`:

```css
:root {
  color-scheme: light;
  --paper: #f1f0eb;
  --paper-raised: #f8f7f3;
  --ink: #121210;
  --wolf-brown: #75604d;
  --wolf-gray: #85847d;
  --energy: #d9542b;
  --danger: #b54736;
  --line: rgba(18, 18, 16, 0.18);
  --line-strong: rgba(18, 18, 16, 0.42);
  --sidebar-expanded: 272px;
  --sidebar-collapsed: 72px;
  --reading-width: 840px;
  --composer-width: 960px;
  --display: "Arial Narrow", "Roboto Condensed", "Microsoft YaHei UI", sans-serif;
  --body: "Microsoft YaHei UI", "PingFang SC", sans-serif;
}

* { box-sizing: border-box; }
html, body { min-width: 320px; min-height: 100%; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: var(--body); }
button, textarea { font: inherit; }
button { color: inherit; }
[hidden] { display: none !important; }
:focus-visible { outline: 2px solid var(--ink); outline-offset: 3px; box-shadow: 3px 3px 0 var(--energy); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.prototype-note { min-height: 28px; display: grid; place-items: center; border-bottom: 1px solid var(--line); font: 700 10px/1 var(--display); letter-spacing: .16em; text-transform: uppercase; }

.chat-shell { min-height: calc(100vh - 28px); display: grid; grid-template-columns: var(--sidebar-expanded) minmax(0, 1fr); transition: grid-template-columns 240ms cubic-bezier(.2,.8,.2,1); }
.chat-shell[data-sidebar-state="collapsed"] { grid-template-columns: var(--sidebar-collapsed) minmax(0, 1fr); }
.sidebar { min-width: 0; display: grid; grid-template-rows: auto auto minmax(0,1fr) auto; border-right: 1px solid var(--line-strong); overflow: hidden; }
.sidebar__brand, .sidebar__account { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 72px; padding: 16px; border-bottom: 1px solid var(--line); }
.sidebar__account { border-top: 1px solid var(--line); border-bottom: 0; justify-content: flex-start; }
.brand { min-width: 0; display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; }
.brand__mark, .avatar { width: 38px; height: 38px; flex: 0 0 38px; display: grid; place-items: center; border: 1px solid var(--ink); border-radius: 50%; font: 800 11px/1 var(--display); }
.brand__copy, .sidebar__account > span:last-child { min-width: 130px; display: grid; gap: 3px; }
.brand b, .brand small, .sidebar__account b, .sidebar__account small { white-space: nowrap; }
.brand b { font: 800 13px/1 var(--display); letter-spacing: -.02em; }
.brand small, .sidebar__account small { color: var(--wolf-gray); font-size: 11px; }
.icon-button { width: 38px; height: 38px; flex: 0 0 38px; border: 1px solid var(--line-strong); border-radius: 50%; background: transparent; cursor: pointer; }
.new-chat { margin: 18px 16px 10px; min-height: 44px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 1px solid var(--ink); border-radius: 999px; background: var(--ink); color: var(--paper); cursor: pointer; }
.history { padding: 20px 16px; overflow: auto; }
.eyebrow { margin: 0; color: var(--wolf-gray); font: 700 11px/1.2 var(--display); letter-spacing: .16em; text-transform: uppercase; }
.history__item { position: relative; width: 100%; margin-top: 12px; padding: 14px 12px 14px 18px; display: grid; gap: 4px; text-align: left; border: 0; border-top: 1px solid var(--line); background: transparent; cursor: pointer; }
.history__item::before { content: ""; position: absolute; left: 0; top: 14px; width: 2px; height: 24px; background: var(--energy); }
.history__item small { color: var(--wolf-gray); }
.chat-shell[data-sidebar-state="collapsed"] .brand__copy,
.chat-shell[data-sidebar-state="collapsed"] .new-chat span:last-child,
.chat-shell[data-sidebar-state="collapsed"] .history,
.chat-shell[data-sidebar-state="collapsed"] .sidebar__account > span:last-child { opacity: 0; visibility: hidden; }
.chat-shell[data-sidebar-state="collapsed"] .sidebar__brand { padding-inline: 16px; flex-direction: column; }
.chat-shell[data-sidebar-state="collapsed"] .sidebar__brand { min-height: 122px; }
.chat-shell[data-sidebar-state="collapsed"] .new-chat { width: 40px; margin-inline: auto; }

.workspace { min-width: 0; min-height: calc(100vh - 28px); display: grid; grid-template-rows: 72px minmax(0,1fr) auto; }
.topbar { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 0 32px; border-bottom: 1px solid var(--line); }
.topbar > div { display: flex; align-items: center; gap: 9px; }
.topbar b { font: 800 11px/1 var(--display); letter-spacing: .12em; }
.topbar small, .account-state { color: var(--wolf-gray); font-size: 11px; }
.calibration { width: 24px; height: 2px; background: var(--energy); }
.account-state span:first-child { width: 30px; height: 30px; display: grid; place-items: center; border: 1px solid var(--line-strong); border-radius: 50%; color: var(--ink); font: 800 10px/1 var(--display); }
.view { min-width: 0; overflow: auto; }
.view--welcome { display: grid; place-items: center; padding: 56px 32px 40px; }
.welcome { width: min(100%, 940px); }
.welcome__line { display: block; width: 54px; height: 2px; margin: 22px 0 28px; background: var(--energy); }
.welcome h1 { max-width: 780px; margin: 0 0 52px; font: 800 clamp(64px, 6.6vw, 96px)/.92 var(--display); letter-spacing: -.065em; }
.prompts { border-bottom: 1px solid var(--line-strong); }
.prompts button { width: 100%; min-height: 58px; display: grid; grid-template-columns: 42px 1fr auto; align-items: center; gap: 12px; padding: 0 4px; border: 0; border-top: 1px solid var(--line-strong); background: transparent; text-align: left; cursor: pointer; }
.prompts button span { color: var(--wolf-gray); font: 700 10px/1 var(--display); }
.prompts button i { font-style: normal; transition: transform 180ms ease; }
.prompts button:hover i { transform: translate(3px,-3px); }

.view--answer { padding: 56px 32px 64px; }
.transcript { width: min(100%, var(--reading-width)); margin: 0 auto; }
.question { padding-bottom: 40px; border-bottom: 1px solid var(--line-strong); }
.question h1 { max-width: 760px; margin: 16px 0 0; font: 750 clamp(30px,3vw,42px)/1.18 var(--display); letter-spacing: -.035em; }
.answer { padding-top: 42px; }
.answer__header { display: flex; align-items: flex-start; justify-content: space-between; gap: 28px; }
.answer__header h2 { margin: 12px 0 0; font: 750 24px/1.25 var(--display); }
.evidence { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; font-size: 12px; }
.evidence i { width: 26px; height: 2px; background: var(--energy); }
.answer__lead { margin: 36px 0; padding: 26px 0; border-block: 1px solid var(--line-strong); font-size: clamp(20px,2vw,24px); line-height: 1.55; font-weight: 650; }
.answer__body { display: grid; gap: 30px; font-size: 16px; line-height: 1.75; }
.answer__body h3 { margin: 0 0 8px; font: 750 16px/1.4 var(--display); }
.answer__body p, .answer__body ul { margin: 0; }
.answer__body li + li { margin-top: 8px; }
.sources { margin-top: 42px; border-block: 1px solid var(--line-strong); }
.sources__toggle { width: 100%; min-height: 58px; display: flex; justify-content: space-between; align-items: center; padding: 0; border: 0; background: transparent; font: 700 11px/1 var(--display); letter-spacing: .12em; cursor: pointer; }
.sources__list { padding-bottom: 22px; display: grid; gap: 12px; }
.sources__list article { padding: 18px 0; border-top: 1px solid var(--line); }
.sources__list span, .sources__list p, .sources__list code { color: var(--wolf-gray); font-size: 11px; }
.sources__list h3 { margin: 8px 0; font-size: 15px; }
.sources__list code { display: block; white-space: normal; font-family: var(--body); }
.answer-actions { display: flex; flex-wrap: wrap; gap: 6px 18px; padding-top: 18px; }
.answer-actions button { min-height: 40px; padding: 0; border: 0; border-bottom: 1px solid transparent; background: transparent; color: var(--wolf-gray); cursor: pointer; }
.answer-actions button:hover { color: var(--ink); border-color: var(--ink); }

.composer-wrap { padding: 12px 32px 18px; background: linear-gradient(180deg,rgba(241,240,235,0),var(--paper) 24%); }
.composer, .composer-meta { width: min(100%, var(--composer-width)); margin: 0 auto; }
.composer { min-height: 70px; display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: center; gap: 14px; padding: 10px 10px 10px 18px; border: 1px solid var(--line-strong); background: var(--paper-raised); }
.composer label { font: 800 10px/1 var(--display); letter-spacing: .12em; text-transform: uppercase; }
.composer textarea { width: 100%; max-height: 112px; resize: none; border: 0; outline: 0; background: transparent; line-height: 1.5; }
.composer button { min-width: 94px; min-height: 48px; display: flex; align-items: center; justify-content: center; gap: 10px; border: 1px solid var(--ink); border-radius: 999px; background: var(--ink); color: var(--paper); cursor: pointer; }
.composer button i { font-style: normal; }
.composer-meta { min-height: 22px; display: flex; justify-content: space-between; gap: 16px; padding-top: 7px; color: var(--wolf-gray); font-size: 10px; }
.composer-meta p { margin: 0; }
[data-input-error]:not(:empty) { color: var(--danger); }
.noscript-note { position: fixed; inset: auto 16px 16px; z-index: 5; padding: 12px; border: 1px solid var(--danger); background: var(--paper-raised); }

@media (max-width: 1100px) {
  .welcome h1 { font-size: clamp(58px,7vw,78px); }
  .view--answer, .view--welcome { padding-inline: 24px; }
}
@media (max-width: 760px) {
  .chat-shell { grid-template-columns: var(--sidebar-collapsed) minmax(0,1fr); }
  .sidebar .brand__copy, .sidebar .new-chat span:last-child, .sidebar .history, .sidebar .sidebar__account > span:last-child { display: none; }
  .topbar { padding-inline: 18px; }
  .topbar small, .account-state span:last-child { display: none; }
  .view--welcome, .view--answer { padding-inline: 18px; }
  .welcome h1 { font-size: clamp(44px,10vw,64px); }
  .composer-wrap { padding-inline: 18px; }
  .composer { grid-template-columns: minmax(0,1fr) auto; }
  .composer label { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; animation-duration: .01ms !important; animation-iteration-count: 1 !important; }
}
```

- [ ] **Step 4: Run focused visual-contract checks**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: PASS.

Run: `git diff --check`

Expected: exit code 0 with no whitespace errors.

- [ ] **Step 5: Commit the visual system**

```bash
git add prototypes/chat-a/styles.css scripts/verify-chat-prototype.mjs
git commit -m "feat: style Wild Force chat workspace"
```

---

### Task 3: Implement Hash Routing and Local Interactions

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs`
- Modify: `prototypes/chat-a/app.js`

**Interfaces:**
- Consumes: `setView(state)` where `state` is `welcome` or `answer`.
- Produces: hash-stable views, `data-sidebar-state`, `aria-expanded`, `hidden/inert` view isolation, source disclosure, composer validation, and live-region feedback.

- [ ] **Step 1: Extend the verifier with behavior hooks**

Insert before the verifier's final `console.log`:

```js
for (const contract of [
  "new Set(['welcome', 'answer'])",
  'function setView',
  "history.replaceState(null, '', '#welcome')",
  "window.addEventListener('hashchange'",
  'requestSubmit()',
  "event.key === 'Enter'",
  '!event.shiftKey',
  'sourceToggle.setAttribute',
  "sidebarState === 'expanded' ? 'collapsed' : 'expanded'",
  'liveRegion.textContent',
]) {
  assert.ok(js.includes(contract), `聊天原型缺少交互契约：${contract}`);
}
assert.match(js, /view\.inert\s*=\s*!active/, '隐藏视图没有退出键盘顺序');
```

- [ ] **Step 2: Run the verifier and confirm the interaction-contract failure**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL with `聊天原型缺少交互契约`.

- [ ] **Step 3: Replace the bootstrap module with the complete interaction module**

Replace `prototypes/chat-a/app.js` with:

```js
const allowedStates = new Set(['welcome', 'answer']);
const shell = document.querySelector('[data-chat-shell]');
const views = [...document.querySelectorAll('[data-view]')];
const sidebarToggle = document.querySelector('[data-sidebar-toggle]');
const newChat = document.querySelector('[data-new-chat]');
const historyAnswer = document.querySelector('[data-history-answer]');
const exampleAnswer = document.querySelector('[data-example-answer]');
const composePrompts = [...document.querySelectorAll('[data-compose-prompt]')];
const form = document.querySelector('[data-chat-form]');
const input = document.querySelector('[data-chat-input]');
const inputError = document.querySelector('[data-input-error]');
const sourceToggle = document.querySelector('[data-source-toggle]');
const sourceList = document.querySelector('[data-source-list]');
const sourceLabel = document.querySelector('[data-source-label]');
const answerActions = [...document.querySelectorAll('[data-answer-action]')];
const liveRegion = document.querySelector('[data-live-region]');

function normalizeState(hash = location.hash) {
  const state = hash.replace(/^#/, '');
  return allowedStates.has(state) ? state : 'welcome';
}

function setView(state, { updateHash = true, focus = false } = {}) {
  const nextState = allowedStates.has(state) ? state : 'welcome';
  for (const view of views) {
    const active = view.dataset.view === nextState;
    view.hidden = !active;
    view.inert = !active;
  }
  document.documentElement.dataset.chatPrototype = nextState;
  if (updateHash && location.hash !== `#${nextState}`) location.hash = nextState;
  if (!updateHash && !allowedStates.has(location.hash.slice(1))) {
    history.replaceState(null, '', '#welcome');
  }
  if (focus) {
    const heading = document.querySelector(`[data-view="${nextState}"] h1`);
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  }
}

function openAnswer(question) {
  const answerQuestion = document.querySelector('#answer-question');
  answerQuestion.textContent = question || '新手一周练几次力量训练合适？';
  inputError.textContent = '';
  setView('answer', { focus: true });
}

window.addEventListener('hashchange', () => setView(normalizeState(), { updateHash: false }));
sidebarToggle?.addEventListener('click', () => {
  const sidebarState = shell.dataset.sidebarState;
  const nextState = sidebarState === 'expanded' ? 'collapsed' : 'expanded';
  shell.dataset.sidebarState = nextState;
  const expanded = nextState === 'expanded';
  sidebarToggle.setAttribute('aria-expanded', String(expanded));
  sidebarToggle.setAttribute('aria-label', expanded ? '收起会话栏' : '展开会话栏');
  sidebarToggle.textContent = expanded ? '←' : '→';
  liveRegion.textContent = expanded ? '会话栏已展开' : '会话栏已收起';
});
newChat?.addEventListener('click', () => {
  input.value = '';
  inputError.textContent = '';
  setView('welcome', { focus: true });
});
historyAnswer?.addEventListener('click', () => openAnswer('新手一周练几次力量训练合适？'));
exampleAnswer?.addEventListener('click', () => openAnswer('新手一周练几次力量训练合适？'));
for (const prompt of composePrompts) {
  prompt.addEventListener('click', () => {
    input.value = prompt.dataset.composePrompt;
    input.focus();
    liveRegion.textContent = '问题已填入；当前原型只演示第一条问题的完整回答。';
  });
}
input?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
input?.addEventListener('input', () => {
  inputError.textContent = '';
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 112)}px`;
});
form?.addEventListener('submit', (event) => {
  event.preventDefault();
  const question = input.value.trim();
  if (!question) {
    inputError.textContent = '请输入问题后再发送。';
    input.focus();
    return;
  }
  if (question !== '新手一周练几次力量训练合适？') {
    inputError.textContent = '当前原型只演示“新手一周练几次力量训练合适？”的完整回答。';
    input.focus();
    return;
  }
  openAnswer(question);
});
sourceToggle?.addEventListener('click', () => {
  const expanded = sourceToggle.getAttribute('aria-expanded') === 'true';
  sourceToggle.setAttribute('aria-expanded', String(!expanded));
  sourceList.hidden = expanded;
  sourceLabel.textContent = expanded ? '展开' : '收起';
  liveRegion.textContent = expanded ? '来源已收起' : '来源已展开';
});
for (const action of answerActions) {
  action.addEventListener('click', () => {
    liveRegion.textContent = action.dataset.answerAction;
    action.dataset.feedback = 'true';
    window.setTimeout(() => delete action.dataset.feedback, 1200);
  });
}

setView(normalizeState(), { updateHash: false });
```

- [ ] **Step 4: Run focused interaction checks**

Run: `node --check prototypes/chat-a/app.js`

Expected: exit code 0.

Run: `node scripts/verify-chat-prototype.mjs`

Expected: PASS with both structural and interaction messages.

- [ ] **Step 5: Run the login regression verifier**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: all six existing login checks PASS, including the original reference hash.

- [ ] **Step 6: Commit the interactions**

```bash
git add prototypes/chat-a/app.js scripts/verify-chat-prototype.mjs
git commit -m "feat: add local chat prototype interactions"
```

---

### Task 4: Perform Browser Acceptance and Synchronize Durable Documentation

**Files:**
- Create: `docs/qa/2026-07-30-chat-a-acceptance.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`

**Interfaces:**
- Consumes the complete static prototype and verification commands.
- Produces observed QA evidence and marks the design/progress documents as implemented only after checks pass.

- [ ] **Step 1: Start or reuse the repository static server**

Run from the repository root:

```bash
python -m http.server 8770 --bind 127.0.0.1
```

Expected URL: `http://127.0.0.1:8770/prototypes/chat-a/#welcome`.

- [ ] **Step 2: Verify the 1440×1000 welcome state in Chromium**

Observe and record:

- title, four recommendation rows, composer, account state, and expanded sidebar fit without page-level horizontal scrolling;
- sidebar computed width is 272px;
- no wolf image, dark dashboard panel, thick card shadow, or persistent orange animation appears;
- console contains no fatal error.

Capture: `artifacts/screenshots/chat-a-welcome-1440.png`.

- [ ] **Step 3: Verify the ordinary answer and interactions**

In order:

1. Activate the first recommendation with the keyboard.
2. Confirm URL becomes `#answer` and focus moves to the question heading.
3. Expand and collapse `SOURCES / 02`; confirm demo labels and non-navigating source fields.
4. Activate all four answer actions; confirm polite live feedback without dialogs.
5. Collapse the sidebar; confirm computed width is 72px and the answer column remains readable.
6. Refresh; confirm `#answer` is restored.
7. Activate “新建对话”; confirm `#welcome` returns.
8. Submit an empty composer; confirm `请输入问题后再发送。` appears beside the composer.
9. Enter two lines with Shift+Enter, then send with Enter; confirm the page stays on `#welcome` and explains that only the first example has a complete answer.

Capture: `artifacts/screenshots/chat-a-answer-1440.png` and `artifacts/screenshots/chat-a-answer-collapsed-1440.png`.

- [ ] **Step 4: Verify constrained desktop and accessibility behavior**

- At 1024×1000, repeat welcome, answer, source expansion, and sidebar toggle; confirm no horizontal overflow or blocked controls.
- At 200% browser zoom, confirm the page remains operable and content can scroll without the composer covering the answer end.
- Emulate `prefers-reduced-motion: reduce`; confirm transitions are effectively removed.
- Complete new chat, recommendation, send, source toggle, answer actions, and sidebar toggle using only the keyboard.

Capture: `artifacts/screenshots/chat-a-answer-1024.png`.

- [ ] **Step 5: Run the full local quality gate**

Run each command separately:

```bash
node scripts/verify-chat-prototype.mjs
node --check prototypes/chat-a/app.js
node scripts/verify-login-prototypes.mjs
git diff --check
```

Expected: both verifiers PASS, JavaScript syntax exits 0, and no whitespace errors are reported.

- [ ] **Step 6: Record only observed results**

Create `docs/qa/2026-07-30-chat-a-acceptance.md` with:

```markdown
# Wild Force Chat A Prototype Acceptance

## Scope

- URL and tested commit
- Browser, viewport, zoom, and reduced-motion settings
- Explicit statement that this is a local interface prototype with no backend

## Automated Checks

- Exact command
- Observed exit code
- Observed output summary

## Browser Checks

- Welcome state
- Answer state
- Sidebar expanded/collapsed
- Source disclosure and answer actions
- Empty input, Enter, and Shift+Enter
- Keyboard-only and reduced-motion results
- Console result

## Screenshots

- Absolute or repository-relative artifact path for each captured image

## Remaining Boundaries

- Desktop-only static prototype
- Demo account/history/source content
- No model, knowledge base, storage, or authentication integration
```

Do not mark an unobserved check as passed; record any failure and keep `PROJECT_STATUS.md` in implementation rather than accepted state.

- [ ] **Step 7: Synchronize design and project status after passing QA**

In `DESIGN.md`, change the current-version sentence from “等待产品负责人复核落盘内容后进入原型实施” to “桌面端空白欢迎页与普通问答页已经完成本地原型实现与浏览器验收”.

In `PROJECT_STATUS.md`:

- move the desktop welcome/ordinary-answer prototype into “已完成” with the tested URL;
- keep Next.js, production authentication, cloud history, knowledge base, model integration, mobile chat, conflict comparison, and risk states under “尚未开始”;
- keep unknown asset authorization and remaining account-data decisions under “当前风险”.

- [ ] **Step 8: Commit the accepted slice**

```bash
git add DESIGN.md PROJECT_STATUS.md docs/qa/2026-07-30-chat-a-acceptance.md
git commit -m "docs: record chat prototype acceptance"
```

---

## Final Review Gate

Run:

```bash
git status --short
git log -4 --oneline
```

Expected: clean worktree and four focused commits for shell, visuals, interactions, and acceptance. Report exact commands, observed results, the local prototype URL, and the remaining production boundaries to the product owner.
