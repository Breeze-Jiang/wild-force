# Wild Force 品牌加载序列 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不修改参考源码的前提下，把 A 版首屏加载序列运行时统一为 `WILD FORCE` 品牌，并保留原有计数与退场时机。

**Architecture:** A 版父页面继续通过同源 iframe 承载 `original.html`。`app.js` 在 iframe 仍处于加载阶段时接入其 DOM，用幂等函数标记加载节点、替换品牌文字并向 iframe `<head>` 注入带稳定标记的局部样式；现有 MutationObserver 同时等待加载序列和顶部品牌，原始 bundle、计数逻辑与完成事件均不改动。

**Tech Stack:** 原生 HTML/CSS/JavaScript、同源 iframe DOM、MutationObserver、Node.js 静态契约检查、Chromium 真实页面验收。

## Global Constraints

- `prototypes/login-a/original.html` 必须保持字节级不变，SHA-256 必须为 `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`。
- 中央品牌为 `WILD FORCE`；加载副标为 `AWAKEN · THE FORCE`。
- 保留四角十字、三位滚动计数、约 2.2 秒总节奏与原有分层退场。
- 不增加联网字体、图片、依赖、第二层加载遮罩或额外等待。
- 加载增强只使用骨雾灰 `#D7D6D1`、煤黑 `#121210`、狼棕 `#75604D`、冷灰 `#85847D`、熔岩橙 `#D9542B`。
- `prefers-reduced-motion` 下取消新增的十字序列、字距变化和扫线，保留静态品牌与原完成时机。

---

### Task 1: 建立加载品牌的回归契约

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:157-185`
- Test: `scripts/verify-login-prototypes.mjs`

**Interfaces:**
- Consumes: `loginAJs` 字符串与既有 `expectedOriginalHash` 哈希基线。
- Produces: 对 `applyReferenceLoaderBrand`、`data-wild-force-loader-style`、加载文案、稳定选择器和低动效样式的静态契约。

- [x] **Step 1: 写入会失败的加载序列断言**

在现有 A 版入口断言之后加入：

```js
for (const expectedLoaderContract of [
  'applyReferenceLoaderBrand',
  'data-wild-force-loader-style',
  'data-wild-force-loader-root',
  '.pl-slot-strip',
  'AWAKEN',
  'THE FORCE',
]) {
  assert.ok(
    loginAJs.includes(expectedLoaderContract),
    `A 版缺少品牌加载契约：${expectedLoaderContract}`,
  );
}
assert.match(
  loginAJs,
  /prefers-reduced-motion:\s*reduce/,
  'A 版品牌加载增强缺少低动效降级',
);
```

- [x] **Step 2: 运行检查并确认新契约失败**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，首个错误为 `A 版缺少品牌加载契约：applyReferenceLoaderBrand`。

- [x] **Step 3: 提交测试契约与后续实现一起进入同一评审单元**

本任务暂不单独提交；Task 2 实现通过后与实现一起提交，避免主分支保留必然失败的检查。

### Task 2: 运行时接管加载序列

**Files:**
- Modify: `prototypes/login-a/app.js:19-146`
- Test: `scripts/verify-login-prototypes.mjs`

**Interfaces:**
- Consumes: iframe `Document`、加载品牌 span、`.pl-slot-strip`、现有顶部 `#header-logo`。
- Produces: `installReferenceLoaderStyles(doc): boolean`、`applyReferenceLoaderBrand(doc): 'ready' | 'pending' | 'missed'`、`applyReferenceHeaderBrand(doc): boolean` 与聚合的 `applyReferenceBrand(doc): 'ready' | 'pending' | 'missed'`。

- [x] **Step 1: 增加稳定选择器和 iframe 局部样式注入函数**

在 `referenceEntrySelector` 后加入常量，并在现有品牌函数前加入下面的完整实现：

```js
const referenceLoaderStyleSelector = 'style[data-wild-force-loader-style]';

function installReferenceLoaderStyles(doc) {
  if (doc.querySelector(referenceLoaderStyleSelector)) return true;
  if (!doc.head) return false;

  const style = doc.createElement('style');
  style.setAttribute('data-wild-force-loader-style', '');
  style.textContent = `
    [data-wild-force-loader-root] {
      background: #d7d6d1 !important;
      color: #121210 !important;
    }
    [data-wild-force-loader-root] .pl-overlay > div,
    [data-wild-force-loader-frame] > div:first-child {
      background: #d7d6d1 !important;
    }
    [data-wild-force-loader-frame] {
      isolation: isolate;
    }
    [data-wild-force-loader-frame] > div:first-child { z-index: 0; }
    [data-wild-force-loader-frame] > svg { z-index: 1; }
    [data-wild-force-loader-frame] > span,
    [data-wild-force-loader-frame] > div:last-child { z-index: 3; }
    [data-wild-force-loader-frame] svg rect {
      stroke: #75604d !important;
      stroke-opacity: 0.62;
    }
    [data-wild-force-loader-frame]::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 1;
      pointer-events: none;
      border: 1px solid rgba(117, 96, 77, 0.22);
    }
    [data-wild-force-loader-frame]::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: 2;
      padding: 2px;
      pointer-events: none;
      background: linear-gradient(
        90deg,
        transparent 0 72%,
        rgba(117, 96, 77, 0.54) 88%,
        #d9542b 96%,
        transparent 100%
      );
      background: conic-gradient(
        from -105deg,
        transparent 0 78%,
        rgba(117, 96, 77, 0.7) 87%,
        #d9542b 94%,
        transparent 100%
      );
      background: conic-gradient(
        from var(--wf-loader-angle),
        transparent 0 78%,
        rgba(117, 96, 77, 0.7) 87%,
        #d9542b 94%,
        transparent 100%
      );
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
      -webkit-mask-composite: xor;
      mask-composite: exclude;
      animation: wf-loader-trace 1.35s cubic-bezier(0.22, 1, 0.36, 1) 0.32s both;
    }
    [data-wild-force-loader-brand] {
      display: inline-block;
      color: #121210;
      font-family: 'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', sans-serif !important;
      font-size: 1.65rem !important;
      font-weight: 800 !important;
      line-height: 0.92;
      letter-spacing: 0.08em !important;
      white-space: nowrap;
      transform-origin: center;
      animation: wf-loader-gather 1.72s cubic-bezier(0.22, 1, 0.36, 1) 0.08s both;
    }
    [data-wild-force-loader-tagline] {
      color: #4f4e49;
      letter-spacing: 0.24em !important;
    }
    [data-wild-force-loader-point] {
      color: #121210;
      transform-origin: center;
      animation: wf-loader-calibrate 0.48s cubic-bezier(0.22, 1, 0.36, 1)
        calc(0.14s + var(--wf-point-index) * 0.08s) both;
    }
    [data-wild-force-loader-counter] {
      color: #121210;
      font-variant-numeric: tabular-nums;
      letter-spacing: 0.08em;
    }
    @property --wf-loader-angle {
      syntax: '<angle>';
      inherits: false;
      initial-value: -105deg;
    }
    @keyframes wf-loader-trace {
      0% { opacity: 0; --wf-loader-angle: -105deg; }
      22% { opacity: 0.32; }
      82% { opacity: 0.58; }
      100% { opacity: 0; --wf-loader-angle: 250deg; }
    }
    @keyframes wf-loader-gather {
      0% { opacity: 0.22; letter-spacing: -0.04em; transform: scaleX(0.68); }
      28% { opacity: 1; }
      82% { text-shadow: 0 0 0 rgba(217, 84, 43, 0); transform: scaleX(0.84); }
      91% { text-shadow: 0 0 18px rgba(217, 84, 43, 0.24); transform: scaleX(0.88); }
      100% { text-shadow: 0 0 0 rgba(217, 84, 43, 0); transform: scaleX(0.84); }
    }
    @keyframes wf-loader-calibrate {
      0% { opacity: 0.18; transform: scale(0.55) rotate(-45deg); }
      72% { opacity: 1; transform: scale(1.12) rotate(0deg); }
      100% { opacity: 1; transform: scale(1) rotate(0deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      [data-wild-force-loader-frame]::before { display: none; }
      [data-wild-force-loader-brand],
      [data-wild-force-loader-point] { animation: none !important; }
      [data-wild-force-loader-brand] { opacity: 1; transform: scaleX(0.84); }
      [data-wild-force-loader-point] { opacity: 1; transform: none; }
    }
  `;
  doc.head.append(style);
  return true;
}
```

- [x] **Step 2: 标记并替换原加载节点，保持函数幂等**

加入：

```js
function applyReferenceLoaderBrand(doc) {
  if (doc.documentElement?.dataset.wildForceLoaderReady === 'true') return 'ready';

  const brand = [...doc.querySelectorAll('span')].find((node) => {
    return node.textContent?.trim().toLowerCase() === 'feylin';
  });
  if (!brand) {
    return doc.documentElement?.dataset.trionnReady === 'true' ? 'missed' : 'pending';
  }

  const overlay = [...doc.querySelectorAll('.pl-overlay')].find((node) => {
    return node.parentElement?.contains(brand);
  });
  const root = overlay?.parentElement;
  const frame = brand.parentElement?.parentElement;
  const tagline = frame?.nextElementSibling;
  const taglineParts = tagline ? [...tagline.children] : [];
  const strips = root ? [...root.querySelectorAll('.pl-slot-strip')] : [];
  const counter = strips.length === 3 ? strips[0].parentElement?.parentElement : null;
  const points = frame
    ? [...frame.querySelectorAll('span')].filter((node) => node.textContent?.trim() === '+')
    : [];

  if (!root || !frame || !overlay || taglineParts.length !== 3 || !counter || points.length !== 4) {
    return 'pending';
  }
  if (!installReferenceLoaderStyles(doc)) return 'pending';

  root.setAttribute('data-wild-force-loader-root', '');
  frame.setAttribute('data-wild-force-loader-frame', '');
  brand.setAttribute('data-wild-force-loader-brand', '');
  brand.textContent = 'WILD FORCE';
  tagline.setAttribute('data-wild-force-loader-tagline', '');
  taglineParts[0].textContent = 'AWAKEN';
  taglineParts[1].textContent = '·';
  taglineParts[2].textContent = 'THE FORCE';
  counter.setAttribute('data-wild-force-loader-counter', '');
  points.forEach((point, index) => {
    point.setAttribute('data-wild-force-loader-point', '');
    point.style.setProperty('--wf-point-index', String(index));
  });
  doc.documentElement.dataset.wildForceLoaderReady = 'true';
  return 'ready';
}
```

- [x] **Step 3: 把顶部品牌与加载品牌分别处理，再聚合完成条件**

把原 `applyReferenceBrand` 改为：

```js
function setReferenceAttribute(element, name, value) {
  if (element.getAttribute(name) === value) return;
  element.setAttribute(name, value);
}

function applyReferenceHeaderBrand(doc) {
  const logo = doc.querySelector('#header-logo');
  if (!logo) return false;

  setReferenceAttribute(logo, 'aria-label', 'Wild Force Home');
  const logoText = logo.querySelector('svg text');
  if (!logoText) return false;

  if (logoText.textContent !== 'WILD FORCE') logoText.textContent = 'WILD FORCE';
  setReferenceAttribute(logoText, 'font-size', '15');
  setReferenceAttribute(logoText, 'letter-spacing', '1');
  setReferenceAttribute(logoText, 'textLength', '90');
  setReferenceAttribute(logoText, 'lengthAdjust', 'spacingAndGlyphs');
  return true;
}

function applyReferenceBrand(doc) {
  const loaderStatus = applyReferenceLoaderBrand(doc);
  const headerReady = applyReferenceHeaderBrand(doc);
  return headerReady ? loaderStatus : 'pending';
}

function completeReferenceBranding(status) {
  const previousStatus = document.body.dataset.referenceLoader;
  document.body.dataset.referenceReady = 'true';
  document.body.dataset.referenceLoader = status === 'ready' ? 'branded' : 'missed';
  if (status === 'missed' && previousStatus !== 'missed') {
    console.warn('Wild Force loader branding missed the source loading window.');
  }
}
```

- [x] **Step 4: 在 iframe 尚处于加载阶段时开始观察**

在 `waitForReferenceBrand` 中先保护 `doc.documentElement`，并把启动逻辑改为对现有文档立即调用：

```js
function waitForReferenceBrand(doc) {
  brandObserver?.disconnect();
  brandObserver = null;

  const initialStatus = applyReferenceBrand(doc);
  if (initialStatus !== 'pending') {
    completeReferenceBranding(initialStatus);
    return;
  }
  if (!doc.documentElement) return;

  brandObserver = new MutationObserver(() => {
    const status = applyReferenceBrand(doc);
    if (status === 'pending') return;
    brandObserver?.disconnect();
    brandObserver = null;
    completeReferenceBranding(status);
  });
  brandObserver.observe(doc.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
  });
}
```

把：

```js
if (referenceStage.contentDocument?.readyState === 'complete') wireReferencePage();
```

替换为：

```js
if (referenceStage.contentDocument) wireReferencePage();
```

- [x] **Step 5: 运行自动检查**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-a/app.js
```

Expected: 两条命令退出码均为 0；输出继续包含 `✓ 原始源码哈希未改变`。

- [x] **Step 6: 提交运行时实现**

```bash
git add prototypes/login-a/app.js scripts/verify-login-prototypes.mjs
git commit -m "feat: brand the Wild Force loading sequence"
```

### Task 3: 真实页面视觉验收

**Files:**
- Modify: `docs/qa/2026-07-30-login-prototypes-acceptance.md:3-79`
- Create: `artifacts/screenshots/login-a-loader-wild-force-desktop.png`（本地证据，不提交）
- Create: `artifacts/screenshots/login-a-loader-wild-force-mobile.png`（本地证据，不提交）
- Test: `http://127.0.0.1:8770/prototypes/login-a/`

**Interfaces:**
- Consumes: Task 2 注入的 `data-wild-force-loader-*` 标记与原加载完成事件。
- Produces: 桌面、移动、低动效和原始哈希的验收记录及本地截图。

- [x] **Step 1: 桌面加载态检查**

以 1440×1000 打开 A 版并在计数运行时截图。iframe 内断言：

```js
const doc = document.querySelector('#reference-stage').contentDocument;
const brand = doc.querySelector('[data-wild-force-loader-brand]');
const tagline = doc.querySelector('[data-wild-force-loader-tagline]');
const points = doc.querySelectorAll('[data-wild-force-loader-point]');
const style = doc.querySelector('style[data-wild-force-loader-style]');
({
  brand: brand?.textContent,
  tagline: tagline?.textContent.replace(/\s+/g, ' ').trim(),
  points: points.length,
  hasStyle: Boolean(style),
  viewportWidth: document.documentElement.clientWidth,
  scrollWidth: document.documentElement.scrollWidth,
});
```

Expected: `brand === 'WILD FORCE'`、副标等价于 `AWAKEN · THE FORCE`、`points === 4`、`hasStyle === true`、`viewportWidth === scrollWidth === 1440`。

- [x] **Step 2: 移动端与低动效检查**

以 390×844 重复刷新并截图；随后在导航前启用 `prefers-reduced-motion: reduce`。Expected：品牌和副标不挤压、页面无横向溢出；低动效时品牌、十字和轨迹没有新增 CSS 动画，加载完成后仍正常进入落地页。

- [x] **Step 3: 更新验收记录并运行最终检查**

在 QA 表格加入品牌加载序列的桌面、移动和低动效结果，在截图清单加入两个本地证据文件。运行：

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-a/app.js
git diff --check
```

Expected: 全部退出码为 0，且 `original.html` 哈希仍为固定值。

- [x] **Step 4: 提交验收记录**

```bash
git add docs/qa/2026-07-30-login-prototypes-acceptance.md
git commit -m "docs: record Wild Force loader acceptance"
```
