# Wild Force Local Chat Preflight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a credential-safe command that verifies the configured default chat path from localhost PostgreSQL quota through reviewed knowledge to a real Bailian stream.

**Architecture:** Keep pure configuration and response validation in an injectable script library. The CLI validates all local-only boundaries before starting a temporary localhost Next development server, calls the default chat Route over HTTP, then terminates the server in `finally`.

**Tech Stack:** Node.js 24, TypeScript 6, Next.js Route Handler, PostgreSQL, Better Auth, Bailian SSE, Vitest.

## Global Constraints

- Development and localhost test database only.
- Never print secrets, cookies, response text or raw provider errors.
- No migration, projection, registration, cloud resource or deployment mutation.
- Do not rerun unchanged Docker or complete browser suites.

### Task 1: Pure preflight contract

**Files:**
- Create: `scripts/chat-preflight-local-lib.mjs`
- Test: `tests/integration/chat-preflight-local.test.ts`

- [x] Add failing tests for missing configuration, remote database rejection, redaction, strict success events and failure events.
- [x] Implement local-only configuration validation and injectable response orchestration.
- [x] Run only the focused integration test.

### Task 2: CLI and durable gates

**Files:**
- Create: `scripts/chat-preflight-local.mjs`
- Modify: `package.json`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`

- [x] Start the temporary Next server only after configuration passes and terminate it in `finally`.
- [x] Register `chat:preflight-local` with `.env.local` loading and mechanically guard its safety boundary.
- [x] Run the command against current configuration, focused tests, lint, project contracts and `git diff --check`.

## Observed Result

- Focused integration tests: 5/5 passed.
- Format, lint, project contracts and `git diff --check`: passed; diff check reports only existing LF/CRLF conversion warnings.
- Current real command: safely exits 2 before starting Next with `MISSING:DATABASE_URL,DATABASE_SSL_MODE,DATABASE_POOL_MAX,AUTH_SECRET,AUTH_BASE_URL,CHAT_AUTH_QUOTA_ENABLED`.
### Real localhost chain evidence

- A disposable `pgvector/pgvector:pg16` container was started without a named project volume; all 8 reviewed migrations were applied through the project migration runner.
- `chat:preflight-local` passed through the default Next `/api/chat`: 2 status events, 46 delta events and 1 done event; knowledge `2026-08-07.1`, model `qwen3.7-plus`, outcome `insufficient-evidence`.
- PostgreSQL contained exactly 1 guest quota bucket, 1 idempotency key and 8 migration journal rows after the request.
- The disposable container, Docker-created anonymous volume and downloaded image digest `sha256:a36250871de0833b8757561c72f2477ef1ddd1101afa4e617fb552e0de514c6b` were deleted and their absence was verified.
