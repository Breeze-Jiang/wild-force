# Wild Force Portal Performance Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 A 版从源码落地页进入登录门时只运行一个重型场景，并在用户点击前完成登录狼头布局与纹理预热，从而消除可观察卡顿。

**Architecture:** 新建一个只负责同源 iframe 页面生命周期的控制器，通过可逆的 `document.hidden / visibilityState` 实例 getter 和 `visibilitychange` 暂停、恢复原场景；`app.js` 继续负责编排入口、焦点、认证和登录 WebGL。登录门在脚本启动时进入不可见但有布局的 closed 状态，使 WebGL backing store 在点击前就绪；任何控制器失败都进入单场景快速降级。

**Tech Stack:** 原生 ES modules、HTML、CSS、WebGL、Node.js 结构验证、真实 Chromium DevTools trace。

## Global Constraints

- 不修改 `prototypes/login-a/original.html`；SHA-256 必须保持 `48b7508615bd272db534cc06dd65428d1991b9d3c2b5e0a2c4426e0800714175`。
- 保持 `bridge → content → locked`、恒亮几何揭幕、模拟认证、URL hash、焦点与 `inert` 语义。
- 不新增依赖、网络请求、持久化或生产认证能力。
- 运行时控制失败时不得继续双 WebGL 过渡，认证功能必须可用。
- 性能完成状态必须由真实 Chromium trace 证明，结构断言不能代替性能证据。

---

### Task 1: Reference runtime lifecycle controller

**Files:**
- Create: `prototypes/login-a/reference-runtime.js`
- Modify: `prototypes/login-a/app.js`
- Modify: `scripts/verify-login-prototypes.mjs`

**Interfaces:**
- Consumes: 同源 `HTMLIFrameElement` 与其 `contentDocument`。
- Produces: `createReferenceRuntimeController(iframe) -> { install(): boolean, suspend(): boolean, resume(): boolean, destroy(): void, get state(): 'idle'|'active'|'suspended'|'unavailable'|'destroyed' }`。

- [x] **Step 1: 写入失败结构断言**

在验证脚本中加入 `referenceRuntime` 文件读取，并断言导出工厂、五个公开成员、原生 getter 保存、实例 getter、`visibilitychange`、可观察 dataset、iframe load 重装、失败降级与 pagehide destroy。

- [x] **Step 2: 运行断言并确认失败**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，首先报告缺少 `prototypes/login-a/reference-runtime.js` 或生命周期契约。

- [x] **Step 3: 实现最小控制器**

实现单一文档安装、幂等 suspend/resume、真实后台状态合并、reload 重装与 destroy 恢复。属性覆写或同源访问异常必须捕获并返回 `false`，不得抛出到入口流程。

- [x] **Step 4: 接入入口编排**

`app.js` 导入并创建控制器；iframe load 时 `install()`；`showLoginGate()` 先 `suspend()`，只有成功时允许 bridge；`showReference()` 调用 `resume()`；失败时立即隐藏参考层走 locked；pagehide 调用 `destroy()`。

- [x] **Step 5: 运行结构验证**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: PASS，并继续打印原始源码哈希未改变。

### Task 2: Pre-warm the login scene before the CTA

**Files:**
- Modify: `prototypes/login-a/app.js`
- Modify: `prototypes/login-a/styles.css`
- Modify: `scripts/verify-login-prototypes.mjs`

**Interfaces:**
- Consumes: HTML 初始 `hidden` 安全状态与 `data-state="closed"`。
- Produces: 脚本启动后 `hidden === false`、仍 `inert/aria-hidden` 的可布局关闭态，以及点击前大于 `1×1` 的 wolf canvas backing store。

- [x] **Step 1: 添加关闭态与预热失败断言**

验证脚本断言 CSS 中存在 `.access-gate[data-state="closed"]` 的 `visibility: hidden`、`opacity: 0`、`pointer-events: none`，并断言 `app.js` 在 `createWolfStage()` 前移除 `gate.hidden`，返回落地页不再设置 `gate.hidden = true`。

- [x] **Step 2: 运行断言并确认失败**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，报告登录门仍在点击前 `display:none` 或缺少 closed 样式。

- [x] **Step 3: 实现不可见布局预热**

在创建 wolf stage 前设置 `gate.hidden = false`；closed 状态用 CSS 隐藏并禁止事件；保留 `startPaused: true`。`showReference()` 只恢复 closed/inert/aria-hidden，确保返回后仍不销毁预热布局。

- [x] **Step 4: 运行结构验证**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: PASS。

- [x] **Step 5: 浏览器断言预热结果**

在 1440×1000 首屏等待 `gate.dataset.wolfReady` 后检查：gate 有非零 bounding box、`hidden === false`、`inert === true`、`aria-hidden === 'true'`、canvas `clientWidth/clientHeight > 1` 且 `width/height > 1`；同时入口页仍可见可操作。

### Task 3: Prove performance and synchronize delivery state

**Files:**
- Modify: `docs/qa/2026-07-30-login-prototypes-acceptance.md`
- Modify: `docs/superpowers/specs/2026-07-30-wild-strength-login-prototypes-design.md`
- Modify: `docs/superpowers/plans/2026-07-31-wild-force-portal-performance-handoff.md`
- Modify: `PROJECT_STATUS.md`

**Interfaces:**
- Consumes: 控制器 dataset、portal phase、真实 Chromium trace 与现有认证演示。
- Produces: 可复核的性能数据、行为验收记录和准确项目状态。

- [x] **Step 1: 真实浏览器验证生命周期与恢复**

在 1440×1000 点击源码 CTA，观察 reference lifecycle 在揭幕开始前为 suspended，portal 依次为 bridge/content/locked；返回后 lifecycle 为 active，并用页面变化或动画帧证明原场景恢复。重复两次，确认事件没有倍增。

- [x] **Step 2: 采集同条件 Chromium trace**

记录 CTA 前约 500ms 至 locked 后约 500ms；按 frame 归属统计参考 iframe `FireAnimationFrame` 总时长与 GPU task 数量。验收阈值：参考 iframe RAF 相对 `1801ms` 下降至少 85%，GPU task 目标不高于 1000。

- [x] **Step 3: 回归视口与降级路径**

验证 390×844、动态 `prefers-reduced-motion`、`?static=1`、入口/返回、键盘焦点、游客进入、错误登录和白名单失败；控制台无致命错误，运行时失败降级不出现双重重场景。

- [x] **Step 4: 运行完整自动回归**

Run: `node scripts/verify-login-prototypes.mjs && node scripts/verify-chat-prototype.mjs`

Expected: 两个验证脚本均 PASS。

- [x] **Step 5: 独立代码审查**

按生命周期状态、真实后台合并、getter 恢复、iframe reload、失败降级、预热功耗、重复进入与清理逐项审查。Critical/Important 问题全部修复并复验。

- [x] **Step 6: 同步文档并完成计划**

把实际 trace 数值、浏览器结果和残余风险写入 QA；只在全部关键门通过后把计划复选框更新为完成，并在 `PROJECT_STATUS.md` 中记录入口性能优化已验收，同时保留项目更高层的“桌面聊天原型验收准备”阶段。

## Observed Result

- 2026-07-31 最终 trace：参考 iframe RAF `15.499ms`，相对 `1801ms` 基线下降 `99.14%`；GPU task `445` 次，总计 `170.348ms`，两项均通过门槛。
- 点击前 gate 1440×1000、canvas 690×908；CTA 后 suspended，返回后 active；`#login` 直达保持 WebGL，390×844、reduced-motion 与 `?static=1` 使用静态狼头且认证可操作。
- 自动回归、Node 语法检查与三轮独立审查通过；审查发现的 WebGL 初始化失败边界、`#login` 永久静态和 iframe 重载恢复问题均已修复。
