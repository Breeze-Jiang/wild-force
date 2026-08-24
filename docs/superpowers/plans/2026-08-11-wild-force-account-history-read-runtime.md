# Wild Force 账号历史只读运行时 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在不启用云数据库或生产 Cookie 的前提下，把配置门控的 Better Auth Cookie Session 与现有 PostgreSQL 历史仓储串成同源 `GET /api/history` 只读垂直切片。

**Architecture:** `auth-runtime.ts` 继续独占数据库与 Better Auth 生命周期，并在 ready 状态额外暴露窄 `sessionReader` 与 `historyService`。`account-history-runtime.ts` 只负责 Cookie Session → account actor → `historyService.list` → 严格 JSON 响应；实际 Route 只缓存本地配置门控 runtime 并转发。无 Cookie 返回 401；配置、认证解析或历史存储失败统一安全返回 503。

**Tech Stack:** Next.js 16.2.12 Route Handler、TypeScript 6.0.3、Better Auth 1.6.25、PostgreSQL adapter、Zod、Vitest。

## Global Constraints

- URL `identity`、请求体账号 ID 和客户端自报状态不得参与授权。
- 只接受 Better Auth 服务端 Cookie Session；缺失 Session 不回退为账号演示。
- 默认无配置时不得打开数据库连接，返回非缓存 `503 HISTORY_UNAVAILABLE`。
- 本切片只读，不新增创建、重命名、追加、删除或导出写接口。
- 不自动迁移、不写凭证、不连接云数据库、不启用生产 Cookie、不改变当前聊天页面演示历史。
- 响应不得包含 Cookie、Session Token、数据库连接串、SQL 或内部路径。

---

### Task 1: 严格历史列表 HTTP 合同

**Files:**
- Modify: `packages/contracts/src/history.ts`
- Modify: `packages/contracts/src/history.test.ts`

**Interfaces:**
- Produces: `historyListResponseSchema` / `HistoryListResponse`
- Produces: `historyApiErrorSchema` / `HistoryApiError`

- [x] **Step 1: Write the failing contract tests**

验证列表只接受 `{ conversations: ConversationRecord[] }`，错误只接受 `{ error: 'AUTH_REQUIRED' | 'HISTORY_UNAVAILABLE', message: string }`，未知字段和非法记录必须拒绝。

- [x] **Step 2: Run the focused contract test**

Run: `corepack pnpm exec vitest run packages/contracts/src/history.test.ts`

Expected: FAIL because the HTTP schemas are not exported.

- [x] **Step 3: Implement the strict schemas**

```ts
export const historyListResponseSchema = z.object({
  conversations: z.array(conversationRecordSchema).max(100),
}).strict();

export const historyApiErrorSchema = z.object({
  error: z.enum(['AUTH_REQUIRED', 'HISTORY_UNAVAILABLE']),
  message: z.string().trim().min(1).max(200),
}).strict();
```

- [x] **Step 4: Run the focused contract test**

Run: `corepack pnpm exec vitest run packages/contracts/src/history.test.ts`

Expected: PASS.

### Task 2: Auth runtime 暴露窄历史依赖

**Files:**
- Modify: `apps/web/src/lib/auth-runtime.ts`
- Modify: `apps/web/src/lib/auth-runtime.test.ts`

**Interfaces:**
- Consumes: `createPostgresHistoryRepositories(databaseRuntime)` and `createHistoryService(...)`
- Produces on ready runtime: `sessionReader: BetterAuthSessionReader`
- Produces on ready runtime: `historyService: Pick<ReturnType<typeof createHistoryService>, 'list'>`

- [x] **Step 1: Extend the failing runtime assertion**

在不提供 Cookie 的本地 runtime 测试中断言 `sessionReader.api.getSession` 与 `historyService.list` 存在，同时仍未打开数据库连接。

- [x] **Step 2: Run the focused runtime test**

Run: `corepack pnpm exec vitest run apps/web/src/lib/auth-runtime.test.ts`

Expected: FAIL because ready runtime has no history/session-reader fields.

- [x] **Step 3: Wire the existing adapters through the same database runtime**

在 `createAuthRuntime` 内复用已经创建的 Better Auth 实例和 `databaseRuntime`；不新建第二个 Pool，不执行 migration。

- [x] **Step 4: Run the focused runtime test**

Run: `corepack pnpm exec vitest run apps/web/src/lib/auth-runtime.test.ts`

Expected: PASS.

### Task 3: Cookie Session → 历史列表 Handler

**Files:**
- Create: `apps/web/src/lib/account-history-runtime.ts`
- Create: `apps/web/src/lib/account-history-runtime.test.ts`

**Interfaces:**
- Produces: `handleAccountHistoryList(request: Request, runtime: AccountHistoryRuntime): Promise<Response>`
- Uses: `resolveBetterAuthContext`, `historyListResponseSchema`, `historyApiErrorSchema`

- [x] **Step 1: Write failing handler tests**

覆盖：disabled runtime 503；无 Cookie 401 且不调用 history；有效 Session 只用服务端 account/session actor 调用 list 并返回 200；认证 reader 异常 503；history 异常 503；所有响应 `Cache-Control: no-store` 且不泄露 provider 错误。

- [x] **Step 2: Run the focused handler test**

Run: `corepack pnpm exec vitest run apps/web/src/lib/account-history-runtime.test.ts`

Expected: FAIL because the handler does not exist.

- [x] **Step 3: Implement the narrow handler**

```ts
const context = await resolveBetterAuthContext(runtime.sessionReader, {
  headers: request.headers,
  guestBucketId: 'history:unauthenticated',
  now: new Date().toISOString(),
});
if (context.kind !== 'account') return authRequiredResponse();
const conversations = await runtime.historyService.list({
  kind: 'account', accountId: context.accountId, sessionId: context.sessionId,
});
return Response.json(historyListResponseSchema.parse({ conversations }), noStore(200));
```

- [x] **Step 4: Run focused handler and runtime tests**

Run: `corepack pnpm exec vitest run apps/web/src/lib/account-history-runtime.test.ts apps/web/src/lib/auth-runtime.test.ts`

Expected: PASS.

### Task 4: Same-origin Route、文档与质量门

**Files:**
- Create: `apps/web/src/app/api/history/route.ts`
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: this plan

**Interfaces:**
- Produces: dynamic Node.js `GET /api/history`
- Default behavior without configuration: `503 HISTORY_UNAVAILABLE`

- [x] **Step 1: Add the Route with a module-scoped configuration-gated runtime**

Route 只调用 `createAuthRuntime(process.env)` 与 `handleAccountHistoryList`，初始化或请求异常统一映射为安全 503；不接受 body、URL identity 或账号参数。

- [x] **Step 2: Add structural guards and source-of-truth updates**

记录该 Route 为本地配置门控只读能力；明确聊天 UI 尚未切换、写操作/跨设备历史/生产 Cookie/云数据库仍为 No-Go。

- [x] **Step 3: Run proportional gates**

Run:

```text
corepack pnpm exec vitest run packages/contracts/src/history.test.ts apps/web/src/lib/auth-runtime.test.ts apps/web/src/lib/account-history-runtime.test.ts
corepack pnpm typecheck
corepack pnpm build
node scripts/verify-project-contracts.mjs
git diff --check
```

Expected: all commands exit 0; build lists `/api/history` as dynamic; production access remains No-Go.

## Observed evidence

- Contract/runtime/handler focused tests: 15/15 passed.
- `corepack pnpm typecheck`: all 9 executable workspace packages passed.
- `corepack pnpm build`: passed and listed `ƒ /api/history`.
- A real local production-server request to `/api/history?identity=account` with a forged account header returned non-cacheable `503 HISTORY_UNAVAILABLE` while configuration was disabled; no client identity was accepted.
- `node scripts/verify-project-contracts.mjs`: 13 contract groups passed.
- `WILD_FORCE_DATABASE_INTEGRATION_URL=<dedicated localhost test database> corepack pnpm test:database:integration`: 2 files and 11/11 tests passed. The new composed case registered an allowlisted account, obtained a Better Auth Cookie Session, created account-scoped PostgreSQL history through the same ready runtime, returned that history through `handleAccountHistoryList`, ignored forged URL/header identity, and returned `401 AUTH_REQUIRED` without a Cookie.
- The disposable container `wild-force-pg-history-read-20260811` and the `pgvector/pgvector:pg16` image downloaded for this run were deleted after the test; no volume or cloud resource was created.

## Self-review

- Scope covers one read-only vertical slice; write operations and UI switching remain separate reviewable tasks.
- No placeholder, credential, production resource, migration or external provider step is included.
- Handler dependency names match the ready `AuthRuntime` fields defined in Task 2.
