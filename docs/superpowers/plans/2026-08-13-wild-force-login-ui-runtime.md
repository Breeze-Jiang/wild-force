# Wild Force 登录 UI 认证运行时 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将现有登录演示渐进接到同源 Better Auth Route，同时在缺少本地配置时保留明确标注的演示 fallback。

**Architecture:** `auth-client.ts` 只负责浏览器到同源 `/api/auth` 的安全请求与稳定错误映射；`LoginExperience` 负责表单状态、方式边界和导航。服务端 Route、数据库、Cookie 和白名单逻辑保持在已有 `auth-runtime.ts` / Better Auth 工厂中，客户端不读取 URL identity 作为授权依据。

**Tech Stack:** Next.js 16.2.12 App Router、React 19.2.8、TypeScript 6.0.3、Better Auth 1.6.25、Vitest、Playwright。

## Global Constraints

- 只有邮箱 + 密码路径在本切片尝试 `/api/auth/sign-in/email` 或 `/api/auth/sign-up/email`。
- `503 AUTH_UNAVAILABLE` 才允许回退到本地演示；任何其他服务端错误不得回退。
- 手机号真实登录、邮箱/手机验证码、真实邮件/短信、云数据库和生产 Cookie 仍为 No-Go。
- 不写入 Local Storage、Session Storage、IndexedDB、Cache Storage，不记录密码/验证码或 Cookie。
- 现有游客流程、演示登录默认行为和所有已通过 E2E 不得破坏。

---

### Task 1: 浏览器认证客户端合同

**Files:**
- Create: `apps/web/src/features/formal-shell/auth-client.ts`
- Test: `apps/web/src/features/formal-shell/auth-client.test.ts`

**Interfaces:**
- `AuthClientErrorCode = 'unavailable' | 'invalid-credentials' | 'not-allowlisted' | 'server-error'`
- `AuthClientResult = { ok: true } | { ok: false; code: AuthClientErrorCode; message: string }`
- `submitEmailPasswordAuth(input: { intent: 'login' | 'register'; email: string; password: string; fetchImpl?: typeof fetch }): Promise<AuthClientResult>`
- `getAuthEndpoint(intent): '/api/auth/sign-in/email' | '/api/auth/sign-up/email'`

- [x] **Step 1: Write failing tests** for endpoint selection, JSON body shape, same-origin credentials, `503 AUTH_UNAVAILABLE` mapping, whitelist/credential 4xx mapping, generic 5xx mapping, malformed response safety and fetch rejection.

```ts
await expect(submitEmailPasswordAuth({
  intent: 'login', email: 'demo@example.com', password: 'secret123', fetchImpl,
})).resolves.toEqual({ ok: false, code: 'unavailable', message: '本地认证服务尚未配置。' });
expect(fetchImpl).toHaveBeenCalledWith('/api/auth/sign-in/email', expect.objectContaining({
  method: 'POST', credentials: 'same-origin',
  body: JSON.stringify({ email: 'demo@example.com', password: 'secret123' }),
}));
```

- [x] **Step 2: Run the focused test and observe failure**

Run: `corepack pnpm exec vitest run apps/web/src/features/formal-shell/auth-client.test.ts`

Expected: FAIL because `auth-client.ts` does not exist.

- [x] **Step 3: Implement the narrow client adapter**

Use a same-origin `fetch` with `credentials: 'same-origin'`; parse only `{ error, message }`; map only the exact combination `HTTP 503 + error === 'AUTH_UNAVAILABLE'` to `unavailable`, `401/403` during login to `invalid-credentials`, registration rejection to `not-allowlisted`, other failures and network failures to `server-error`, without returning raw provider text.

- [x] **Step 4: Run focused client tests**

Run: `corepack pnpm exec vitest run apps/web/src/features/formal-shell/auth-client.test.ts`

Expected: all client contract tests pass.

### Task 2: LoginExperience progressive runtime接线

**Files:**
- Modify: `apps/web/src/features/formal-shell/login-experience.tsx:21-71`
- Modify: `apps/web/src/features/formal-shell/login-experience.module.css` only if a new status style is required
- Test: `tests/e2e/formal-shell.spec.ts` and `apps/web/src/features/formal-shell/auth-client.test.ts`

**Interfaces:**
- Consume `submitEmailPasswordAuth` from Task 1.
- Keep `ensureDemoAccountSession()` as the explicit fallback adapter.

- [x] **Step 1: Add failing browser assertions** for unavailable fallback, real 4xx staying on login, and unsupported phone/code staying on login.

- [x] **Step 2: Implement submission decision table**

1. Run existing `validateMockAuth` first for field errors.
2. If `channel !== 'email'` or `method !== 'password'`, show “当前真实认证方式尚未接入” and stop.
3. Otherwise call `submitEmailPasswordAuth`.
4. On `{ ok: true }`, navigate to `/chat?identity=account`.
5. On `unavailable`, call `ensureDemoAccountSession()` and show a short “本地演示” status before navigation.
6. On any other error, stay on `/login`, set a safe error/status and restore focus to the relevant field.

- [x] **Step 3: Run focused browser tests**

Run: `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "login|authentication|phone|guest" --workers=2`

Expected: existing demo tests plus new unavailable/4xx/unsupported assertions pass.

### Task 3: Documentation and guards

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `docs/superpowers/specs/2026-08-13-wild-force-login-ui-runtime-design.md`
- Modify: this plan

- [x] **Step 1: Record client adapter direction and fallback boundary**
- [x] **Step 2: Add structural assertions** for same-origin credentials, no persistence, `AUTH_UNAVAILABLE`-only fallback and unsupported phone/code behavior.
- [x] **Step 3: Run proportional gates**

Run: `corepack pnpm verify && git diff --check`

Expected: all existing quality gates remain green; production auth, cloud persistence, real OTP and deployment remain No-Go.

### Task 4: Same-origin sign-out boundary

**Files:**
- Modify: `apps/web/src/features/formal-shell/auth-client.ts`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Test: `apps/web/src/features/formal-shell/auth-client.test.ts`, `tests/e2e/formal-shell.spec.ts`, `tests/database/better-auth-postgres.test.ts`

- [x] Add `POST /api/auth/sign-out` with same-origin credentials and safe error mapping.
- [x] Keep the account surface open when real sign-out fails; only explicit `AUTH_UNAVAILABLE` permits the local demo logout fallback.
- [x] Verify the configured localhost Route can sign out a Cookie Session and returns an empty subsequent session.

## Observed evidence

- `corepack pnpm exec vitest run apps/web/src/features/formal-shell/auth-client.test.ts`：8/8 通过。
- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "validates local login|uses the auth route|does not pretend|supports phone/password" --workers=2`：16/16 通过。
- 浏览器验收覆盖：无认证配置下演示回退、401 凭证失败停留登录页、手机号真实认证未接入时停留登录页且不调用邮箱登录端点；真实 OTP、云数据库和生产 Cookie 仍为 No-Go。
- `corepack pnpm exec vitest run apps/web/src/features/formal-shell/auth-client.test.ts`：8/8 通过；退出认证成功、不可用和服务失败语义均有覆盖。
- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "shows only clearly labeled|real sign-out" --workers=2`：5/5 运行用例通过（3 项按视口跳过）。
- 一次性 localhost pgvector 数据库套件：10/10 通过，新增覆盖配置门控 Route 的注册、Cookie Session 读取、Route sign-out 和退出后的空 Session；容器与镜像已清理。
- `corepack pnpm format:check`：238 个文件通过。
- `corepack pnpm lint`：通过。
- `corepack pnpm typecheck`：9 个工作区包通过。
- `node scripts/verify-project-contracts.mjs`：13 项合同守门通过。
- `git diff --check`：通过（仅报告现有 LF/CRLF 转换提示）。
- `corepack pnpm verify`：单元 305/305、集成 144/144、E2E 94 通过、42 项按视口条件跳过（共 136 项）；构建、结构和原型守门均通过。
