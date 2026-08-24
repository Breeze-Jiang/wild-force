# Creator Supplement Implementation Plan

> **For agentic workers:** Execute task-by-task with focused checks; the coordinating agent owns integration and final validation.

**Goal:** Add a reusable controlled pipeline for non-action creator media supplements from candidate intake through full-snapshot retrieval and answer reference cards.

**Architecture:** Extend the existing strict knowledge bundle with `CreatorSupplement`, keep authority-core projection empty, and reuse the existing `reference-media` answer wire contract. A repository-local CLI accepts only candidate drafts after a human approve/restrict decision; publication remains explicit and immutable.

**Tech Stack:** TypeScript 6, Zod, Node.js ESM CLIs, Vitest, existing `@wild-force/contracts`, `@wild-force/knowledge`, and `@wild-force/answer` packages.

## Global Constraints

- Creator supplements never support authority claims or medical answers.
- No automatic network access, publication, database migration, credential use or production mutation.
- Existing active authority-core snapshot must remain loadable with the same fingerprint.

---

### Task 1: Strict stored contracts

**Files:** `packages/contracts/src/knowledge.ts`, contract tests.

- [ ] Add candidate/published supplement schemas, bundle arrays, manifest IDs and search result projection.
- [ ] Preserve backward compatibility for snapshots whose supplement collection is empty.
- [ ] Run focused contract and snapshot tests.

### Task 2: Graph and publication gates

**Files:** `packages/knowledge/src/validate.ts`, `publication-profile.ts`, `publish.ts`, focused tests.

- [ ] Reject dangling work/creator references and non-published supplement records.
- [ ] Require an admitted/restricted creator, eligible published work, allowed reviews and a published claim with the same topic.
- [ ] Exclude supplements from authority-core and include valid published supplements in full snapshots.

### Task 3: Controlled candidate intake

**Files:** `scripts/knowledge-creator-supplement-draft.mjs`, `package.json`, integration test.

- [ ] Require strict candidate input, latest approve/restrict human decision, matching creator/work/URL and reviewed topic mapping.
- [ ] Implement atomic create, exact replay and conflicting-ID rejection.
- [ ] Prove the command never changes the active snapshot or enables answer media.

### Task 4: Retrieval and answer projection

**Files:** `packages/knowledge/src/search.ts`, `packages/answer/src/knowledge-context.ts`, focused tests.

- [ ] Attach supplements to matched claims by topic without treating creator material as evidence.
- [ ] Project published supplements to the existing external reference-media card.
- [ ] Prove medical and insufficient-evidence outcomes return no creator media.

### Task 5: Synchronization and proportional gates

**Files:** `ARCHITECTURE.md`, `PROJECT_STATUS.md`, `scripts/verify-project-contracts.mjs`.

- [ ] Record the reusable content-update flow and current No-Go boundaries.
- [ ] Run focused tests, workspace typecheck, lint, project contract guard and `git diff --check`.
