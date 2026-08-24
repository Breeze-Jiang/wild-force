# Wild Force Local Runtime, Model Switching, History and Knowledge Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make a fresh GitHub checkout runnable locally, support server-side OpenAI-compatible model selection, verify persistent account history, and provide a controlled knowledge-base supplementation workflow.

**Architecture:** Keep provider credentials server-only. Normalize Bailian and OpenAI-compatible chat-completions behind one streaming client, expose only an allowlisted model catalog to the browser, and pass a selected model id through the existing chat request contract. Reuse Better Auth/PostgreSQL history and the existing immutable authority-core JSON publication pipeline; local Docker is the only development database.

**Tech Stack:** Node.js 24.15.0, pnpm 11.20.0, Next.js 16.2.12, React 19.2.8, TypeScript 6.0.3, PostgreSQL/pgvector, Better Auth, Vitest, Playwright.

## Global Constraints

- API keys remain in `apps/web/.env.local` and are never returned to the browser or committed.
- Guests do not persist history; authenticated accounts use the existing PostgreSQL history API.
- Model ids and endpoint URLs are validated server-side; custom models cannot submit a browser-provided secret.
- Knowledge content follows import -> validate -> review -> publish -> index; creator supplements never enter authority-core without review.
- Cloud RDS remains separate from local Docker and continues to require TLS.

### Task 1: Fresh-checkout local runtime

**Files:**
- Create: `docker-compose.yml`, `scripts/setup-local.mjs`, `scripts/verify-local-setup.mjs`
- Modify: `package.json`, `.env.example`, `apps/web/.env.example`, `README.md`
- Test: `tests/integration/local-setup.test.ts`

- [ ] Add a localhost-only pgvector service, a setup command that copies `.env.example` only when `.env.local` is absent, and a readiness/migration check.
- [ ] Add `setup:local`, `dev:local`, and `verify:local` scripts with safe diagnostics and no secret output.
- [ ] Document Windows and macOS/Linux commands and the expected no-key demo behavior.
- [ ] Verify a clean checkout contract without requiring cloud credentials.

### Task 2: OpenAI-compatible model adapter and catalog

**Files:**
- Create: `apps/web/src/lib/adapters/openai-compatible-model-client.ts`, `model-catalog.ts`, route `/api/models`, focused tests.
- Modify: `model-config.ts`, `bailian-model-client.ts`, chat contracts/route and `chat-composer.tsx`.

- [ ] Add an allowlisted server-side catalog from `MODEL_PROVIDERS_JSON` plus explicit Bailian/OpenAI environment variables.
- [ ] Normalize streaming `data:` SSE, `[DONE]`, citation ids, timeout, cancellation and provider errors into existing `ModelEvent` values.
- [ ] Return only `{id,label,provider,model}` from `/api/models`.
- [ ] Accept a selected model id in the chat request, reject unknown ids, and keep a safe default.
- [ ] Add a compact model selector to the composer and verify keyboard/mobile behavior.

### Task 3: Account history end-to-end verification

**Files:**
- Modify: existing history client/sidebar/chat page only where required.
- Test: `tests/e2e/account-history-local.spec.ts`, focused route tests.

- [ ] Add a local seed allowlist command for a test email without storing a password in the repository.
- [ ] Verify register/login, cookie session, first answer creation, refresh recovery, rename, delete, logout and guest non-persistence against local PostgreSQL.
- [ ] Make startup failures explicit (`AUTH_UNAVAILABLE`, `HISTORY_UNAVAILABLE`) instead of silently entering demo history.

### Task 4: Knowledge-base supplementation workflow

**Files:**
- Create: `content/knowledge/candidates/README.md`, `scripts/knowledge-intake-template.mjs`, `scripts/verify-knowledge-workflow.mjs`, fixture tests.
- Modify: `README.md`, `PROJECT_STATUS.md`.

- [ ] Add a documented JSON intake template for official sources, papers and creator supplements with provenance and review status.
- [ ] Add a command that validates candidate packages and prints missing fields without publishing.
- [ ] Add a reproducible publish/index example using the existing authority-core snapshot and local pgvector projection.
- [ ] Keep Douyin links in a separate reviewed supplement queue and exclude them from authoritative answers until approved.

### Verification gate

- [ ] Run `corepack pnpm install --frozen-lockfile`.
- [ ] Run `corepack pnpm verify:local`.
- [ ] Run focused adapter, model route, history and knowledge tests.
- [ ] Run `corepack pnpm lint`, `corepack pnpm typecheck`, `node scripts/verify-project-contracts.mjs`, and `git diff --check`.

