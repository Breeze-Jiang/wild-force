# Wild Force Repository Guide

## Sources of truth

- Product behavior and acceptance: `PRD.md`
- Visual and interaction rules: `DESIGN.md`
- Current module boundaries and interfaces: `ARCHITECTURE.md`
- Current executable state and blockers: `PROJECT_STATUS.md`
- Approved stack and deployment topology: `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`
- Security, privacy, cost and release gates: `docs/superpowers/specs/2026-08-01-wild-force-engineering-boundaries-design.md`
- Active implementation steps: `docs/superpowers/plans/`

## Required workflow

Inspect the exact file before editing. Treat generated code as an untrusted draft. Build one vertical slice at a time, write a failing check first where a behavior surface exists, and keep external systems behind project-owned adapters.

Use fresh default subagents with `fork_turns="none"` for broad read-only exploration or independent verification. The coordinating agent owns design decisions, exact-file edits, integration and final validation.

Do not import runtime code from `prototypes/`. Do not add credentials, production resources, paid services or deployment without explicit authorization. Do not claim release readiness while a No-Go gate remains.

## Commands

Current executable baseline:

```text
node scripts/verify-login-prototypes.mjs
node scripts/verify-chat-prototype.mjs
node scripts/verify-chat-browser.mjs
node scripts/verify-project-contracts.mjs
git diff --check
```

Required formal-workspace commands become executable only after the pinned manifest and lockfile are created; check `PROJECT_STATUS.md` before running them:

```text
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm test:e2e
corepack pnpm db:check
corepack pnpm build
corepack pnpm verify
```

The manifest and lockfile are executable evidence once they exist. If their versions conflict with an approved contract, stop and ask which source must change.
