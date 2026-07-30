# Wild Strength Login Prototypes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build two locally runnable, visually comparable login prototypes for 野性力量: an original-source wrapper and an independently reconstructed version.

**Architecture:** Both prototypes are static HTML/CSS/JavaScript so visual selection does not prematurely lock the production stack. They share one dependency-free demo-auth controller and differ only in presentation: A opens on the untouched bundled reference page and routes its stable CTAs into the login gate, while B owns its rendering and uses a small isolated WebGL wolf stage with a static fallback.

**Tech Stack:** HTML5, CSS, browser ES modules, WebGL 1, Node.js 24 standard library, Python 3 static server, agent-browser 0.31.1.

## Global Constraints

- Do not modify `prototypes/login-a/original.html`; its baseline SHA-256 is `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`.
- Do not send network requests or persist credentials; all authentication behavior is visibly marked as simulated.
- Demo code is `246810`; whitelist identities are `demo@wildforce.local` and `13800138000`; demo passwords require at least 6 characters.
- B must not contain the reference brand name or the phrases `Lost within`, `From spark to starlight`, or `REVEAL AWAKEN DARE`.
- B must not require external fonts, scripts, stylesheets, images, or APIs.
- Both prototypes must work at 1440×1000 and 390×844, expose visible focus styles, and honor `prefers-reduced-motion`.
- Unknown-license wolf assets are local prototype references only, not production-approved assets.

---

### Task 1: Establish static verification and extract reference assets

**Files:**
- Create: `scripts/verify-login-prototypes.mjs`
- Create through declared extractor: `prototypes/login-b/assets/wolf-desktop.png`
- Create through declared extractor: `prototypes/login-b/assets/wolf-depth-desktop.png`
- Create through declared extractor: `prototypes/login-b/assets/wolf-mobile.jpg`
- Create through declared extractor: `prototypes/login-b/assets/wolf-depth-mobile.jpg`

**Interfaces:**
- Consumes: `scripts/extract-reference-assets.mjs`, `prototypes/login-a/original.html`.
- Produces: four deterministic image files and a zero-dependency verification command: `node scripts/verify-login-prototypes.mjs`.

- [x] **Step 1: Write the verifier before the pages exist**

The verifier must use only `node:assert/strict`, `node:crypto`, `node:fs/promises`, and `node:path`. It must assert:

```js
const originalHash = '48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175';
assert.equal(sha256(await readFile('prototypes/login-a/original.html')), originalHash);
for (const path of requiredFiles) await access(path);
assert.doesNotMatch(loginBSource, /Trionn|Lost within|From spark to starlight|REVEAL AWAKEN DARE/i);
assert.doesNotMatch(loginBSource, /https?:\/\//i);
```

It must also assert that both pages include the visible string `内测交互演示`, the four mode labels, the fixed demo code, and a reduced-motion media query.

- [x] **Step 2: Run the verifier and observe the expected baseline failure**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: non-zero exit with the first missing page or asset path under `prototypes/login-b`.

- [x] **Step 3: Extract all four assets using the existing declared script**

Run:

```bash
node scripts/extract-reference-assets.mjs \
  'C:/Users/38335/Documents/xwechat_files/wxid_l6n7i30utn5g22_733f/msg/file/2026-07/狼头源码删txt后缀.html(1).txt' \
  prototypes/login-b/assets
```

Expected: JSON naming `wolf-desktop.png`, `wolf-depth-desktop.png`, `wolf-mobile.jpg`, and `wolf-depth-mobile.jpg`; each output has a positive byte count.

- [x] **Step 4: Confirm file signatures and dimensions**

Run: `file prototypes/login-b/assets/*`

Expected: desktop files are 2048×1200 PNG; mobile files are 660×1434 JPEG.

### Task 2: Build the shared simulated-auth controller

**Files:**
- Create: `prototypes/shared/auth-demo.js`

**Interfaces:**
- Consumes: a root element with `data-auth-demo` and controls named `intent`, `identityKind`, `authKind`, `identity`, `secret`, `submit`, `sendCode`, `skip`, `reset`, and `contact`.
- Produces: `createAuthDemo(root, { onEnter, onPulse }) -> { destroy() }`.

- [x] **Step 1: Define a small state machine with exact states**

Use these stable values:

```js
const initialState = {
  intent: 'login',
  identityKind: 'email',
  authKind: 'password',
  view: 'form',
  status: 'idle'
};
```

`view` can be `form`, `reset`, or `contact`; `status` can be `idle`, `submitting`, `error`, or `success`.

- [x] **Step 2: Implement deterministic validation**

Rules:

```js
email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
phone: /^1\d{10}$/
password: secret.length >= 6
code: secret === '246810'
whitelist: ['demo@wildforce.local', '13800138000'].includes(identity)
```

Registration with a non-whitelisted identity returns `该账号尚未获得内测资格，请联系管理员`. Empty or malformed identity errors stay next to the identity field; password/code errors stay next to the secret field.

- [x] **Step 3: Implement actions without external side effects**

- `sendCode` sets a polite live-region message that the demo code is `246810` and calls `onPulse('code')`.
- `submit` validates, waits 700ms, sets success, calls `onPulse('success')`, then calls `onEnter({ mode: 'account' })` after the success message becomes visible.
- `skip` calls `onEnter({ mode: 'guest' })` after a short visible guest-status transition.
- `reset` changes the view without navigation; `contact` opens an accessible dialog and Escape closes it.
- `destroy` removes all event listeners and clears pending timers.

### Task 3: Build A — original-source entry gate

**Files:**
- Create: `prototypes/login-a/index.html`
- Create: `prototypes/login-a/styles.css`
- Create: `prototypes/login-a/app.js`

**Interfaces:**
- Consumes: `../shared/auth-demo.js`, `./original.html`.
- Produces: an untouched original landing page whose `OPEN THE TRAIL` and `ENTER HERE` controls open a full-screen login gate; `onEnter` restores the source page.

- [x] **Step 1: Create semantic page structure**

`index.html` must include:

```html
<iframe class="reference-stage" src="./original.html" title="参考源码完整页面" tabindex="0"></iframe>
<main class="access-gate" data-auth-demo aria-label="野性力量内测入口" hidden inert>
  <header class="top-rail">...</header>
  <section class="manifesto">...</section>
  <section class="reveal-slit" aria-hidden="true">...</section>
  <section class="auth-zone">...</section>
  <footer class="bottom-rail">...</footer>
</main>
```

The visible copy includes `野性力量`, `阿野`, `唤醒你的野性力量`, `权威知识，不替你编造答案。`, and `内测交互演示，不会发送短信或邮件`.

- [x] **Step 2: Implement source-style layout without a floating card**

Use a four-rail CSS grid, `1px solid var(--line)` separators, an oversized `clamp(4rem, 8vw, 9rem)` manifesto, pill switches, underlined field rows, and an orange focus marker. The reveal slit must use horizontal repeating bands and expose only a narrow portion of the running iframe.

- [x] **Step 3: Connect shared auth and exit choreography**

`app.js` calls `createAuthDemo`. After the same-origin iframe mounts, it changes only the runtime `#header-logo` text to `WILD FORCE` and captures `#s1-cta > a` / `#header-talk` before their original `/contact` navigation. Those CTAs disable iframe interaction and show the gate. `onPulse` toggles a short `data-pulse` attribute. `onEnter` sets `data-state="leaving"`; CSS collapses alternating horizontal bands, then the script hides the gate and restores iframe interaction. Reduced motion skips the collapse and restores immediately.

- [x] **Step 4: Check original integrity**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: original SHA assertion passes; remaining failure points to B files that are not complete yet.

### Task 4: Build B — maintainable reconstructed system

**Files:**
- Create: `prototypes/login-b/index.html`
- Create: `prototypes/login-b/styles.css`
- Create: `prototypes/login-b/app.js`
- Create: `prototypes/login-b/wolf-stage.js`

**Interfaces:**
- Consumes: `../shared/auth-demo.js` and the four local assets from Task 1.
- Produces: a self-contained login page and `createWolfStage(canvas, options) -> { pulse(kind), destroy() }`.

- [x] **Step 1: Build a brand-owned semantic composition**

Use one page grid with top/bottom rails, a left manifesto, a center `figure` containing canvas/static fallback, and a right auth zone. Do not iframe, copy original brand text, or use remote resources.

- [x] **Step 2: Implement the wolf rendering boundary**

`createWolfStage` must:

```js
return {
  pulse(kind) { /* temporarily raises scan/RGB intensity */ },
  destroy() { /* cancelAnimationFrame, remove listeners, release references */ }
};
```

The fragment shader samples the depth texture, offsets the color texture by at most 1.5% of UV space, and separates red/blue samples by less than 0.35% during a pulse. Pointer smoothing uses interpolation rather than direct jumps. If context creation, shader compile, texture load, or reduced-motion checks fail, set `data-renderer="static"` and leave the `<img>` fallback visible.

- [x] **Step 3: Recreate the scan-blind interaction in CSS and JS**

Place 10–14px horizontal mask bands with 8–12px gaps over the wolf. Ambient movement must remain under 3px; pointer response under 8px. Login-mode switches call `pulse('mode')`, code actions call `pulse('code')`, and success calls `pulse('success')`.

- [x] **Step 4: Connect auth behavior and success state**

After account success, keep the reconstructed scene visible and replace the form with `身份已确认 / 进入阿野`. Guest mode shows `游客模式 / 本机体验`; both provide a `重新查看登录页` control so the user can continue comparing without reloading.

- [x] **Step 5: Verify content and network independence**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: exit 0 and a summary listing all structural, content, asset, hash, and no-remote-resource assertions as passed.

### Task 5: Browser acceptance and visual critique

**Files:**
- Modify only if evidence requires: `prototypes/login-a/styles.css`, `prototypes/login-a/app.js`, `prototypes/login-b/styles.css`, `prototypes/login-b/app.js`, `prototypes/login-b/wolf-stage.js`.
- Create locally: `artifacts/screenshots/login-a-desktop.png`
- Create locally: `artifacts/screenshots/login-a-mobile-final.png`
- Create locally: `artifacts/screenshots/login-b-desktop-final.png`
- Create locally: `artifacts/screenshots/login-b-mobile-full.png`

**Interfaces:**
- Consumes: both completed static prototypes.
- Produces: screenshots and observed browser behavior for the user decision.

- [x] **Step 1: Start one static server**

Run from repository root: `python -m http.server 8770 --bind 127.0.0.1`

Expected URLs:

- `http://127.0.0.1:8770/prototypes/login-a/`
- `http://127.0.0.1:8770/prototypes/login-b/`

- [x] **Step 2: Test both pages at 1440×1000**

For each URL: open, take a DOM snapshot, switch 登录/注册, switch 邮箱/手机号, switch 密码/验证码, submit an invalid value, submit the demo value, open/close contact details, and exercise skip. Assert that every click produces the specified visible state and that the browser reports no fatal page error.

- [x] **Step 3: Test both pages at 390×844**

Repeat the primary login and skip paths. Inspect screenshots for horizontal overflow, clipped labels, overlapping manifesto/auth content, controls below 44px, and focus outlines hidden by overflow.

- [x] **Step 4: Test reduced motion and fallback**

Emulate or force reduced motion. Confirm static wolf composition, no pointer parallax, no long exit animation, and fully functional auth controls. Temporarily deny WebGL for B if the browser permits; otherwise invoke the page's explicit static-renderer query flag and confirm the same behavior.

- [x] **Step 5: Run final mechanical verification**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: exit 0. Record exact browser checks, screenshot paths, and any known reference-asset licensing risk in the handoff.
