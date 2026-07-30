# Wild Strength Wolf Portal Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild login prototype A as the approved “狼首门廊”: the untouched source landing page opens a visually continuous 24/48/28 portal with a restrained interactive wolf head and a quieter, fully functional auth panel.

**Architecture:** Keep the existing same-origin iframe wrapper and shared simulated-auth controller. Replace A's CSS-only reveal slit with a semantic wolf-stage host that reuses `createWolfStage` and the local desktop wolf/depth assets from B; configure A's default auth path without changing B's defaults. All visual rendering remains progressive enhancement, so static imagery, keyboard access, and auth behavior survive WebGL, motion, or asset failures.

**Tech Stack:** HTML5, CSS, browser ES modules, WebGL 1 through the existing renderer, Node.js 24 standard-library verification, Python 3 static server, Chromium browser acceptance.

## Global Constraints

- Do not modify `prototypes/login-a/original.html`; its SHA-256 must remain `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`.
- Preserve runtime `WILD FORCE` branding, `#header-talk` / `#s1-cta > a` interception, URL hash behavior, return behavior, and focus handoff.
- The desktop composition targets 24% manifesto / 48% wolf stage / 28% auth at 1440×1000.
- The A palette is `#F1F0EB`, `#121210`, `#24231F`, `#75604D`, `#85847D`, and `#D9542B`; energy orange stays below roughly 3% of visible area.
- A opens on email + verification code and uses “进入阿野” as the primary entry copy; phone, password, whitelist registration, reset, guest, and contact flows remain available.
- Do not send requests or persist credentials. Demo code remains `246810`; whitelist identities remain `demo@wildforce.local` and `13800138000`.
- Desktop may use WebGL depth/parallax; widths below 900px and `prefers-reduced-motion` must use a static wolf and short fades.
- The portrait asset currently depicts a different animal, so A must use `wolf-desktop.png` for both desktop and mobile fallback; do not reference `wolf-mobile.jpg` in A.
- Unknown-license wolf assets remain local prototype references only and are not approved for public production.
- Do not add dependencies or begin the Next.js, real-auth, chat, or knowledge-base work.

## File Map

- Modify `prototypes/shared/auth-demo.js`: accept optional initial auth kind and stable entry copy while preserving existing defaults for B.
- Modify `prototypes/login-a/index.html`: replace the reveal slit with the wolf stage and simplify the approved manifesto, rail, and auth copy.
- Modify `prototypes/login-a/app.js`: initialize/destroy the wolf renderer, connect pulses and entry choreography, and configure A's default auth path.
- Modify `prototypes/login-a/styles.css`: implement the approved palette, 24/48/28 portal, stage layers, form hierarchy, responsive stack, and reduced-motion states.
- Modify `scripts/verify-login-prototypes.mjs`: add structural regression assertions before implementation.
- Modify `docs/qa/2026-07-30-login-prototypes-acceptance.md`: record final commands, browser observations, screenshots, and the asset-license boundary.

---

### Task 1: Add A-specific auth configuration without changing B

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:56-120`
- Modify: `prototypes/shared/auth-demo.js:7-45, 138-150`

**Interfaces:**
- Consumes: `createAuthDemo(root, options)` and existing DOM roles.
- Produces: `createAuthDemo(root, { initialAuthKind: 'code', entryLabel: '进入阿野', onEnter, onPulse })`; omitted options retain B's password-first copy.

- [ ] **Step 1: Add failing source-level regression assertions**

Add after the shared no-side-effect assertion:

```js
assert.match(sharedAuth, /options\.initialAuthKind/, '共享认证不支持 A 版验证码默认路径');
assert.match(sharedAuth, /options\.entryLabel/, '共享认证不支持 A 版稳定主按钮文案');
```

- [ ] **Step 2: Run the verifier and confirm the intended failure**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: non-zero exit containing `共享认证不支持 A 版验证码默认路径`.

- [ ] **Step 3: Initialize the controller from validated options**

Near the callback options, add:

```js
const initialAuthKind = options.initialAuthKind === 'code' ? 'code' : 'password';
const entryLabel =
  typeof options.entryLabel === 'string' && options.entryLabel.trim()
    ? options.entryLabel.trim()
    : null;
```

Change the state and non-reset submit labels to:

```js
const state = {
  intent: 'login',
  identityKind: 'email',
  authKind: initialAuthKind,
  view: 'form',
  status: 'idle',
  destroyed: false,
};

// register branch
submitLabel.textContent = entryLabel ?? '验证资格并注册';

// login branch
submitLabel.textContent = entryLabel ?? '验证并进入';
```

Keep reset copy as `验证身份` and keep all status messages unchanged.

- [ ] **Step 4: Verify the shared controller and syntax**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/shared/auth-demo.js
```

Expected: both exit 0; B remains password-first because it passes neither option.

- [ ] **Step 5: Commit the isolated controller capability**

```bash
git add scripts/verify-login-prototypes.mjs prototypes/shared/auth-demo.js
git commit -m "feat: configure prototype auth entry defaults"
```

### Task 2: Replace A's reveal slit with the reusable wolf stage

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:101-119`
- Modify: `prototypes/login-a/index.html:34-181`
- Modify: `prototypes/login-a/app.js:1-181`

**Interfaces:**
- Consumes: `createWolfStage(canvas, { imageUrl, depthUrl, forceStatic }) -> { pulse(kind), destroy() }` from `../login-b/wolf-stage.js`.
- Produces: `[data-wolf-stage]`, `.wolf-canvas`, `[data-renderer-label]`, and A lifecycle wiring; auth still produces the original `onPulse(kind)` and `onEnter(payload)` events.

- [ ] **Step 1: Add failing A portal assertions**

Add assertions that require the approved semantic and lifecycle boundary:

```js
assert.match(loginAHtml, /data-wolf-stage/, 'A 版缺少动态狼头舞台');
assert.match(loginAHtml, /wolf-desktop\.png/, 'A 版缺少静态狼头降级');
assert.doesNotMatch(loginAHtml, /wolf-mobile\.jpg/, 'A 版移动端不能使用错误的动物素材');
assert.match(loginAHtml, /AWAKEN[\s\S]*THE FORCE[\s\S]*WITHIN/, 'A 版宣言未采用批准文案');
assert.match(loginAJs, /createWolfStage/, 'A 版未复用狼头渲染边界');
assert.match(loginAJs, /initialAuthKind:\s*'code'/, 'A 版没有默认邮箱验证码');
assert.match(loginAJs, /entryLabel:\s*'进入阿野'/, 'A 版主按钮文案未统一');
assert.match(loginAJs, /wolfStage\.destroy/, 'A 版没有释放狼头渲染资源');
```

- [ ] **Step 2: Run the verifier and confirm the structural failure**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: non-zero exit containing `A 版缺少动态狼头舞台`.

- [ ] **Step 3: Replace manifesto and slit markup**

Use this stage boundary, preserving all existing auth `data-*` hooks:

```html
<section class="manifesto" aria-labelledby="manifesto-title">
  <p class="eyebrow">THE INNER FRONTIER / 内在边界</p>
  <h1 id="manifesto-title"><span>AWAKEN</span><span>THE FORCE</span><span>WITHIN</span></h1>
  <p class="manifesto-copy">让证据穿过噪音。<br />和阿野一起，更清楚地训练。</p>
  <p class="manifesto-foot">WILD FORCE · EST. 2026</p>
</section>

<figure class="wolf-stage" data-wolf-stage data-renderer="loading">
  <div class="stage-topline"><span>THE GUARDIAN</span><span data-renderer-label>INITIALIZING</span></div>
  <picture class="wolf-fallback">
    <img src="../login-b/assets/wolf-desktop.png" alt="佩戴熔岩橙色扫描镜的黑色狼头" />
  </picture>
  <canvas class="wolf-canvas" aria-hidden="true"></canvas>
  <div class="shard-field" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
  <div class="blind-layer" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
  <div class="energy-axis" aria-hidden="true"><span></span></div>
  <figcaption><span>MOVE TO READ DEPTH</span><span>WOLF / 01</span></figcaption>
</figure>
```

Change the auth heading to `ENTER THE WILD` plus a visible Chinese `进入野性力量`, change the initial secret field markup to verification code, and add the visible persistence note `游客对话不保存 · 登录后可保存历史`.

- [ ] **Step 4: Initialize, pulse, choreograph, and destroy the stage**

At the top of `app.js`:

```js
import { createWolfStage } from '../login-b/wolf-stage.js';

const wolfCanvas = gate.querySelector('.wolf-canvas');
const staticMode = new URLSearchParams(window.location.search).has('static');
const wolfStage = createWolfStage(wolfCanvas, {
  imageUrl: '../login-b/assets/wolf-desktop.png',
  depthUrl: '../login-b/assets/wolf-depth-desktop.png',
  forceStatic: staticMode,
});
```

Configure auth and connect its events:

```js
const controller = createAuthDemo(gate, {
  initialAuthKind: 'code',
  entryLabel: '进入阿野',
  onPulse(kind) {
    wolfStage.pulse(kind);
    gate.dataset.pulse = kind;
    later(() => {
      if (gate.dataset.pulse === kind) delete gate.dataset.pulse;
    }, reduceMotion.matches ? 0 : 680);
  },
  onEnter(payload) {
    authCompleted = true;
    gate.dataset.entryMode = payload.mode;
    gate.dataset.state = 'leaving';
    wolfStage.pulse('success');
    // preserve existing delayed source-page restoration
  },
});
```

When showing the gate, set `data-state="entering"`, call `wolfStage.pulse('entrance')`, and change to `locked` after 1400ms (0ms reduced motion). Add one delegated `focusin` listener that calls `wolfStage.pulse('focus')` only for identity/secret inputs. Call `wolfStage.destroy()` in the existing one-shot `pagehide` cleanup.

- [ ] **Step 5: Run structural and syntax verification**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-a/app.js
node --check prototypes/login-b/wolf-stage.js
```

Expected: all exit 0; the original hash assertion remains first and passes.

- [ ] **Step 6: Commit the semantic portal and renderer lifecycle**

```bash
git add scripts/verify-login-prototypes.mjs prototypes/login-a/index.html prototypes/login-a/app.js
git commit -m "feat: add wolf portal to A login"
```

### Task 3: Implement the approved wolf-portal visual system

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:101-120`
- Modify: `prototypes/login-a/styles.css:1-1135`

**Interfaces:**
- Consumes: the stage and auth class names from Task 2 plus `data-renderer`, `data-pulse`, `data-state`, `data-status`, and `data-view` states.
- Produces: 24/48/28 desktop composition, mobile stack, static/WebGL crossfade, entry/success/return motion, and reduced-motion overrides.

- [ ] **Step 1: Add failing palette and layout assertions**

```js
for (const token of ['#f1f0eb', '#121210', '#24231f', '#75604d', '#85847d', '#d9542b']) {
  assert.ok(loginACss.toLowerCase().includes(token), `A 版缺少批准色值：${token}`);
}
assert.match(loginACss, /grid-template-columns:\s*minmax\(0,\s*24fr\)\s+minmax\(0,\s*48fr\)\s+minmax\(340px,\s*28fr\)/, 'A 版桌面比例不是 24/48/28');
assert.match(loginACss, /\[data-renderer="webgl"\][\s\S]*\.wolf-canvas/, 'A 版缺少 WebGL 渐进增强样式');
```

- [ ] **Step 2: Run the verifier and confirm the palette failure**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: non-zero exit containing `A 版缺少批准色值`.

- [ ] **Step 3: Replace the page skeleton and token system**

Use these exact foundations:

```css
:root {
  --paper: #f1f0eb;
  --ink: #121210;
  --wolf-dark: #24231f;
  --wolf-brown: #75604d;
  --wolf-gray: #85847d;
  --energy: #d9542b;
  --line: rgb(18 18 16 / 16%);
  --display: "Arial Narrow", "Roboto Condensed", "Microsoft YaHei UI", sans-serif;
  --body: "Microsoft YaHei UI", "PingFang SC", Arial, sans-serif;
}

.access-gate {
  display: grid;
  grid-template-columns: minmax(0, 24fr) minmax(0, 48fr) minmax(340px, 28fr);
  grid-template-rows: 58px minmax(0, 1fr) 34px;
  grid-template-areas: "top top top" "manifesto wolf auth" "bottom bottom bottom";
  background: var(--paper);
}
```

The top rail is visually floating (transparent field, only a lower hairline); manifesto padding is 30–44px and its condensed heading uses `clamp(3.5rem, 5.9vw, 7.2rem)` with `line-height: .78`; auth uses an ink background with paper text, maximum content width 390px, no rounded outer card, and one energy-colored focus marker. Remove the old `.reveal-slit`, `.slit-*`, and decorative manifesto fragment rules.

- [ ] **Step 4: Style the wolf as the only signature element**

The stage must be `position: relative; overflow: hidden; isolation: isolate; background: var(--paper)`. The fallback and canvas fill the stage; images use `object-fit: cover; object-position: 50% 50%`. Canvas opacity becomes 1 only under `[data-renderer="webgl"]`; fallback opacity becomes 0 only after the renderer is active. Add a paper edge vignette, eight low-opacity blinds, six polygon shards, and one thin energy scan aligned to the eyes. During `data-state="entering"`, shards converge and the wolf scales from `1.08` to `1`; during `data-pulse="success"`, the energy line and wolf receive one 680ms emphasis. Ambient movement stays under 3px.

- [ ] **Step 5: Rebalance the auth hierarchy**

Make the English eyebrow and `ENTER THE WILD` heading the header hierarchy, with Chinese support copy below. Keep intent switching full width; make identity/auth switches open rows with active underlines rather than three equally heavy pill groups. Inputs use transparent backgrounds and paper/gray text, button copy remains `进入阿野`, secondary actions are hairline-separated, and the persistent-history note sits immediately above the main button.

- [ ] **Step 6: Implement mobile and reduced-motion rules**

At `max-width: 899px`, use one column with areas `top`, `manifesto`, `wolf`, `auth`, `bottom`; set manifesto to approximately 250px, wolf to `clamp(300px, 92vw, 390px)`, and auth to auto height. Use the desktop wolf image with `object-position: 50% 46%`; keep the heading, wolf eyes, and auth title visible near the initial viewport. At `max-width: 430px`, keep field labels at 76px and allow mode controls to wrap without overflow. In the reduced-motion block, remove shard/blind/axis animation, canvas parallax visibility changes, and entry/exit duration while preserving static fallback and focus styles.

- [ ] **Step 7: Run mechanical verification**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-a/app.js
node --check prototypes/shared/auth-demo.js
git diff --check
```

Expected: every command exits 0; verifier reports the original source hash unchanged and A wolf-portal requirements present.

- [ ] **Step 8: Commit the approved visual system**

```bash
git add scripts/verify-login-prototypes.mjs prototypes/login-a/styles.css
git commit -m "style: unify A login with wolf landing"
```

### Task 4: Browser acceptance, visual critique, and durable QA record

**Files:**
- Modify only when screenshot evidence requires: `prototypes/login-a/index.html`, `prototypes/login-a/styles.css`, `prototypes/login-a/app.js`
- Modify: `docs/qa/2026-07-30-login-prototypes-acceptance.md`
- Create locally (ignored): `artifacts/screenshots/login-a-wolf-portal-desktop.png`
- Create locally (ignored): `artifacts/screenshots/login-a-wolf-portal-mobile.png`
- Create locally (ignored): `artifacts/screenshots/login-a-wolf-portal-reduced-motion.png`

**Interfaces:**
- Consumes: completed A portal at `http://127.0.0.1:8770/prototypes/login-a/` and `?static=1#login`.
- Produces: verified landing→login→return behavior, functional auth flows, responsive screenshots, and a written acceptance record.

- [ ] **Step 1: Start or reuse the local static server**

Run from the repository root: `python -m http.server 8770 --bind 127.0.0.1`.

Expected: `http://127.0.0.1:8770/prototypes/login-a/` returns the original landing page and `#login` opens the portal.

- [ ] **Step 2: Verify desktop behavior at 1440×1000**

Check both original CTAs, no white flash, the 24/48/28 hierarchy, wolf canvas/static fallback, email+code default, phone/password switches, invalid field messaging, demo code success, guest path, contact dialog Escape behavior, and return focus. Record `document.documentElement.scrollWidth === window.innerWidth`, all critical controls at least 44px, resource responses without 4xx, and no `pageerror` / fatal `console.error`.

- [ ] **Step 3: Verify mobile behavior at 390×844**

Check the order `brand → manifesto → wolf → auth`, confirm the animal remains a wolf, confirm no horizontal overflow, inspect virtual-keyboard-safe form access, and run the email-code and guest paths. Capture the mobile screenshot after the portal reaches its locked state.

- [ ] **Step 4: Verify static and reduced motion**

Open `?static=1#login` and emulate `prefers-reduced-motion: reduce`. Confirm `[data-renderer="static"]`, visible fallback, no pointer parallax or long transition, complete keyboard operation, and no auth delay caused by rendering.

- [ ] **Step 5: Critique and correct from screenshots**

Compare the landing and portal screenshots for continuous color, type, CTA tone, and central visual weight. Correct only evidenced problems: wolf eye crop, form overflow, manifesto collision, unreadable contrast, controls under 44px, or motion that masks input. Re-run Steps 2–4 after every correction.

- [ ] **Step 6: Record and run the final gate**

Update the QA document with exact commands, browser/version, viewport results, screenshot paths, original hash result, and the explicit unknown-license warning. Then run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/shared/auth-demo.js
node --check prototypes/login-a/app.js
node --check prototypes/login-b/app.js
node --check prototypes/login-b/wolf-stage.js
git diff --check
git status --short
```

Expected: verification and syntax checks exit 0; only intentional QA/code files are modified before the final commit.

- [ ] **Step 7: Commit the verified redesign**

```bash
git add prototypes/login-a/index.html prototypes/login-a/styles.css prototypes/login-a/app.js prototypes/shared/auth-demo.js scripts/verify-login-prototypes.mjs docs/qa/2026-07-30-login-prototypes-acceptance.md
git commit -m "feat: finish A wolf portal redesign"
```
