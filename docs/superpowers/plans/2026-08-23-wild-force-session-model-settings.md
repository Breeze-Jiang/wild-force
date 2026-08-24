# 会话级自定义模型配置实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让本地用户在网页配置一个 OpenAI Chat Completions 兼容模型，并在当前会话内立即选择使用，服务重启后配置消失。

**Architecture:** 新增进程内 `SessionModelRegistry` 保存完整配置，通过 HttpOnly 会话 Cookie 关联浏览器；Route Handler 只返回脱敏目录并将会话模型转换为现有 `ModelConfig`。聊天页跳转到 `/settings/models` 配置页，保存后回到聊天并重新读取目录。

**Tech Stack:** Next.js 16.2.12 Route Handlers、React 19、TypeScript、Zod、现有 `OpenAICompatibleModelClient`、Vitest、agent-browser。

## Global Constraints

- API Key 只存在服务端进程内存，不写数据库、环境文件、Local Storage、Session Storage、IndexedDB、URL、日志或 API 响应。
- 服务端环境模型继续可用；会话模型只在当前 Cookie 和当前进程有效，默认 8 小时过期。
- 公网接口只允许 HTTPS；HTTP 只允许 `localhost`、`127.0.0.1`、`::1`。
- URL 不得包含用户名、密码、片段或非 HTTP(S) 协议；错误响应不得泄露上游正文或密钥。
- 游客/账号聊天继续遵循既有历史和配额边界；本切片不增加生产密钥管理能力。
- 所有响应使用 `Cache-Control: no-store`；未知 `modelId` 必须失败闭合。

---

### Task 1: 会话模型合同与内存注册表

**Files:**
- Create: `apps/web/src/lib/adapters/session-model-registry.ts`
- Create: `apps/web/src/lib/adapters/session-model-registry.test.ts`
- Create: `apps/web/src/lib/adapters/session-model-validation.ts`
- Create: `apps/web/src/lib/adapters/session-model-validation.test.ts`

**Interfaces:**
- `SessionModelConfig = { sessionId: string; label: string; baseUrl: string; model: string; apiKey: string | null; createdAt: number; expiresAt: number }`
- `SessionModelRegistry.get(sessionId, now): SessionModelConfig | null`
- `SessionModelRegistry.put(input, now): SessionModelConfig`
- `SessionModelRegistry.delete(sessionId): void`
- `validateSessionModelInput(input, options): { ok: true; value } | { ok: false; code; field }`
- `toSessionPublicModel(config): PublicModelConfig`

- [ ] **Step 1: Write failing validation tests** for required label/model/base URL, HTTPS, loopback HTTP, credential-bearing URL, fragment, non-HTTP protocol, optional empty key and trimmed values.
- [ ] **Step 2: Run focused tests** with `corepack pnpm vitest run apps/web/src/lib/adapters/session-model-validation.test.ts`; expect missing module/exports failures.
- [ ] **Step 3: Implement validation** using `URL`, loopback hostname checks and exact field length limits; never include the key in error values.
- [ ] **Step 4: Write failing registry tests** for create/update/delete, 8-hour expiry, cleanup on read, random session IDs and isolation between sessions.
- [ ] **Step 5: Implement registry** as a module-owned Map with injectable clock/random source for deterministic tests; use at least 16 random bytes for IDs.
- [ ] **Step 6: Run focused tests** and `git diff --check`; expect all registry and validation tests to pass.

### Task 2: Session model API routes and safe directory

**Files:**
- Create: `apps/web/src/lib/adapters/session-model-runtime.ts`
- Create: `apps/web/src/lib/adapters/session-model-runtime.test.ts`
- Create: `apps/web/src/app/api/models/session/route.ts`
- Create: `apps/web/src/app/api/models/session/test/route.ts`
- Modify: `apps/web/src/app/api/models/route.ts`
- Modify: `apps/web/src/lib/adapters/model-config.ts`

**Interfaces:**
- `getSessionModelRegistry(): SessionModelRegistry`
- `resolveSessionId(request): { id: string; setCookie?: string }`
- `GET /api/models/session -> { model: PublicModelConfig | null }`
- `PUT /api/models/session` accepts `{ label, baseUrl, model, apiKey? }`
- `DELETE /api/models/session -> { deleted: true }`
- `POST /api/models/session/test` accepts the same input and returns `{ ok: true }` or a safe error.

- [ ] **Step 1: Add failing runtime tests** proving GET/PUT/DELETE never return API keys, sessions cannot read each other, expired sessions disappear, and cookies are HttpOnly/SameSite/Path scoped.
- [ ] **Step 2: Add failing route tests** for 400 validation, 502 upstream failure, 504 timeout, no-store headers and successful save/delete.
- [ ] **Step 3: Implement runtime** with a process-level registry, random HttpOnly cookie creation, 8-hour Max-Age and production `Secure` detection.
- [ ] **Step 4: Implement routes** with Zod request schemas, safe error mapping and `OpenAICompatibleModelClient` test calls using a short timeout; test calls do not save configuration.
- [ ] **Step 5: Merge current session public model into `GET /api/models`** while preserving environment model order and omitting all secrets.
- [ ] **Step 6: Run focused route/runtime tests** and `corepack pnpm typecheck`; expect all to pass.

### Task 3: Chat route model resolution

**Files:**
- Modify: `apps/web/src/app/api/chat/route.ts`
- Modify: `apps/web/src/lib/adapters/model-config.ts`
- Modify: `tests/integration/live-chat-route.test.ts`

**Interfaces:**
- `createRuntimeDependencies({ env, vectorRetriever, modelId, request }): Promise<LiveChatDependencies>` resolves a configured environment model or current session model.
- A session model ID uses a server-generated identifier such as `session-model`; clients cannot submit arbitrary endpoint/key fields.

- [ ] **Step 1: Add failing integration tests** for accepted current session model, rejected unknown/session-less model, unchanged environment model behavior and no key in response.
- [ ] **Step 2: Implement request-aware resolution** by reading the model session cookie server-side and passing the complete config to `OpenAICompatibleModelClient`.
- [ ] **Step 3: Keep model selection failure mapped to `MODEL_UNAVAILABLE`** and ensure quota/history gates run before model loading as before.
- [ ] **Step 4: Run `corepack pnpm vitest run tests/integration/live-chat-route.test.ts` and typecheck.

### Task 4: Settings page and chat navigation

**Files:**
- Create: `apps/web/src/app/settings/models/page.tsx`
- Create: `apps/web/src/features/formal-shell/model-settings-page.tsx`
- Create: `apps/web/src/features/formal-shell/model-settings-page.module.css`
- Create: `apps/web/src/features/formal-shell/model-settings-client.ts`
- Create: `apps/web/src/features/formal-shell/model-settings-client.test.ts`
- Modify: `apps/web/src/features/formal-shell/chat-composer.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`

**Interfaces:**
- `readSessionModel(signal): Promise<SessionModelView>`
- `saveSessionModel(input, signal): Promise<SessionModelResult>`
- `testSessionModel(input, signal): Promise<SessionModelTestResult>`
- `deleteSessionModel(signal): Promise<DeleteSessionModelResult>`

- [ ] **Step 1: Write failing client tests** for safe response parsing, field errors, aborted requests, save success, test failure and delete success.
- [ ] **Step 2: Implement client adapter** with no storage side effects and safe error normalization.
- [ ] **Step 3: Build settings page** with model label, endpoint, model ID, password key field, show/hide key control, test/save/delete/back actions, loading and error states.
- [ ] **Step 4: Connect “+ 添加自定义模型”** in `ChatComposer` to `router.push('/settings/models')`; remove the environment-variable-only explanatory panel.
- [ ] **Step 5: After save/delete, refresh `/api/models`** in `ChatWelcome` and select the session model or first available environment model.
- [ ] **Step 6: Add responsive CSS** matching the white studio canvas and ensure 390px has no horizontal overflow.
- [ ] **Step 7: Run focused client tests, typecheck, lint and project contracts.**

### Task 5: Browser acceptance and documentation

**Files:**
- Modify: `tests/e2e/formal-shell.spec.ts`
- Modify: `README.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`

- [ ] **Step 1: Add browser tests** for open settings page, invalid URL, save a local compatible endpoint, immediate appearance in chat model list, delete fallback, refresh within session, mobile layout and no persisted storage.
- [ ] **Step 2: Run the dev server and capture desktop/mobile screenshots** with `agent-browser`; inspect that the form does not overlap and API keys are absent from visible content.
- [ ] **Step 3: Run the focused quality gate:** `corepack pnpm typecheck`, `corepack pnpm lint`, `corepack pnpm vitest run`, `corepack pnpm test:e2e`, `node scripts/verify-project-contracts.mjs`, `git diff --check`.
- [ ] **Step 4: Document local-only scope, restart expiry, HTTPS/loopback rules and production No-Go boundary.
