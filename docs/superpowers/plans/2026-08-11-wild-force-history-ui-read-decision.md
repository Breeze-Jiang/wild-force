# Wild Force 页面端账号历史读取决策 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让账号聊天页安全地区分真实 Cookie Session 历史、明确的本地演示回退、登录失效和不可回退的读取错误。

**Architecture:** 新增一个只负责同源 HTTP 与严格合同解析的浏览器客户端；`ChatWelcome` 编排身份、取消、回退和写能力；`ChatSidebar` 只呈现模式与被授权的操作。真实历史在本切片中只读，只有明确 `503 HISTORY_UNAVAILABLE` 能启动现有演示仓储。

**Tech Stack:** Next.js 16.2.12、React 19.2.8、TypeScript 6.0.3、Zod 共享合同、Vitest、Playwright。

## Global Constraints

- URL `identity=account` 只控制展示入口，不参与授权。
- 游客不得请求 `/api/history`。
- 只有 `503 + HISTORY_UNAVAILABLE` 可以回退本地演示。
- `401 + AUTH_REQUIRED` 清除受保护视图并回登录页。
- 真实只读模式不得调用本地创建、追加、重命名、删除、导出或演示反馈服务。
- 不新增写 API、依赖、浏览器持久化、云资源、生产 Cookie 或自动重试。
- 本切片只在结束时运行一次聚合 `verify`，中间使用聚焦测试。

---

### Task 1: 严格账号历史浏览器客户端

**Files:**
- Create: `apps/web/src/features/formal-shell/account-history-client.ts`
- Create: `apps/web/src/features/formal-shell/account-history-client.test.ts`

**Interfaces:**
- Consumes: `historyListResponseSchema`, `historyApiErrorSchema`
- Produces: `readAccountHistory(input?): Promise<AccountHistoryReadResult>`

- [x] **Step 1: Write the failing client tests**

覆盖严格 `200`、`503 HISTORY_UNAVAILABLE`、`401 AUTH_REQUIRED`、状态/错误码错配、非法 JSON、非法会话记录、网络错误和主动取消；同时断言请求固定为同源 Cookie、无缓存和 JSON Accept。

- [x] **Step 2: Run the focused test and observe failure**

Run: `corepack pnpm exec vitest run apps/web/src/features/formal-shell/account-history-client.test.ts`

Expected: FAIL because `account-history-client.ts` does not exist.

- [x] **Step 3: Implement the strict result union**

```ts
export type AccountHistoryReadResult =
  | { status: 'remote-readonly'; conversations: readonly ConversationRecord[] }
  | { status: 'demo-fallback' }
  | { status: 'auth-required' }
  | { status: 'aborted' }
  | { status: 'error'; message: string };
```

请求 `/api/history`；先读取 JSON，再按 HTTP 状态使用共享 schema 严格解析。任何未知组合返回统一安全错误，不透传响应文本；AbortSignal 已取消时返回 `aborted`。

- [x] **Step 4: Run the focused client test**

Run: `corepack pnpm exec vitest run apps/web/src/features/formal-shell/account-history-client.test.ts`

Expected: all client cases pass.

### Task 2: 页面状态编排与只读侧栏

**Files:**
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-sidebar.tsx`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: `readAccountHistory`, existing demo account functions
- Produces: `HistoryView = guest | loading | remote-readonly | demo | error`
- Produces: `ChatSidebar.historyMode`, `historyMessage`, `onRetryHistory`

- [x] **Step 1: Add failing browser cases for the four account outcomes**

在桌面 1440 项目中路由拦截 `/api/history`：

```ts
// 200: strict cloud record, read-only copy, no mutate/export controls
// 503 HISTORY_UNAVAILABLE: existing demo remains available
// 401 AUTH_REQUIRED: returns to /login
// 500 then 200: shows retry without demo, retry restores cloud history
```

另加游客请求计数断言为 `0`。现有演示历史测试显式 mock `503 HISTORY_UNAVAILABLE`，避免依赖服务器环境偶然状态。

- [x] **Step 2: Run only the new desktop cases and observe failure**

Run: `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 --grep "account history read decision"`

Expected: FAIL because the page still initializes demo history unconditionally.

- [x] **Step 3: Implement identity-safe orchestration**

在 effect 中为每轮读取创建 `AbortController`；游客只清理 demo；账号先进入 `loading`，再处理客户端结果。`auth-required` 清理 demo、重置回答并 `router.replace('/login')`；`error` 清空历史并保留手动重试；过期或取消结果不写状态。

仅当 `historyView.status === 'demo'` 时调用：

```ts
createDemoConversation
appendDemoConversationTurn
renameDemoConversation
removeDemoConversation
exportDemoAccountHistory
submitDemoFeedback
```

- [x] **Step 4: Render mode-specific sidebar behavior**

`remote-readonly` 使用“账号会话 / 云端历史 · 当前只读”，隐藏重命名、删除和导出；`demo` 保留现有文案和操作；`error` 显示安全信息与“重新读取”；`loading` 不渲染旧记录。

- [x] **Step 5: Run focused unit and desktop browser checks**

Run:

```text
corepack pnpm exec vitest run apps/web/src/features/formal-shell/account-history-client.test.ts apps/web/src/features/formal-shell/auth-client.test.ts
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 --grep "account history read decision|demonstration history|adds a completed account answer|renames and confirms deletion|downloads account history|keeps the account surface"
```

Expected: focused client and affected desktop cases pass.

### Task 3: 契约同步与一次聚合门

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: this plan

**Interfaces:**
- Records: observed page read/fallback behavior and remaining write No-Go

- [x] **Step 1: Update durable sources and structural guard**

记录页面已经消费只读 API、严格回退条件、只读操作限制、登录失效清理和错误重试；继续标注写 API、云数据库、生产 Cookie 与跨设备同步 No-Go。

- [x] **Step 2: Run the single final aggregate gate**

Run:

```text
corepack pnpm verify
git diff --check
```

Expected: all gates exit 0; observed counts are written to `PROJECT_STATUS.md` and this plan.

Observed:

- `node scripts/verify-project-contracts.mjs`：通过，账号历史严格读取、只读回退与代际保护守门生效。
- 聚焦全路由烟雾回归：4/4 视口通过；测试使用严格空 `200` 历史夹具，专门的 503/401/非回退错误用例保持独立。
- `corepack pnpm verify`：退出 0；单元测试 326/326、集成测试 144/144、E2E 99 通过且 57 条按视口条件跳过（共 156 项），格式、lint、类型、数据库结构、生产 No-Go、构建、结构、原型和项目合同守门均通过。
- 本切片未修改数据库、认证 Route 或持久化 schema，因此没有重复执行 Docker-backed `test:database:integration`；最近一次 11/11 证据继续保留在 `PROJECT_STATUS.md`。
