# 野性力量狼头连续镜头优化 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 A 版从落地页进入登录页时保持狼头连续可见、消除先暗后亮，并让登录狼头复用落地页的指针响应、呼吸和深度运动规律。

**Architecture:** 保留 `original.html` 字节不变，由 `login-a/app.js` 编排落地页、桥接期和稳定登录期；现有 WebGL 边界增加可选的 `landing` 运动配置、就绪信号和暂停接口，B 版继续使用默认配置。登录页百叶回弹由 A 版小型控制器独立负责，CSS 只承担可预测的布局、亮度和阶段过渡。

**Tech Stack:** 原生 HTML/CSS/JavaScript、WebGL 1、Node.js 结构验证脚本、Chromium 真实浏览器验收；不新增包或网络依赖。

## Global Constraints

- `prototypes/login-a/original.html` 不得修改，SHA-256 必须保持 `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`。
- 当前成果仍是本地视觉和模拟认证原型，不新增请求、账号、持久化、依赖或生产素材授权声明。
- 保留落地页两个 CTA、`#login`、返回、登录/注册、邮箱/手机、密码/验证码、游客、白名单、键盘焦点与页面清理语义。
- 登录入场不调用 `pulse('entrance')`；输入聚焦和模式切换不得照亮整个狼头。
- 桥接目标时序为 `0–160ms` 保持落地页末帧、`160–760ms` 建立登录框架、`760–1100ms` 出现内容、`1100ms` 后稳定。
- 狼头主体相邻关键帧不得出现肉眼可见的亮度台阶；同一可见登录狼区域在揭幕中间态与稳定态的平均亮度差目标不超过约 8%。
- 小于 900px、`prefers-reduced-motion`、`?static=1`、WebGL 或纹理失败时使用稳定静态狼头，不播放复杂过渡。

---

### Task 1: 为 WebGL 狼头增加落地页运动配置和可暂停生命周期

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:9-249`
- Modify: `prototypes/login-b/wolf-stage.js:11-227`

**Interfaces:**
- Consumes: `createWolfStage(canvas, { imageUrl, depthUrl, forceStatic })` 现有调用约定。
- Produces: `createWolfStage(canvas, options)` 新增可选 `motionProfile: 'legacy' | 'landing'`、`startPaused: boolean`；返回 `{ ready, pulse, setActive, destroy }`，其中 `ready` 解析为 `'webgl' | 'static'`，`setActive(boolean)` 只控制动画循环，不释放纹理。

- [x] **Step 1: 写入失败的结构契约**

在 `assert.match(wolfStage, /releaseWebGL/, ...)` 后加入：

```js
for (const [pattern, message] of [
  [/motionProfile/, '狼头渲染器缺少可选运动配置'],
  [/pointerEase:\s*0\.07/, '落地页运动配置没有对齐指针响应'],
  [/breathRate:\s*0\.0012/, '落地页运动配置没有对齐呼吸节奏'],
  [/baseDisplacement:\s*0\.03/, '落地页运动配置没有对齐基础深度位移'],
  [/breathDisplacement:\s*0\.012/, '落地页运动配置没有对齐呼吸位移'],
  [/function setActive\(/, '狼头渲染器缺少暂停接口'],
  [/const ready = new Promise/, '狼头渲染器缺少纹理就绪信号'],
]) {
  assert.match(wolfStage, pattern, message);
}
```

- [x] **Step 2: 运行检查并确认失败**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，首个错误为“狼头渲染器缺少可选运动配置”。

- [x] **Step 3: 添加运动配置和 shader 参数**

在 shader 常量之前加入配置；默认值必须保持 B 版当前节奏：

```js
const MOTION_PROFILES = {
  legacy: {
    pointerEase: 0.055,
    breathRate: 0.00055,
    baseDisplacement: 0.015,
    breathDisplacement: 0,
    verticalBreath: 0.0013,
    rgbShift: 0.0035,
  },
  landing: {
    pointerEase: 0.07,
    breathRate: 0.0012,
    baseDisplacement: 0.03,
    breathDisplacement: 0.012,
    verticalBreath: 0,
    rgbShift: 0.0018,
  },
};
```

将 fragment shader 的运动 uniforms 和 `main` 中对应计算替换为：

```glsl
uniform float uPointerScale;
uniform float uVerticalBreath;
uniform float uRgbShift;

float depth = texture2D(uDepth, uv).r - 0.5;
vec2 parallax = depth * (uPointer * uPointerScale + vec2(0.0, uVerticalBreath));
vec2 warpedUv = clamp(uv + parallax, 0.002, 0.998);
float rgbShift = uPulse * uRgbShift;
```

在 `createWolfStage` 开头解析配置：

```js
const profile = MOTION_PROFILES[options.motionProfile] ?? MOTION_PROFILES.legacy;
let requestedActive = options.startPaused !== true;
let rendererReady = false;
let resolveReady;
const ready = new Promise((resolve) => {
  resolveReady = resolve;
});
```

为新增 uniforms 建立 locations，并在 `render(time)` 中使用：

```js
const breathing = Math.sin(time * profile.breathRate) * 0.5 + 0.5;
const pointerScale =
  profile.baseDisplacement + profile.breathDisplacement * breathing;
const verticalBreath =
  Math.sin(time * profile.breathRate) * profile.verticalBreath;

pointer.x += (pointer.targetX - pointer.x) * profile.pointerEase;
pointer.y += (pointer.targetY - pointer.y) * profile.pointerEase;
gl.uniform1f(locations.pointerScale, pointerScale);
gl.uniform1f(locations.verticalBreath, verticalBreath);
gl.uniform1f(locations.rgbShift, profile.rgbShift);
```

- [x] **Step 4: 添加就绪和暂停接口**

统一由以下函数启动或停止唯一动画循环：

```js
function syncRenderLoop() {
  const shouldRender = requestedActive && !document.hidden && rendererReady && !destroyed;
  if (!shouldRender) {
    cancelAnimationFrame(frame);
    frame = 0;
    return;
  }
  if (!frame) frame = requestAnimationFrame(render);
}

function setActive(nextActive) {
  requestedActive = Boolean(nextActive);
  syncRenderLoop();
}
```

`render` 每帧开始先令 `frame = 0`，绘制完成后调用 `syncRenderLoop()`；监听 `document.visibilitychange` 并调用 `syncRenderLoop()`。纹理成功后设置 `rendererReady = true`、`resolveReady('webgl')`；静态、初始化失败和纹理失败路径都必须 `resolveReady('static')`。所有返回路径统一暴露：

```js
return { ready, pulse, setActive, destroy };
```

`destroy()` 继续取消帧、移除监听、断开 `ResizeObserver` 并释放 WebGL。

- [x] **Step 5: 运行聚焦检查**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-b/wolf-stage.js
```

Expected: 两条命令退出码均为 0；验证器仍输出“✓ 原始源码哈希未改变”。

- [x] **Step 6: 提交运动边界**

```bash
git add scripts/verify-login-prototypes.mjs prototypes/login-b/wolf-stage.js
git commit -m "feat: align wolf motion profile"
```

### Task 2: 编排落地页到登录页的连续镜头

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:157-239`
- Modify: `prototypes/login-a/app.js:1-93,330-410`

**Interfaces:**
- Consumes: Task 1 的 `ready: Promise<'webgl' | 'static'>` 与 `setActive(boolean)`。
- Produces: `setPortalPhase('reference' | 'bridge' | 'content' | 'locked')`；在 `body.dataset.portalPhase` 和 `gate.dataset.phase` 暴露同名阶段供 CSS 与浏览器验收读取。

- [x] **Step 1: 写入失败的入口阶段断言**

在 A 版 JavaScript 检查附近加入：

```js
for (const [pattern, message] of [
  [/motionProfile:\s*'landing'/, 'A 版没有使用落地页运动配置'],
  [/startPaused:\s*true/, 'A 版没有在落地页阶段暂停登录狼头'],
  [/const PORTAL_TIMINGS/, 'A 版缺少连续镜头时序'],
  [/function setPortalPhase\(/, 'A 版缺少可观察的镜头阶段'],
  [/function clearPortalTimers\(/, 'A 版没有隔离连续镜头计时器'],
  [/wolfStage\.setActive\(true\)/, 'A 版进入登录时没有恢复狼头渲染'],
  [/wolfStage\.setActive\(false\)/, 'A 版返回落地页时没有暂停狼头渲染'],
  [/portalPhase/, 'A 版没有暴露连续镜头状态'],
]) {
  assert.match(loginAJs, pattern, message);
}
assert.doesNotMatch(
  loginAJs,
  /wolfStage\.pulse\(['"]entrance['"]\)/,
  'A 版登录入场仍会触发整个狼头强脉冲',
);
```

- [x] **Step 2: 运行检查并确认失败**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，首个错误为“A 版没有使用落地页运动配置”。

- [x] **Step 3: 配置 A 版渲染器和阶段时序**

将创建代码改为：

```js
const wolfStage = createWolfStage(wolfCanvas, {
  imageUrl: '../login-b/assets/wolf-desktop.png',
  depthUrl: '../login-b/assets/wolf-depth-desktop.png',
  forceStatic: staticMode,
  motionProfile: 'landing',
  startPaused: true,
});

const PORTAL_TIMINGS = Object.freeze({
  bridge: 160,
  content: 760,
  locked: 1100,
});
const portalTimers = new Set();

function setPortalPhase(phase) {
  document.body.dataset.portalPhase = phase;
  gate.dataset.phase = phase;
}

function portalLater(callback, delay) {
  const timer = window.setTimeout(() => {
    portalTimers.delete(timer);
    callback();
  }, delay);
  portalTimers.add(timer);
}

function clearPortalTimers() {
  portalTimers.forEach((timer) => window.clearTimeout(timer));
  portalTimers.clear();
}

wolfStage.ready.then((renderer) => {
  gate.dataset.wolfReady = renderer;
});
```

- [x] **Step 4: 重写进入和返回编排，保留无障碍状态**

`showReference` 必须在现有 hidden/inert/focus 逻辑之外执行：

```js
clearPortalTimers();
wolfStage.setActive(false);
referenceStage.style.visibility = 'visible';
setPortalPhase('reference');
```

`showLoginGate` 保持原 iframe 立即 `inert`、`aria-hidden` 和 `pointerEvents = 'none'`，但视觉隐藏延迟到稳定阶段；不调用 entrance pulse：

```js
clearPortalTimers();
wolfStage.setActive(true);
referenceStage.style.visibility = 'visible';
setPortalPhase(reduceMotion.matches ? 'locked' : 'bridge');

if (!reduceMotion.matches) {
  portalLater(() => {
    setPortalPhase('content');
    identityInput.focus({ preventScroll: true });
  }, PORTAL_TIMINGS.bridge);
  portalLater(() => {
    setPortalPhase('locked');
    referenceStage.style.visibility = 'hidden';
    if (gate.dataset.state === 'entering') gate.dataset.state = 'locked';
  }, PORTAL_TIMINGS.locked);
} else {
  referenceStage.style.visibility = 'hidden';
  identityInput.focus({ preventScroll: true });
}
```

删除原先紧随 `showLoginGate` 执行的 `requestAnimationFrame` 聚焦。`pagehide` 同时调用 `clearPortalTimers()`；这样重复进入或返回时不会由过期 callback 把当前页面改回 `locked`。

- [x] **Step 5: 限制狼头级反馈**

在认证回调中只把成功反馈交给 WebGL：

```js
onPulse(kind) {
  if (kind === 'success') wolfStage.pulse(kind);
  gate.dataset.pulse = kind;
  later(() => {
    if (gate.dataset.pulse === kind) delete gate.dataset.pulse;
  }, reduceMotion.matches ? 0 : 680);
},
```

删除 `handleGateFocus` 对 `wolfStage.pulse('focus')` 的调用；保留 `focusin` 时给 `gate.dataset.pulse = 'focus'` 的局部线条反馈，或将该监听完整移除。`pagehide` 继续调用 `wolfStage.destroy()` 和 `controller.destroy()`。

- [x] **Step 6: 运行聚焦检查**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-a/app.js
```

Expected: 两条命令退出码均为 0；源码 CTA、inert、焦点恢复、hash 和资源释放断言继续通过。

- [x] **Step 7: 提交连续镜头控制**

```bash
git add scripts/verify-login-prototypes.mjs prototypes/login-a/app.js
git commit -m "feat: bridge landing and login wolf scenes"
```

### Task 3: 用阻尼百叶和克制亮度替换突亮动画

**Files:**
- Create: `prototypes/login-a/louver-motion.js`
- Modify: `prototypes/login-a/app.js:1-410`
- Modify: `prototypes/login-a/styles.css:77-92,280-353,383-405,475-516,972-1189,1460-1490`
- Modify: `scripts/verify-login-prototypes.mjs:9-249`

**Interfaces:**
- Consumes: `gate` 的 `[data-pulse]` 与 `.blind-layer i`。
- Produces: `createLouverMotion(host, { reducedMotion })` 返回 `{ pulse(kind), destroy() }`；每个百叶片只通过内联 CSS 变量 `--louver-x` 输出位移。

- [x] **Step 1: 写入失败的视觉和百叶契约**

将 `loginALouver` 加入验证器 `files` 和 `Promise.all`，然后加入：

```js
assert.match(loginAJs, /createLouverMotion/, 'A 版没有建立独立百叶运动边界');
assert.match(loginALouver, /neighborForce/, 'A 版百叶没有邻片传播');
assert.match(loginALouver, /velocity[^;]*0\.65/, 'A 版百叶没有批准的阻尼关系');
assert.match(loginACss, /--portal-bridge-duration:\s*760ms/, 'A 版缺少桥接时长变量');
assert.match(loginACss, /--louver-x/, 'A 版百叶位移没有使用受控变量');
assert.match(loginACss, /blur\(2px\)/, 'A 版入场模糊没有降至 2px');
assert.doesNotMatch(loginACss, /blur\(9px\)/, 'A 版仍保留突兀的 9px 入场模糊');
assert.doesNotMatch(loginACss, /0 0 22px[^;]*72%/, 'A 版仍保留过强橙色轴线峰值');
```

- [x] **Step 2: 运行检查并确认失败**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，首个错误为缺少 `louver-motion.js` 或“没有建立独立百叶运动边界”。

- [x] **Step 3: 创建百叶阻尼控制器**

`prototypes/login-a/louver-motion.js` 使用完整实现：

```js
export function createLouverMotion(host, { reducedMotion = false } = {}) {
  const louvers = [...(host?.querySelectorAll('.blind-layer i') ?? [])];
  const states = louvers.map(() => ({ position: 0, velocity: 0 }));
  let frame = 0;
  let destroyed = false;

  function render() {
    frame = 0;
    if (destroyed || reducedMotion) return;
    let moving = false;
    states.forEach((state, index) => {
      const previous = states[index - 1]?.position ?? 0;
      const next = states[index + 1]?.position ?? 0;
      const neighborForce = ((previous + next) * 0.5 - state.position) * 0.22;
      state.velocity = (state.velocity + neighborForce - state.position * 0.12) * 0.65;
      state.position += state.velocity;
      if (Math.abs(state.position) > 0.02 || Math.abs(state.velocity) > 0.02) moving = true;
      louvers[index].style.setProperty('--louver-x', `${state.position.toFixed(3)}px`);
    });
    if (moving) frame = requestAnimationFrame(render);
  }

  function pulse(kind = 'mode') {
    if (destroyed || reducedMotion || !states.length) return;
    const direction = kind === 'error' ? -1 : 1;
    const strength = kind === 'success' ? 4.6 : 2.8;
    const center = (states.length - 1) / 2;
    states.forEach((state, index) => {
      const falloff = 1 - Math.abs(index - center) / Math.max(center + 1, 1);
      state.velocity += direction * strength * Math.max(0.35, falloff);
    });
    if (!frame) frame = requestAnimationFrame(render);
  }

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(frame);
    frame = 0;
    louvers.forEach((louver) => louver.style.removeProperty('--louver-x'));
  }

  return { pulse, destroy };
}
```

- [x] **Step 4: 接入百叶控制器并清理资源**

在 `app.js` 导入并创建：

```js
import { createLouverMotion } from './louver-motion.js';

const louverMotion = createLouverMotion(gate, {
  reducedMotion: reduceMotion.matches || staticMode,
});
```

`onPulse(kind)` 调用 `louverMotion.pulse(kind)`；`pagehide` 调用 `louverMotion.destroy()`。不要让百叶控制器接管表单、hash、焦点或 WebGL 生命周期。

- [x] **Step 5: 替换阶段和亮度 CSS**

在根变量中加入：

```css
--portal-bridge-duration: 760ms;
--portal-content-delay: 760ms;
--portal-lock-duration: 1100ms;
```

桥接期由落地页托底，登录门和中央舞台分层建立：

```css
.access-gate[data-phase="bridge"] {
  background: transparent;
}

.access-gate[data-phase="bridge"] .wolf-stage {
  opacity: 0;
}

.access-gate[data-phase="content"] .wolf-stage,
.access-gate[data-phase="locked"] .wolf-stage {
  opacity: 1;
  transition: opacity 600ms cubic-bezier(0.22, 1, 0.36, 1);
}

.blind-layer i {
  transform: translate3d(var(--louver-x, 0), 0, 0);
  transition: none;
  animation: none;
}
```

将 `wolf-assemble` 改成只有小幅材质接管：

```css
@keyframes wolf-assemble {
  from {
    opacity: 1;
    filter: saturate(0.72) contrast(1.04) blur(2px);
    transform: scale(1.015);
  }
  to {
    opacity: 1;
    filter: saturate(0.76) contrast(1.05) blur(0);
    transform: scale(1);
  }
}
```

取消进入阶段对狼头的 1400ms 整体组装，只允许在 `data-phase="content"` 时执行不超过 600ms 的上述接管。`axis-pulse` 峰值替换为：

```css
44% {
  opacity: 0.82;
  transform: scaleX(1.06);
  box-shadow: 0 0 12px rgb(217 84 43 / 35%);
}
```

`eye-signal` 稳定峰值不超过 `opacity: 0.72`、`scale(1.12)`，只在 `locked` 后运行；静态、移动和 reduced-motion 下将 wolf、百叶、碎片、眼信号动画全部设为 `none`。

- [x] **Step 6: 运行自动回归**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node --check prototypes/login-a/louver-motion.js
node --check prototypes/login-a/app.js
node --check prototypes/login-b/wolf-stage.js
```

Expected: 全部退出码为 0；验证器输出原始哈希、A/B 结构、低动效和认证边界通过。

- [x] **Step 7: 提交视觉与百叶实现**

```bash
git add prototypes/login-a/louver-motion.js prototypes/login-a/app.js prototypes/login-a/styles.css scripts/verify-login-prototypes.mjs
git commit -m "fix: smooth wolf portal transition"
```

### Task 4: 真实浏览器验收、独立复核与状态同步

**Files:**
- Modify: `docs/qa/2026-07-30-login-prototypes-acceptance.md:3-95`
- Modify: `PROJECT_STATUS.md:3-43`
- Create locally, do not commit: `artifacts/screenshots/login-a-landing-last-frame.png`
- Create locally, do not commit: `artifacts/screenshots/login-a-bridge-first-frame.png`
- Create locally, do not commit: `artifacts/screenshots/login-a-seamless-wolf-transition.png`
- Create locally, do not commit: `artifacts/screenshots/login-a-seamless-wolf-locked.png`
- Create locally, do not commit: `artifacts/screenshots/login-a-seamless-wolf-reduced.png`

**Interfaces:**
- Consumes: DOM 状态 `body[data-portal-phase]`、`gate[data-phase]`、狼头 `data-renderer`，以及现有认证和 hash 状态。
- Produces: 可重复的 Chromium 验收记录、视觉证据、准确的项目当前状态。

- [x] **Step 1: 启动本地静态服务并完成桌面桥接验收**

Run: `python -m http.server 8770 --bind 127.0.0.1`

在 Chromium 1440×1000 打开 `http://127.0.0.1:8770/prototypes/login-a/`：

1. 等待落地页加载完成并确认 `WILD FORCE`。
2. 在狼头左右和上下移动指针，确认方向、回正和呼吸稳定。
3. 点击 `OPEN THE TRAIL`，在 `bridge`、`content`、`locked` 三阶段截图或录制。
4. 确认全程无黑帧、白闪、暗狼后突亮、双狼重影或第二次材质跳变。
5. 确认 `locked` 后显示 `DEPTH ACTIVE`，原 iframe 为 inert 且不可点击，表单获得焦点。

Expected: 阶段依次为 `bridge → content → locked`；过渡约 1.1s；控制台无致命错误。

- [x] **Step 2: 验证亮度和渲染生命周期**

对恒亮揭幕中间态与稳定态的同一可见登录狼区域做截图像素平均值比较；目标差异不超过约 8%。原落地页中央为持续运动的碎片场，两个随机时刻的整块画布均值不作为狼头材质指标。切换浏览器后台再返回，确认没有补播入场动画；返回落地页后确认登录 WebGL 循环暂停，再次进入可恢复。

在 1440×1000 截图上使用揭幕中间态仍完整可见的中央狼头区域 `(520, 120, 860, 900)`，本机已确认 Pillow 12.2.0 可用。运行：

```bash
python -c "from PIL import Image,ImageStat; import sys; values=[ImageStat.Stat(Image.open(p).convert('L').crop((520,120,860,900))).mean[0]/255 for p in sys.argv[1:]]; print({'transition':round(values[0],4),'locked':round(values[1],4),'delta_percent':round(abs(values[1]-values[0])*100,2)})" artifacts/screenshots/login-a-seamless-wolf-transition.png artifacts/screenshots/login-a-seamless-wolf-locked.png
```

Observed: `transition=0.3902`、`locked=0.3902`、`delta_percent=0.0`。该数值只验证登录狼材质在揭幕期间保持恒定，双狼重影、姿态连续性和闪烁仍由逐帧录制与截图人工复核。

Expected: 无明显亮度台阶；后台和重复进入状态稳定；不存在重复动画循环。

- [x] **Step 3: 验证认证反馈未回归**

依次执行：空提交、非白名单注册、`demo@wildforce.local + 246810`、游客体验、联系管理员 Escape、返回落地页、再次进入。观察输入聚焦和模式切换只影响字段/轴线，成功反馈可以影响狼头但不过曝。

Expected: 原文案、hash、焦点、inert 和成功/失败语义与既有 QA 记录一致。

- [x] **Step 4: 验证降级路径**

分别检查：

- 390×844 移动视口；
- 导航前启用 `media light reduced-motion`；
- `?static=1#login`；
- 临时无效纹理地址的 WebGL 失败探针。

Expected: 使用稳定静态狼头，无复杂位移、模糊、RGB 色差、眼信号或百叶回弹；表单仍可完成模拟认证。

- [x] **Step 5: 运行完整自动回归**

Run:

```bash
node scripts/verify-login-prototypes.mjs
node scripts/verify-chat-prototype.mjs
node --check prototypes/shared/auth-demo.js
node --check prototypes/login-a/app.js
node --check prototypes/login-a/louver-motion.js
node --check prototypes/login-b/app.js
node --check prototypes/login-b/wolf-stage.js
```

Expected: 全部退出码为 0；登录优化未破坏聊天原型和 B 版。

- [x] **Step 6: 请求独立代码审查并处理阻断问题**

使用 `requesting-code-review` 检查：过期 timer、重复 rAF、WebGL 释放、reduced-motion、焦点/inert、B 版默认运动配置、原始哈希和未授权素材边界。只修复与本次验收直接相关的问题，修复后重跑 Step 5。

- [x] **Step 7: 更新 QA 和项目状态**

在 QA 文档追加“狼头连续镜头优化”表格，记录实际环境、阶段时序、亮度比较、桌面/移动/低动效/失败降级和截图路径；不得把结构验证描述为真实浏览器结果。

更新 `PROJECT_STATUS.md`：聊天静态原型已实现但 QA 尚需按实际状态记录；A 版连续镜头只有在 Step 1–6 全部通过后才能标为“真实浏览器验收完成”。

- [x] **Step 8: 提交验收记录**

```bash
git add docs/qa/2026-07-30-login-prototypes-acceptance.md PROJECT_STATUS.md
git commit -m "docs: record seamless wolf portal acceptance"
```

## Final Go / No-Go Gate

- Go：四个任务的聚焦检查和完整回归均通过；真实 Chromium 观察到连续镜头、无突亮；所有降级、认证、焦点、hash、清理和原始哈希条件通过；QA 与项目状态已经同步。
- No-Go：出现黑帧、双狼重影、明显亮度台阶、重复动画循环、B 版回归、低动效仍移动、认证/焦点/hash 回归，或 `original.html` 哈希变化。不得以“已优化”或“验收完成”交付。
