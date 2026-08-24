# Wild Force 认证 Route Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 将已验证的 Better Auth 工厂接到同源 Next.js `/api/auth/[...all]`，并在缺少本地配置时失败闭合。

**Architecture:** `@wild-force/auth` 负责 Better Auth handler 适配，`apps/web` 负责服务端环境预检、PostgreSQL Drizzle runtime 生命周期和错误映射。Route 不自动迁移、不读取客户端 identity、不接生产资源。

**Tech Stack:** Next.js 16.2.12 Node.js Route Handler、Better Auth 1.6.25、Drizzle 0.45.2、pg 8.22.0、TypeScript 6.0.3。

## Global Constraints

- 缺失/占位配置返回 `503 AUTH_UNAVAILABLE`，不创建数据库 pool。
- 认证密钥只从服务端环境读取，不写入日志、响应或仓库。
- 不接真实邮件/短信、云数据库、生产 Cookie 或自动 migration。
- 现有 demo 登录默认行为和 E2E 不得被破坏。

---

### Task 1: Better Auth handler adapter

**Files:**
- Modify: `packages/auth/src/better-auth-adapter.ts`
- Modify: `packages/auth/package.json`
- Test: `packages/auth/src/better-auth-adapter.test.ts`

- [x] **Step 1: Write failing handler-shape test** for GET/POST/PATCH/PUT/DELETE mapping.
- [x] **Step 2: Implement `createWildForceBetterAuthHandler`** using the verified Better Auth Next.js integration.
- [x] **Step 3: Export the adapter and run auth focused tests/typecheck.**

### Task 2: Server runtime preflight and route

**Files:**
- Create: `apps/web/src/lib/auth-runtime.ts`
- Create: `apps/web/src/lib/auth-runtime.test.ts`
- Create: `apps/web/src/app/api/auth/[...all]/route.ts`
- Modify: `apps/web/package.json`
- Modify: `apps/web/.env.example`

- [x] **Step 1: Write failing config tests** for missing URL, placeholder URL, missing secret and ready config.
- [x] **Step 2: Implement lazy local runtime** that creates PostgreSQL Drizzle + Better Auth only for valid server configuration and queries the allowlist through parameterized SQL.
- [x] **Step 3: Implement the catch-all Route Handler** with uniform `503 AUTH_UNAVAILABLE` fallback and `dynamic = 'force-dynamic'`.
- [x] **Step 4: Run focused tests and Next typecheck/build.**

### Task 3: Contract and regression gates

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: this plan

- [x] **Step 1: Record runtime dependency direction, Cookie boundary and No-Go external state.**
- [x] **Step 2: Run `corepack pnpm verify`, `corepack pnpm test:database:integration` and `git diff --check`.**
- [x] **Step 3: Mark only observed tasks complete; leave UI switch, email/SMS and production deployment No-Go.**

## Observed evidence

- Focused auth/runtime: 11/11 passed.
- Aggregate `corepack pnpm verify`: unit 297/297, integration 144/144, E2E 85 passed and 39 viewport-conditional skips; lint, typecheck, database structure, production No-Go, build, structure and prototype gates passed.
- Disposable localhost pgvector: database integration 10/10 passed; the exact temporary container and downloaded image were removed afterward. The added Route-level case covers configuration-gated registration, Cookie Session readback, sign-out and empty-session readback.
- OTP safety: without an explicitly injected sender, Better Auth does not register email-OTP endpoints; the local runtime therefore cannot report a false “验证码已发送” success.
- Remaining No-Go: real email/SMS, cloud PostgreSQL, production Cookie, default `/api/chat` auth/quota gate, deployment and production release. Login/退出 UI progressive接线 is tracked separately in the 2026-08-13 plan.
