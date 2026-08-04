# 野性力量统一原型流程 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 将现有 A 版落地/登录原型与聊天原型串成一条可从统一入口完整体验并通过真实 Chromium 验收的本地展示流程。

**Architecture:** 保留 `login-a` 与 `chat-a` 的独立文档和运行时边界，通过浏览器原生导航传递 `guest | account` 演示身份。登录页只负责产生目标 URL；聊天页在启动边界解析并收窄身份值，非法或缺失值安全降级为游客，已有 hash 状态继续独立恢复。

**Tech Stack:** 原生 HTML/CSS/ES modules、Node.js 内置断言与 HTTP 服务器、现有 `agent-browser` Chromium 验收工具。

## Global Constraints

- 统一入口固定为 `/prototypes/login-a/`，不新增第二个入口壳。
- 游客目标固定为 `/prototypes/chat-a/?identity=guest#welcome`。
- 登录演示目标固定为 `/prototypes/chat-a/?identity=account#welcome`。
- 跨页身份只接受 `guest | account`；缺失或非法值必须按 `guest` 处理。
- 不使用 `localStorage`、`sessionStorage`、cookie、IndexedDB 或网络请求保存演示身份。
- 不修改 B 版登录原型，不重构狼头运行时，不把两个页面合并进同一个 DOM。
- 聊天页品牌入口只回当前身份下的 `#welcome`；游客选择登录或登录用户退出时回 `/prototypes/login-a/#login`。
- 所有页面继续明确标注本地演示，不宣称真实认证、云端历史、知识库或大模型已经接入。
- 工作树已有大量未提交且与目标文件重叠的改动；执行时不得暂存或提交现有修改，除非先获得用户明确授权并能证明暂存范围只包含本切片。
- 依据仓库 `AGENTS.md`，子代理只用于只读探索和独立核验；代码修改、方案取舍和最终验证由主代理完成。

---

### Task 1: A 版登录门导航到聊天页

**Files:**
- Modify: `scripts/verify-login-prototypes.mjs:312-315`
- Modify: `prototypes/login-a/app.js:106-110, 469-478`

**Interfaces:**
- Consumes: `createAuthDemo(...).onEnter(payload)`，其中 `payload.mode` 为 `guest | account`。
- Produces: `navigateToChat(mode: string): void`，导航到带有规范化 `identity` 和 `#welcome` 的聊天 URL。

- [x] **Step 1: 写入会失败的静态导航契约**

在 `scripts/verify-login-prototypes.mjs` 的 A 版主按钮断言之后加入：

```js
for (const [pattern, message] of [
  [/function navigateToChat\(mode\)/, 'A 版缺少统一聊天导航函数'],
  [/url\.searchParams\.set\('identity', normalizedMode\)/, 'A 版没有显式传递演示身份'],
  [/url\.hash = 'welcome'/, 'A 版没有固定进入聊天欢迎状态'],
  [/window\.location\.assign\(url\)/, 'A 版没有通过原生导航进入聊天页'],
  [/navigateToChat\(payload\.mode\)/, 'A 版认证完成后仍未进入统一聊天流程'],
]) {
  assert.match(loginAJs, pattern, message);
}
```

- [x] **Step 2: 运行静态门槛并确认失败原因正确**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: FAIL，首个错误为 `A 版缺少统一聊天导航函数`。

- [x] **Step 3: 实现最小导航函数**

在 `prototypes/login-a/app.js` 的 `setLoginHash` 后加入：

```js
function navigateToChat(mode) {
  const normalizedMode = mode === 'account' ? 'account' : 'guest';
  const url = new URL('../chat-a/', window.location.href);
  url.searchParams.set('identity', normalizedMode);
  url.hash = 'welcome';
  window.location.assign(url);
}
```

把 `onEnter(payload)` 的延时回调替换为：

```js
  onEnter(payload) {
    authCompleted = true;
    gate.dataset.entryMode = payload.mode;
    gate.dataset.state = 'leaving';
    const delay = reduceMotion.matches ? 0 : 1180;
    later(() => {
      navigateToChat(payload.mode);
    }, delay);
  },
```

不要改变提交前的验证、成功脉冲或 `pagehide` 资源释放。

- [x] **Step 4: 验证登录静态契约与语法**

Run: `node --check prototypes/login-a/app.js`

Expected: PASS，无输出。

Run: `node scripts/verify-login-prototypes.mjs`

Expected: PASS，末尾包含 `✓ 模拟认证不发送请求、不持久化凭证，隐藏状态不进入键盘顺序`。

- [x] **Step 5: 检查本任务差异，不暂存重叠文件**

Run: `git diff --check -- prototypes/login-a/app.js scripts/verify-login-prototypes.mjs`

Expected: PASS；不运行 `git add`，因为两个文件在任务开始前已有未提交修改。

### Task 2: 聊天页建立身份解析和返回登录边界

**Files:**
- Modify: `scripts/verify-chat-prototype.mjs:89-90`
- Modify: `prototypes/chat-a/app.js:61-64, 233-244, 284-291, 490-493`

**Interfaces:**
- Consumes: URL 查询参数 `identity`。
- Produces: `readIdentityMode(search?: string): 'guest' | 'account'` 和 `navigateToLoginGate(): void`。

- [x] **Step 1: 写入会失败的聊天身份契约**

在 `scripts/verify-chat-prototype.mjs` 的 `updateIdentityMode` 断言之后加入：

```js
for (const [pattern, message] of [
  [/function readIdentityMode\(search = location\.search\)/, '聊天页缺少跨页身份解析边界'],
  [/new URLSearchParams\(search\)\.get\('identity'\)/, '聊天页没有读取显式 identity 参数'],
  [/return mode === 'account' \? 'account' : 'guest'/, '非法身份没有安全降级为游客'],
  [/function navigateToLoginGate\(\)/, '聊天页缺少返回登录门的导航函数'],
  [/url\.hash = 'login'/, '返回登录页时没有定位登录门'],
  [/updateIdentityMode\(readIdentityMode\(\)\)/, '聊天页启动时没有应用 URL 身份'],
]) {
  assert.match(js, pattern, message);
}
```

- [x] **Step 2: 运行聊天静态门槛并确认失败原因正确**

Run: `node scripts/verify-chat-prototype.mjs`

Expected: FAIL，首个错误为 `聊天页缺少跨页身份解析边界`。

- [x] **Step 3: 实现身份解析和登录门导航**

在 `normalizeState` 后加入：

```js
function readIdentityMode(search = location.search) {
  const mode = new URLSearchParams(search).get('identity');
  return mode === 'account' ? 'account' : 'guest';
}

function navigateToLoginGate() {
  const url = new URL('../login-a/', location.href);
  url.hash = 'login';
  window.location.assign(url);
}
```

把账户身份按钮绑定替换为：

```js
for (const control of identityModeControls) {
  control.addEventListener('click', () => {
    const mode = control.dataset.identityMode;
    if (mode === 'account' && shell.dataset.identityMode === 'guest') {
      navigateToLoginGate();
      return;
    }
    updateIdentityMode(mode);
  });
}
```

把退出演示绑定替换为：

```js
logoutDemo?.addEventListener('click', () => {
  setView('welcome');
  updateIdentityMode('guest');
  navigateToLoginGate();
});
```

在页面初始化的 `updateMobileSidebar(...)` 之前加入：

```js
updateIdentityMode(readIdentityMode());
```

- [x] **Step 4: 验证聊天静态契约与语法**

Run: `node --check prototypes/chat-a/app.js`

Expected: PASS，无输出。

Run: `node scripts/verify-chat-prototype.mjs`

Expected: PASS，末尾包含 `✓ 聊天原型路由、键盘、侧边栏、来源和本地反馈契约齐全`。

- [x] **Step 5: 检查本任务差异，不暂存重叠文件**

Run: `git diff --check -- prototypes/chat-a/app.js scripts/verify-chat-prototype.mjs`

Expected: PASS；不运行 `git add`，因为两个文件在任务开始前已有未提交修改。

### Task 3: 增加统一流程的真实 Chromium 验收

**Files:**
- Modify: `scripts/verify-chat-browser.mjs:90-100, 102-245`

**Interfaces:**
- Consumes: Task 1 的 `navigateToChat` 行为和 Task 2 的 URL 身份边界。
- Produces: `openLoginFromLanding(baseUrl, width, height)`、`runUnifiedFlow(baseUrl, mode, width, height)` 以及完整跨页断言。

- [x] **Step 1: 先让既有聊天状态显式使用登录演示身份**

将 `openState` 中的打开地址改为：

```js
await browser('open', `${baseUrl}/prototypes/chat-a/?identity=account#${state}`);
```

将低动效检查中的聊天地址改为：

```js
await browser('open', `${baseUrl}/prototypes/chat-a/?identity=account#generating`);
```

这样既有历史、会话删除等断言不依赖缺失身份的旧默认值。

- [x] **Step 2: 加入统一入口和身份断言辅助函数**

在 `openState` 后加入：

```js
async function openLoginFromLanding(baseUrl, width, height) {
  await browser('open', `${baseUrl}/prototypes/login-a/?static=1`);
  await browser('set', 'viewport', String(width), String(height));
  await browser('reload');
  await browser(
    'eval',
    `(async () => {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const frame = document.querySelector('#reference-stage');
        const entry = frame?.contentDocument?.querySelector('#header-talk');
        if (entry) {
          entry.click();
          return true;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error('统一入口在 5 秒内没有出现 OPEN');
    })()`,
  );
  await browserAssert("location.pathname.endsWith('/prototypes/login-a/')", 'OPEN 离开了 A 版入口');
  await browserAssert("location.hash === '#login'", 'OPEN 没有进入登录门');
  await browserAssert("document.body.dataset.view === 'login'", '登录门没有成为当前视图');
}

async function assertChatIdentity(mode) {
  const guest = mode === 'guest';
  await browserAssert("location.pathname.endsWith('/prototypes/chat-a/')", `${mode} 没有进入聊天页`);
  await browserAssert(
    `new URLSearchParams(location.search).get('identity') === ${JSON.stringify(mode)}`,
    `${mode} 身份参数错误`,
  );
  await browserAssert("location.hash === '#welcome'", `${mode} 没有进入欢迎状态`);
  await browserAssert(
    `document.querySelector('[data-chat-shell]').dataset.identityMode === ${JSON.stringify(mode)}`,
    `${mode} 页面身份未同步`,
  );
  await browserAssert(
    `document.querySelector('[data-history]').hidden === ${guest}`,
    `${mode} 历史可见性错误`,
  );
  await browserAssert('document.body.scrollWidth === innerWidth', `${mode} 出现页面级横向溢出`);
}

async function runUnifiedFlow(baseUrl, mode, width, height) {
  await openLoginFromLanding(baseUrl, width, height);
  if (mode === 'account') {
    await browser('fill', '[data-role=identity]', 'demo@wildforce.local');
    await browser('fill', '[data-role=secret]', '246810');
    await browser('click', '[data-role=submit]');
    await browser('wait', '2600');
  } else {
    await browser('click', '[data-action=skip]');
    await browser('wait', '1900');
  }

  await assertChatIdentity(mode);
  await browser('reload');
  await assertChatIdentity(mode);

  await browser('click', '[data-account-toggle]');
  await browser('click', mode === 'account' ? '[data-logout-demo]' : '[data-identity-mode=account]');
  await browser('wait', '100');
  await browserAssert("location.pathname.endsWith('/prototypes/login-a/')", `${mode} 没有返回登录页`);
  await browserAssert("location.hash === '#login'", `${mode} 返回后没有定位登录门`);
}
```

- [x] **Step 3: 在 `run()` 中先执行跨页成功与降级路径**

在现有七状态循环之前加入：

```js
console.log('• 验证统一落地、登录和聊天流程…');
for (const [width, height] of [
  [1440, 1000],
  [390, 844],
]) {
  await runUnifiedFlow(baseUrl, 'account', width, height);
  await runUnifiedFlow(baseUrl, 'guest', width, height);
}

await browser('open', `${baseUrl}/prototypes/chat-a/?identity=unexpected#welcome`);
await browserAssert(
  "document.querySelector('[data-chat-shell]').dataset.identityMode === 'guest'",
  '非法身份没有降级为游客',
);
await browserAssert("document.querySelector('[data-history]').hidden", '非法身份降级后仍显示历史');
record('统一流程：桌面/移动登录、游客、刷新、退出和非法身份降级通过');
```

- [x] **Step 4: 运行语法检查和真实浏览器验收**

Run: `node --check scripts/verify-chat-browser.mjs`

Expected: PASS，无输出。

Run: `node scripts/verify-chat-browser.mjs`

Expected: PASS，包含 `✓ 统一流程：桌面/移动登录、游客、刷新、退出和非法身份降级通过`，最终输出 `✓ 完整聊天原型浏览器验收通过`。

- [x] **Step 5: 检查本任务差异，不暂存重叠文件**

Run: `git diff --check -- scripts/verify-chat-browser.mjs`

Expected: PASS；不运行 `git add`，因为该脚本在任务开始前已是未跟踪文件。

### Task 4: 同步设计、状态与验收记录并完成回归

**Files:**
- Modify: `DESIGN.md:219-237, 256-266`
- Modify: `PROJECT_STATUS.md:3-21, 44-61`
- Create: `docs/qa/2026-07-31-unified-prototype-flow-acceptance.md`

**Interfaces:**
- Consumes: Task 3 的真实浏览器观察结果。
- Produces: 后续 Agent 可直接读取的统一流程状态、实际命令结果和剩余人工验收边界。

- [x] **Step 1: 更新 `DESIGN.md` 的原型数据流**

把第 9 节流程更新为：

```text
打开 A 版统一入口 → WILD FORCE 落地页
点击 OPEN → #login 登录门
游客体验 → chat-a/?identity=guest#welcome
登录演示成功 → chat-a/?identity=account#welcome
聊天新建对话 → #welcome
第一条推荐问题或演示历史 → #answer
状态演示导航 → #conflict / #safety / #model / #failure
退出登录或游客选择登录 → login-a/#login
```

同时在验收标准中加入：统一入口的桌面/移动登录和游客路径、刷新恢复、非法身份降级与退出返回均通过真实 Chromium 验收。保留“本地演示、无网络请求、无持久化和无真实认证”边界。

- [x] **Step 2: 更新 `PROJECT_STATUS.md`**

在“已完成”中记录：A 版入口已连接游客/登录演示与聊天欢迎页，身份通过显式 URL 枚举传递，非法值降级游客，桌面与移动端跨页流程已验收。在“仍需人工确认”与“下一批准门槛”中继续保留视觉最终确认、真实触屏、原生 200% 缩放、素材授权和正式工程立项，不得把静态串联描述成真实认证或 Agent 已完成。

- [x] **Step 3: 创建真实 QA 记录**

创建 `docs/qa/2026-07-31-unified-prototype-flow-acceptance.md`，内容必须包含：

```markdown
# 野性力量统一原型流程验收记录

## 范围

- 统一入口：`/prototypes/login-a/`
- 登录演示：落地页 → 登录门 → `?identity=account#welcome`
- 游客演示：落地页 → 登录门 → `?identity=guest#welcome`
- 身份边界：刷新恢复、非法值降级游客、退出或登录入口返回 `login-a/#login`

## 自动验收

记录本次实际运行的命令、退出码和关键观察结果，不复制计划中的预期结果冒充实测。

## 人工边界

- 原生浏览器精确 200% 缩放仍需人工验证；
- 真实触屏手机、软键盘和安全区仍需人工验证；
- 参考源码和狼图的生产授权仍未确认；
- 当前身份、历史、来源和回答均为本地演示。
```

将“自动验收”替换为本次真实运行结果，不保留占位文案。

- [x] **Step 4: 运行完整回归门槛**

Run: `node scripts/verify-login-prototypes.mjs`

Expected: PASS。

Run: `node scripts/verify-chat-prototype.mjs`

Expected: PASS。

Run: `node --check prototypes/login-a/app.js`

Expected: PASS。

Run: `node --check prototypes/chat-a/app.js`

Expected: PASS。

Run: `node --check scripts/verify-chat-browser.mjs`

Expected: PASS。

Run: `node scripts/verify-chat-browser.mjs`

Expected: PASS，并实际观察统一流程与原有聊天状态全部通过。

Run: `git diff --check`

Expected: PASS。

- [x] **Step 5: 独立核验并报告交付状态**

按仓库规则派发一个只读默认子代理，核对最终差异是否覆盖设计文档的导航、身份、失败降级和验收契约；主代理沿子代理提供的 `file:line` 抽查关键结论并亲自重跑最终门槛。报告状态只能是“统一静态原型流程已实现且回归通过”，不能称为正式认证、真实 Agent、发布就绪或已部署。

Run: `git status --short`

Expected: 清楚列出本切片修改与原有未提交改动；未经用户另行授权，不执行暂存或提交。
