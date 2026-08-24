# Wild Force Chat Auth Quota Runtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable the default `/api/chat` Route Handler to use the approved Cookie Session and persistent quota gate only under explicit complete configuration.

**Architecture:** Reuse `createLiveChatPostHandler`, `createChatAuthQuotaGate`, `createPostgresDrizzleRuntime`, Better Auth Session Reader and PostgreSQL quota repository behind a configuration-gated runtime factory. Keep the existing no-gate seam for tests and preserve fail-closed 503 behavior.

**Tech Stack:** Next.js 16 App Router, React 19, TypeScript 6, Better Auth 1.6.25, Drizzle, `pg` 8.22.0, PostgreSQL/pgvector, Vitest, Playwright.

## Global Constraints

- Gate activation requires `DATABASE_URL`, `AUTH_SECRET`, `AUTH_BASE_URL`, and `CHAT_AUTH_QUOTA_ENABLED=true`.
- Browser identity comes only from server Cookie Session; URL `identity` and request-body account fields are untrusted.
- Gate failure returns `503 AUTH_UNAVAILABLE`; quota exhaustion returns `429 QUOTA_EXCEEDED` with recovery metadata.
- Gate rejection must not load knowledge or model dependencies.
- Guest quota identity uses a signed one-hour `wf_guest_quota` HttpOnly Cookie and never uses IP/User-Agent.
- Do not create cloud resources, production credentials, migrations, or deployment state.

### Task 1: Configuration-gated runtime factory

**Files:**
- Create: `apps/web/src/lib/guest-quota-cookie.ts`
- Test: `apps/web/src/lib/guest-quota-cookie.test.ts`
- Modify: `apps/web/src/lib/auth-runtime.ts`
- Modify: `apps/web/src/app/api/chat/route.ts`
- Test: `apps/web/src/lib/auth-runtime.test.ts`
- Test: `tests/integration/live-chat-route.test.ts`

- [x] Add failing tests for signed Cookie issue/reuse/tamper, enabled, disabled, incomplete-config and dependency-failure branches.
- [x] Implement one lazy runtime factory that reuses the existing Better Auth Session Reader and PostgreSQL quota repository.
- [x] Inject the gate into the default route only when the explicit flag and complete config are valid.
- [x] Verify gate short-circuits before knowledge/model loading.

### Task 2: API and browser negative boundaries

**Files:**
- Modify: `apps/web/src/app/api/chat/route.ts`
- Test: `tests/integration/live-chat-route.test.ts`
- Test: `tests/e2e/formal-shell.spec.ts`

- [x] Add 429, 503, missing-cookie, client-identity-spoof and duplicate-request assertions.
- [x] Verify at the Route Handler boundary that configured gate identity ignores client `identity=account` and `x-account-id` spoofing without Cookie Session.
- [x] Preserve existing demo and explicit unavailable behavior.

### Task 3: Synchronize durable evidence and final gate

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`

- [x] Record the enabled/disabled runtime boundary and remaining production No-Go items.
- [x] Run focused tests, web typecheck, contract guard and `git diff --check`.
- [x] Run `corepack pnpm verify` once after the slice is stable; do not rerun unchanged Docker suites.
