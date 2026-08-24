# Wild Force History UI Write Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect authenticated chat completion and sidebar mutation workflows to the verified account-history write API without creating empty conversations or weakening demo/auth failure boundaries.

**Architecture:** Extend the strict same-origin history client with mutation functions, then let `ChatWelcome` own a generation-fenced persistence intent for each completed answer. The sidebar remains presentational and receives mutation callbacks; server-returned records are the only source used to update remote history.

**Tech Stack:** React 19, Next.js 16 App Router, TypeScript, Zod, Vitest, Playwright.

## Global Constraints

- First successful answer creates the cloud conversation; clicking New Chat never creates an empty record.
- Browser identity comes only from same-origin Cookie behavior.
- Remote write failure never enters demo fallback and never removes the visible answer.
- Retries reuse the exact conversation and turn IDs.
- Existing demo behavior remains separate and explicitly labeled.

---

### Task 1: Strict history mutation client

**Files:**
- Modify: `apps/web/src/features/formal-shell/account-history-client.ts`
- Modify: `apps/web/src/features/formal-shell/account-history-client.test.ts`

- [x] Write failing tests for create, append, rename, delete, strict response parsing, auth-required, conflict, network failure and abort.
- [x] Implement shared same-origin JSON mutation transport and typed functions.
- [x] Run focused client tests.

### Task 2: Remote history page orchestration

**Files:**
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-sidebar.tsx`
- Modify: relevant integration/E2E tests

- [x] Add failing behavior tests for remote writable labels/actions and save lifecycle.
- [x] Replace `remote-readonly` with `remote-writable` and start each loaded page with no active cloud conversation.
- [x] Persist completed answers with a stable create+append intent and generation fencing.
- [x] Add retry-save state without removing the answer or activating demo fallback.
- [x] Wire cloud rename/delete and preserve demo implementations.
- [x] Run focused UI and E2E checks, including new-chat, delayed-write and mutation-401 boundaries.

### Task 3: Synchronize evidence and final gate

**Files:**
- Modify: `PRD.md` only where the completed slice boundary is stale
- Modify: `DESIGN.md`
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`

- [x] Record the writable page boundary and remaining No-Go items.
- [x] Run affected types/tests, project contract guard and `git diff --check`.
- [x] Run the aggregate `corepack pnpm verify`; the first run exposed React lint failures, and the required post-fix full rerun passed. Unchanged Docker suites were not rerun.
