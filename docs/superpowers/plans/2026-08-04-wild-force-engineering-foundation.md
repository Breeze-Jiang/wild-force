# Wild Force Engineering Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 建立一个可安装、可构建、可测试的野性力量 Next.js 单仓工程地基，并通过品牌诊断页和类型化健康接口证明第一个端到端切片。

**Architecture:** 根 pnpm workspace 统筹 `apps/web`、`packages/contracts` 和 `packages/ui`；Next.js 仅承载 Web/Route Handler，Zod 合同与 UI Token 保持独立边界。本切片不创建数据库、认证、Worker 或云服务适配器；它用真实浏览器、健康接口、结构检查和构建作为可观察证据。

**Tech Stack:** Node.js `24.15.0`, pnpm `11.20.0`, Next.js `16.2.12`, React `19.2.8`, TypeScript `6.0.3`, Zod `4.4.3`, Vitest `4.1.10`, Playwright `1.62.1`, ESLint `9.39.5`.

## Global Constraints

- 核心版本必须与 `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md` 完全一致，依赖不使用 `^` 或 `~`。
- 当前实机 Node.js 已观察为 `24.15.0`；实机 pnpm 为 `11.9.0`，执行必须由根 `package.json` 的 `packageManager` 锁定并验证 `11.20.0`。
- 本计划不创建真实账号、密钥、数据库、短信、邮件、对象存储、模型或云资源。
- `prototypes/` 只作验收参考，正式运行时不得导入其 HTML、JavaScript、狼图、GSAP 或参考页源码。
- 诊断页必须明确写明“工程地基”，不得伪装成已实现的登录、聊天、知识库或 Agent。
- 新 UI 只复用 `DESIGN.md` 的骨白、煤黑、发丝线、窄体英文和少量熔岩橙，不使用狼图或持续 WebGL。
- 新增文件必须保持单一职责；`apps/web` 可依赖 `contracts` 和 `ui`，反向依赖必须由结构检查拒绝。
- 外部下载、用户级工具配置、凭证和付费资源仍需执行时单独授权。
- 当前正式发布和公网演示保持 No-Go。

## Scope Split

本计划只实施技术栈设计的第 1 个切片。后续必须分别编写并批准这些独立计划：

1. 已批准视觉系统与落地/登录/聊天空状态迁移；
2. 白名单、密码、验证码和 Better Auth 数据库 Session；
3. 游客临时问答、登录历史、限额与资源所有权；
4. 知识导入、pgvector 检索、重排与受控发布；
5. 百炼模型、流式协议、引用验证与安全拒答；
6. 反馈、导出、删除、注销、pg-boss 和运行治理；
7. EdgeOne 模拟展示与腾讯云正式部署。

---

### Task 0: Checkpoint the approved static-prototype baseline

**Files:**
- Review and commit only the currently modified prototype, QA, contract, and verification files shown by `git status --short`
- Do not create or modify formal application files in this task

**Interfaces:**
- Consumes: current static prototype gates and acceptance records
- Produces: a clean Git baseline on top of commit `6779622` from which formal engineering changes can be isolated

- [x] **Step 1: Inspect the complete pending scope**

Run:

```bash
git status --short
git diff --stat
git diff --check
```

Expected: the paths match the approved prototype/docs work already present; `.npm-cache`, credentials, `.env` files and unrelated personal files are absent. Stop if an unexpected path appears.

- [x] **Step 2: Re-run the existing prototype and contract baseline**

Run:

```bash
node --check prototypes/chat-a/app.js
node --check prototypes/login-a/app.js
node scripts/verify-login-prototypes.mjs
node scripts/verify-chat-prototype.mjs
node scripts/verify-chat-browser.mjs
node scripts/verify-project-contracts.mjs
```

Expected: every command exits `0`; browser verification reports no page or console errors. A failure blocks the checkpoint and must be diagnosed without starting the formal app.

- [x] **Step 3: Stage the reviewed baseline explicitly**

Run only after comparing each path with the acceptance records:

```bash
git add -- .gitignore DESIGN.md PRD.md PROJECT_STATUS.md docs/qa docs/superpowers/plans/2026-07-31-wild-force-complete-chat-prototype.md docs/superpowers/plans/2026-07-31-wild-force-portal-performance-handoff.md docs/superpowers/plans/2026-07-31-wild-force-unified-prototype-flow.md docs/superpowers/plans/2026-08-03-wild-force-engineering-boundaries-sync.md prototypes/chat-a prototypes/login-a prototypes/login-b/wolf-stage.js scripts/measure-login-portal.mjs scripts/verify-chat-browser.mjs scripts/verify-chat-prototype.mjs scripts/verify-login-prototypes.mjs scripts/verify-project-contracts.mjs artifacts/screenshots
git diff --cached --check
git diff --cached --stat
```

Expected: only the reviewed prototype baseline, acceptance evidence, existing plans and contract scripts are staged; the engineering-foundation implementation has not begun.

- [x] **Step 4: Commit the baseline**

```bash
git commit -m "chore: checkpoint approved prototype baseline"
git status --short
```

Expected: commit succeeds and the worktree is clean. If a local-only file intentionally remains, record its exact path and do not let later broad `git add` commands include it.

---

### Task 1: Establish the repository entry map and current architecture contract

**Files:**
- Create: `AGENTS.md`
- Create: `ARCHITECTURE.md`
- Modify: `PRD.md`
- Modify: `PROJECT_STATUS.md`
- Test: `scripts/verify-project-contracts.mjs`

**Interfaces:**
- Consumes: approved PRD, DESIGN, engineering-boundaries spec, and verified-tech-stack spec
- Produces: authoritative navigation and a foundation-slice architecture contract; no runtime code consumes these files

- [x] **Step 1: Extend the contract test so stale stack status fails**

Add these exact assertions to `scripts/verify-project-contracts.mjs`:

```js
assert.match(
  prd,
  /Better Auth 负责密码与数据库 Session/,
  "PRD 必须同步已批准的认证责任边界",
);
assert.match(
  status,
  /已完成第 5 步“锁定可验证技术栈”/,
  "PROJECT_STATUS 必须离开待选技术栈状态",
);
```

- [x] **Step 2: Run the contract test and observe the stale-document failure**

Run: `node scripts/verify-project-contracts.mjs`

Expected: FAIL because `PRD.md` and `PROJECT_STATUS.md` still describe the pre-approval stack state.

- [x] **Step 3: Create the concise agent entry map**

Create `AGENTS.md` with:

````markdown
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

Do not import runtime code from `prototypes/`. Do not add credentials, production resources, paid services or deployment without explicit authorization. Do not claim release readiness while a No-Go gate remains.

## Commands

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

The manifest and lockfile are executable evidence. If their versions conflict with an approved contract, stop and ask which source must change.
````

- [x] **Step 4: Create the architecture contract for this slice**

Create `ARCHITECTURE.md` with:

````markdown
# Wild Force Architecture Contract

## Responsibility

This document records the modules, public interfaces, dependency direction and current critical flows implemented by the formal application. Update it when a module, public interface, stored schema, on-wire schema or critical data flow changes.

Product behavior belongs to `PRD.md`; visual behavior belongs to `DESIGN.md`; approved technology and deployment choices belong to `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`; current implementation evidence belongs to `PROJECT_STATUS.md`.

## Current slice

The engineering-foundation slice contains no persistent data, authentication, queue, model call, search, object storage or production deployment. It proves only the workspace, typed runtime configuration, health contract, branded diagnostic page and quality gates.

## Modules

```text
apps/web
  -> packages/contracts
  -> packages/ui

packages/contracts
  -> zod

packages/ui
  -> no runtime package dependency
```

- `apps/web`: Next.js pages and Node.js Route Handlers. It owns runtime environment parsing and the diagnostic HTTP surface.
- `packages/contracts`: Zod on-wire schemas and inferred TypeScript types. It does not import Next.js or application modules.
- `packages/ui`: framework-neutral CSS Design Tokens for the approved visual baseline. It does not import application, data or external-service code.

`apps/web` may import `contracts` and `ui`. Neither package may import `apps/web`. Formal runtime code may not import `prototypes/`.

## Public interfaces

```ts
export const healthResponseSchema: z.ZodType<{
  status: "ok";
  service: "wild-force-web";
  environment: "development" | "test" | "demo" | "production";
  version: string;
}>;

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export type RuntimeConfig = {
  APP_ENV: "development" | "test" | "demo" | "production";
  APP_VERSION: string;
};

export function getRuntimeConfig(env: NodeJS.ProcessEnv): RuntimeConfig;
export function buildHealthResponse(config: RuntimeConfig): HealthResponse;
```

`GET /api/health` runs on the Node.js runtime and returns exactly `HealthResponse`. Unknown fields are rejected by the strict schema. Invalid runtime configuration prevents the handler from reporting a healthy state.

## Foundation request flow

```text
Browser -> Next.js diagnostic page -> static branded HTML/CSS
Health caller -> GET /api/health -> parse server environment -> build typed response -> JSON
```

## Persistent and external state

Not applicable in this slice because no database, queue, account, user content, model or provider adapter is created. `db:check` mechanically verifies that this boundary remains true. Each later subsystem requires its own approved schema and failure contract before implementation.

## Failure behavior

- Invalid `APP_ENV` or empty `APP_VERSION`: health construction fails validation and cannot return a false `ok` result.
- Missing app code, invalid imports or incompatible dependencies: type-check or build fails.
- Missing browser behavior or horizontal overflow: Playwright fails.
- Presence of database packages in this slice: `db:check` fails.
- Missing root contracts or forbidden prototype imports: the structural verification fails.
````

- [x] **Step 5: Synchronize the approved provider and phase statements**

Replace the stale provider sentence in `PRD.md` with:

```markdown
- 正式工程已批准由 Better Auth 负责密码与数据库 Session，项目负责白名单、腾讯云短信/邮件适配和服务端权限；精确版本、地域和失败边界以已批准技术栈设计为准，当前本地模拟认证仍不得进入生产。
```

Replace the opening phase paragraph in `PROJECT_STATUS.md` with:

```markdown
项目已完成第 5 步“锁定可验证技术栈”，已批准的精确版本、单仓边界、北京正式环境、EdgeOne 模拟环境、PostgreSQL/pgvector、Better Auth、pg-boss、COS 和百炼模型选择已记录在 `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`。当前进入第 6 步“建立轻量架构与可验证工程地基”。
```

- [x] **Step 6: Verify and commit the document contract**

Run:

```bash
node scripts/verify-project-contracts.mjs
git diff --check -- AGENTS.md ARCHITECTURE.md PRD.md PROJECT_STATUS.md scripts/verify-project-contracts.mjs
```

Expected: PASS; the stale-stack assertions now succeed.

Commit:

```bash
git add -- AGENTS.md ARCHITECTURE.md PRD.md PROJECT_STATUS.md scripts/verify-project-contracts.mjs
git commit -m "docs: establish formal repository contracts"
```

---

### Task 2: Pin the workspace and make its structure mechanically observable

**Files:**
- Create: `.node-version`
- Create: `package.json`
- Create: `pnpm-workspace.yaml`
- Create: `tsconfig.base.json`
- Create: `apps/web/package.json`
- Create: `packages/contracts/package.json`
- Create: `packages/ui/package.json`
- Create: `scripts/verify-foundation-structure.mjs`
- Modify: `.gitignore`
- Generate: `pnpm-lock.yaml`

**Interfaces:**
- Consumes: exact versions from the verified-tech-stack design
- Produces: `corepack pnpm` command surface and workspace package names `@wild-force/web`, `@wild-force/contracts`, `@wild-force/ui`

- [x] **Step 1: Write the failing structural check**

Create `scripts/verify-foundation-structure.mjs`:

```js
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const required = [
  ".node-version",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "apps/web/package.json",
  "packages/contracts/package.json",
  "packages/ui/package.json",
];

for (const path of required) {
  await assert.doesNotReject(() => readFile(path, "utf8"), `Missing ${path}`);
}

const root = JSON.parse(await readFile("package.json", "utf8"));
assert.equal(root.packageManager, "pnpm@11.20.0");
assert.equal(root.engines.node, "24.15.0");
assert.equal(root.devDependencies.eslint, "9.39.5");
assert.equal(root.devDependencies.typescript, "6.0.3");
for (const scriptName of ["dev", "typecheck", "build", "verify"]) {
  assert.match(
    root.scripts[scriptName],
    /^corepack pnpm\b/,
    `${scriptName} must resolve the project-pinned pnpm through Corepack`,
  );
}
assert.equal((await readFile(".node-version", "utf8")).trim(), "24.15.0");

const workspaces = await readFile("pnpm-workspace.yaml", "utf8");
assert.match(workspaces, /apps\/\*/);
assert.match(workspaces, /packages\/\*/);
assert.match(workspaces, /saveExact: true/);
assert.match(workspaces, /strictPeerDependencies: true/);
assert.match(workspaces, /autoInstallPeers: false/);
assert.match(workspaces, /allowBuilds:\r?\n\s+sharp: true/);

const webPackage = JSON.parse(await readFile("apps/web/package.json", "utf8"));
const contractsPackage = JSON.parse(
  await readFile("packages/contracts/package.json", "utf8"),
);
assert.equal(webPackage.devDependencies.typescript, "6.0.3");
assert.equal(webPackage.dependencies.next, "16.2.12");
assert.equal(webPackage.dependencies.react, "19.2.8");
assert.equal(webPackage.dependencies["react-dom"], "19.2.8");
assert.equal(contractsPackage.devDependencies.typescript, "6.0.3");

const lockfile = await readFile("pnpm-lock.yaml", "utf8");
assert.match(lockfile, /lockfileVersion: '9\.0'/);
assert.match(lockfile, /autoInstallPeers: false/);
assert.match(lockfile, /specifier: 9\.39\.5/);
assert.match(lockfile, /specifier: 6\.0\.3/);
assert.match(lockfile, /specifier: 16\.2\.12/);
assert.match(lockfile, /specifier: 19\.2\.8/);
assert.match(lockfile, /sharp@0\.34\.5:/);
assert.match(
  lockfile,
  /sha512-Ou9I5Ft9WNcCbXrU9cMgPBcCK8LiwLqcbywW3t4oDV37n1pzpuNLsYiAV8eODnjbtQlSDwZ2cUEeQz4E54Hltg==/,
);

console.log("✓ formal workspace structure is pinned");
```

- [x] **Step 2: Run the check and confirm the missing-manifest failure**

Run: `node scripts/verify-foundation-structure.mjs`

Expected: FAIL naming `.node-version` or `package.json` as missing.

- [x] **Step 3: Create the root manifest and workspace files**

Create `.node-version`:

```text
24.15.0
```

Create `pnpm-workspace.yaml`:

```yaml
packages:
  - apps/*
  - packages/*

saveExact: true
strictPeerDependencies: true
autoInstallPeers: false

allowBuilds:
  sharp: true
```

Create `package.json`:

```json
{
  "name": "wild-force",
  "private": true,
  "version": "0.0.0",
  "packageManager": "pnpm@11.20.0",
  "engines": {
    "node": "24.15.0"
  },
  "scripts": {
    "dev": "corepack pnpm --filter @wild-force/web dev",
    "format:check": "node scripts/check-format.mjs",
    "lint": "eslint . --max-warnings=0",
    "typecheck": "corepack pnpm -r --if-present typecheck",
    "test": "vitest run",
    "test:integration": "vitest run --config vitest.integration.config.ts",
    "test:e2e": "playwright test",
    "db:check": "node scripts/verify-no-database-yet.mjs",
    "build": "corepack pnpm --filter @wild-force/web build",
    "verify:structure": "node scripts/verify-foundation-structure.mjs",
    "verify:prototype": "node scripts/verify-login-prototypes.mjs && node scripts/verify-chat-prototype.mjs && node scripts/verify-project-contracts.mjs",
    "verify": "corepack pnpm format:check && corepack pnpm lint && corepack pnpm typecheck && corepack pnpm test && corepack pnpm test:integration && corepack pnpm db:check && corepack pnpm build && corepack pnpm test:e2e && corepack pnpm verify:structure && corepack pnpm verify:prototype"
  },
  "devDependencies": {
    "@playwright/test": "1.62.1",
    "@types/node": "24.13.3",
    "@types/react": "19.2.18",
    "@types/react-dom": "19.2.4",
    "eslint": "9.39.5",
    "eslint-config-next": "16.2.12",
    "typescript": "6.0.3",
    "vitest": "4.1.10"
  }
}
```

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "lib": ["DOM", "DOM.Iterable", "ES2024"],
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noEmit": true,
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "skipLibCheck": true
  }
}
```

Create `apps/web/package.json`:

```json
{
  "name": "@wild-force/web",
  "private": true,
  "version": "0.0.0",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@wild-force/contracts": "workspace:*",
    "@wild-force/ui": "workspace:*",
    "next": "16.2.12",
    "react": "19.2.8",
    "react-dom": "19.2.8",
    "zod": "4.4.3"
  },
  "devDependencies": {
    "@types/node": "24.13.3",
    "@types/react": "19.2.18",
    "@types/react-dom": "19.2.4",
    "typescript": "6.0.3"
  }
}
```

Create `packages/contracts/package.json`:

```json
{
  "name": "@wild-force/contracts",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "exports": {
    "./health": "./src/health.ts"
  },
  "dependencies": {
    "zod": "4.4.3"
  },
  "devDependencies": {
    "typescript": "6.0.3",
    "vitest": "4.1.10"
  },
  "scripts": {
    "typecheck": "tsc --noEmit"
  }
}
```

Create `packages/ui/package.json`:

```json
{
  "name": "@wild-force/ui",
  "private": true,
  "version": "0.0.0",
  "exports": {
    "./tokens.css": "./src/tokens.css"
  }
}
```

- [x] **Step 4: Add generated-output and secret ignores without deleting existing rules**

Append only missing entries to `.gitignore`:

```gitignore
node_modules/
.next/
coverage/
playwright-report/
test-results/
.env
.env.*
!.env.example
```

- [x] **Step 5: Re-verify registry evidence before installation**

Run:

```bash
npm view next@16.2.12 version engines --json
npm view typescript@6.0.3 version engines --json
npm view eslint@9.39.5 version engines --json
npm view eslint-config-next@16.2.12 version peerDependencies dependencies --json
npm view typescript-eslint@8.64.0 version peerDependencies --json
npm view @playwright/test@1.62.1 version engines --json
npm view @types/node@24.13.3 version --json
npm view @types/react@19.2.18 version --json
npm view @types/react-dom@19.2.4 version --json
```

Expected: each exact version exists; Next reports Node `>=20.9.0`, TypeScript reports Node `>=14.17`, ESLint accepts Node `>=21.1.0`, Playwright reports Node `>=20`, and `typescript-eslint@8.64.0` accepts TypeScript `<6.1.0`. If registry or peer evidence differs, stop and update the approved stack instead of silently selecting another version.

- [x] **Step 6: Resolve the project-pinned package manager and install**

Run only after network/download authorization:

```bash
corepack pnpm --version
corepack pnpm install
corepack pnpm peers check
corepack pnpm ignored-builds
corepack pnpm install --frozen-lockfile
```

Expected: the first command prints `11.20.0`; installation creates `pnpm-lock.yaml` with `autoInstallPeers: false`; peer checking exits `0`; no dependency build remains pending; the frozen reinstall exits `0` without changing the lockfile. pnpm 11 project settings live in `pnpm-workspace.yaml` when that file exists; it enables strict peer checking and authorizes only `sharp`, the Next.js image dependency observed in the lockfile. Do not duplicate these settings in a decorative `.npmrc` and do not use `approve-builds --all`.

- [x] **Step 7: Make the structural check pass**

Run:

```bash
node scripts/verify-foundation-structure.mjs
git diff --check
```

Expected: `✓ formal workspace structure is pinned` and no whitespace errors.

- [x] **Step 8: Commit the pinned workspace**

```bash
git add -- .node-version .gitignore package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json apps/web/package.json packages/contracts/package.json packages/ui/package.json scripts/verify-foundation-structure.mjs PROJECT_STATUS.md docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md scripts/verify-project-contracts.mjs
git commit -m "build: pin formal TypeScript workspace"
```

---

### Task 3: Define the typed health and runtime-configuration contracts

**Files:**
- Modify: `.gitignore`
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `scripts/verify-foundation-structure.mjs`
- Create: `packages/contracts/tsconfig.json`
- Create: `packages/contracts/src/health.ts`
- Create: `packages/contracts/src/health.test.ts`
- Create: `apps/web/src/lib/runtime-config.ts`
- Create: `apps/web/src/lib/health.ts`
- Create: `tests/integration/health-response.test.ts`
- Create: `vitest.config.ts`
- Create: `vitest.integration.config.ts`

**Interfaces:**
- Consumes: `zod@4.4.3`
- Produces: `healthResponseSchema`, `HealthResponse`, `getRuntimeConfig(env)`, `buildHealthResponse(config)`
- Test tooling consumes `@wild-force/contracts` through an explicit root `workspace:*` devDependency so integration tests exercise the public package export rather than a private path alias.

- [x] **Step 1: Configure the two Vitest test surfaces**

Add `"@wild-force/contracts": "workspace:*"` to the root `devDependencies`, update the lockfile with the project-pinned pnpm, and add this workspace edge to `scripts/verify-foundation-structure.mjs` before creating the test configs. This keeps the root integration-test package dependency explicit.

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts"],
    environment: "node",
  },
});
```

Create `vitest.integration.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.ts"],
    environment: "node",
  },
});
```

Create `packages/contracts/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "rootDir": "src"
  },
  "include": ["src/**/*.ts"]
}
```

- [x] **Step 2: Write the failing unit contract test**

Create `packages/contracts/src/health.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "./health";

describe("healthResponseSchema", () => {
  it("accepts the exact public health shape", () => {
    expect(
      healthResponseSchema.parse({
        status: "ok",
        service: "wild-force-web",
        environment: "test",
        version: "foundation",
      }),
    ).toEqual({
      status: "ok",
      service: "wild-force-web",
      environment: "test",
      version: "foundation",
    });
  });

  it("rejects unknown fields", () => {
    expect(
      healthResponseSchema.safeParse({
        status: "ok",
        service: "wild-force-web",
        environment: "test",
        version: "foundation",
        secret: "must-not-leak",
      }).success,
    ).toBe(false);
  });
});
```

- [x] **Step 3: Run the unit test and observe the missing-module failure**

Run: `corepack pnpm test`

Expected: FAIL because `packages/contracts/src/health.ts` does not exist.

- [x] **Step 4: Implement the strict public schema**

Create `packages/contracts/src/health.ts`:

```ts
import { z } from "zod";

export const healthResponseSchema = z
  .object({
    status: z.literal("ok"),
    service: z.literal("wild-force-web"),
    environment: z.enum(["development", "test", "demo", "production"]),
    version: z.string().trim().min(1),
  })
  .strict();

export type HealthResponse = z.infer<typeof healthResponseSchema>;
```

- [x] **Step 5: Run the unit test and observe it pass**

Run: `corepack pnpm test`

Expected: `2 passed` and exit `0`.

- [x] **Step 6: Write the failing runtime integration test**

Create `tests/integration/health-response.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { healthResponseSchema } from "@wild-force/contracts/health";
import { buildHealthResponse } from "../../apps/web/src/lib/health";
import { getRuntimeConfig } from "../../apps/web/src/lib/runtime-config";

describe("health response integration", () => {
  it("parses environment before creating a public response", () => {
    const config = getRuntimeConfig({ APP_ENV: "test", APP_VERSION: "foundation" });
    const response = buildHealthResponse(config);

    expect(healthResponseSchema.parse(response)).toEqual({
      status: "ok",
      service: "wild-force-web",
      environment: "test",
      version: "foundation",
    });
  });

  it("rejects an unapproved environment", () => {
    expect(() =>
      getRuntimeConfig({ APP_ENV: "preview", APP_VERSION: "foundation" }),
    ).toThrow();
  });

  it("rejects an empty application version", () => {
    expect(() =>
      getRuntimeConfig({ APP_ENV: "test", APP_VERSION: "   " }),
    ).toThrow();
  });
});
```

- [x] **Step 7: Run the integration test and observe missing implementations**

Run: `corepack pnpm test:integration`

Expected: FAIL because `runtime-config.ts` and `health.ts` do not exist. A package-resolution failure for `@wild-force/contracts/health` means the root test dependency or lockfile is stale and must be repaired before continuing.

- [x] **Step 8: Implement validated runtime configuration and response construction**

Create `apps/web/src/lib/runtime-config.ts`:

```ts
import { z } from "zod";

const runtimeConfigSchema = z.object({
  APP_ENV: z.enum(["development", "test", "demo", "production"]),
  APP_VERSION: z.string().trim().min(1),
});

export type RuntimeConfig = z.infer<typeof runtimeConfigSchema>;

export function getRuntimeConfig(env: NodeJS.ProcessEnv): RuntimeConfig {
  return runtimeConfigSchema.parse({
    APP_ENV: env.APP_ENV ?? "development",
    APP_VERSION: env.APP_VERSION ?? "local",
  });
}
```

Create `apps/web/src/lib/health.ts`:

```ts
import {
  healthResponseSchema,
  type HealthResponse,
} from "@wild-force/contracts/health";
import type { RuntimeConfig } from "./runtime-config";

export function buildHealthResponse(config: RuntimeConfig): HealthResponse {
  return healthResponseSchema.parse({
    status: "ok",
    service: "wild-force-web",
    environment: config.APP_ENV,
    version: config.APP_VERSION,
  });
}
```

- [x] **Step 9: Run both test surfaces and commit**

Run:

```bash
corepack pnpm test
corepack pnpm test:integration
```

Expected: five tests pass in total: two schema tests and three runtime integration tests.

Commit:

```bash
git add -- package.json pnpm-lock.yaml scripts/verify-foundation-structure.mjs packages/contracts apps/web/src/lib tests/integration vitest.config.ts vitest.integration.config.ts docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md
git commit -m "feat: add typed foundation health contract"
```

---

### Task 4: Add the observable Next.js diagnostic surface

**Files:**
- Modify: `package.json`
- Modify: `scripts/verify-foundation-structure.mjs`
- Modify: `docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/next-env.d.ts`
- Create: `apps/web/next.config.ts`
- Create: `apps/web/src/app/layout.tsx`
- Create: `apps/web/src/app/page.tsx`
- Create: `apps/web/src/app/globals.css`
- Create: `apps/web/src/app/api/health/route.ts`
- Create: `packages/ui/src/tokens.css`
- Create: `playwright.config.ts`
- Create: `tests/e2e/foundation.spec.ts`

**Interfaces:**
- Consumes: `buildHealthResponse`, `getRuntimeConfig`, `@wild-force/ui/tokens.css`
- Produces: `GET /`, `GET /api/health`, a browser-visible foundation status, and responsive no-overflow evidence

- [x] **Step 1: Create the browser test before the application surface**

Create `playwright.config.ts`:

```ts
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  retries: 0,
  reporter: "line",
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 5"] } },
  ],
  webServer: {
    command: "corepack pnpm --filter @wild-force/web build && corepack pnpm --filter @wild-force/web start --hostname 127.0.0.1 --port 3100",
    url: "http://127.0.0.1:3100/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      APP_ENV: "test",
      APP_VERSION: "foundation-e2e",
    },
  },
});
```

Create `tests/e2e/foundation.spec.ts`:

```ts
import { expect, test } from "@playwright/test";

test("shows an honest branded engineering foundation", async ({ page }) => {
  const browserErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(message.text());
  });
  page.on("pageerror", (error) => browserErrors.push(error.message));

  await page.goto("/");

  await expect(page.getByText("WILD FORCE", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "工程地基已就绪" })).toBeVisible();
  await expect(page.getByText("未接入真实账号、数据库或模型")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-app-environment", "test");

  const horizontalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  expect(horizontalOverflow).toBe(false);
  expect(browserErrors).toEqual([]);
});

test("returns the strict typed health response", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({
    status: "ok",
    service: "wild-force-web",
    environment: "test",
    version: "foundation-e2e",
  });
});
```

- [x] **Step 2: Install the authorized Chromium test runtime and observe failure**

Run only after browser-binary download authorization:

```bash
corepack pnpm exec playwright install chromium
corepack pnpm test:e2e
```

Expected: FAIL because the Next.js app files and routes do not exist.

- [x] **Step 3: Configure the Next.js application**

Create `apps/web/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }]
  },
  "include": ["next-env.d.ts", "src/**/*.ts", "src/**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

Create `apps/web/next-env.d.ts`:

```ts
/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./.next/types/routes.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
```

Create `apps/web/next.config.ts`:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@wild-force/contracts", "@wild-force/ui"],
};

export default nextConfig;
```

- [x] **Step 4: Add framework-neutral visual tokens**

Create `packages/ui/src/tokens.css`:

```css
:root {
  --paper: #f1f0eb;
  --paper-raised: #f8f7f3;
  --ink: #121210;
  --wolf-dark: #24231f;
  --wolf-brown: #75604d;
  --wolf-gray: #85847d;
  --line: rgb(18 18 16 / 18%);
  --line-strong: rgb(18 18 16 / 42%);
  --energy: #d9542b;
  --danger: #b54736;
  --font-brand: "Arial Narrow", "Roboto Condensed", sans-serif;
  --font-body: "Microsoft YaHei UI", "PingFang SC", sans-serif;
}
```

- [x] **Step 5: Implement the health route**

Create `apps/web/src/app/api/health/route.ts`:

```ts
import { buildHealthResponse } from "../../../lib/health";
import { getRuntimeConfig } from "../../../lib/runtime-config";

export const runtime = "nodejs";

export function GET(): Response {
  return Response.json(buildHealthResponse(getRuntimeConfig(process.env)));
}
```

- [x] **Step 6: Implement the honest diagnostic page**

Create `apps/web/src/app/layout.tsx`:

```tsx
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getRuntimeConfig } from "../lib/runtime-config";
import "./globals.css";

export const metadata: Metadata = {
  title: "Wild Force Engineering Foundation",
  description: "野性力量正式工程地基验证页",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const config = getRuntimeConfig(process.env);

  return (
    <html lang="zh-CN" data-app-environment={config.APP_ENV}>
      <body>{children}</body>
    </html>
  );
}
```

Create `apps/web/src/app/page.tsx`:

```tsx
const checks = [
  "Node.js / pnpm 版本合同",
  "Next.js Web / Route Handler",
  "Zod 运行时校验",
  "Vitest / Playwright 质量界面",
];

export default function FoundationPage() {
  return (
    <main className="foundation">
      <header className="foundation__header">
        <span className="foundation__brand">WILD FORCE</span>
        <span className="foundation__mode">ENGINEERING / 01</span>
      </header>

      <section className="foundation__content" aria-labelledby="foundation-title">
        <p className="foundation__eyebrow">VERIFY THE GROUND.</p>
        <h1 id="foundation-title">工程地基已就绪</h1>
        <p className="foundation__summary">
          这个页面只证明正式工程可安装、可构建、可校验。未接入真实账号、数据库或模型。
        </p>

        <ul className="foundation__checks" aria-label="已建立的工程界面">
          {checks.map((check, index) => (
            <li key={check}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              {check}
            </li>
          ))}
        </ul>

        <a className="foundation__health" href="/api/health">
          CHECK HEALTH <span aria-hidden="true">↗</span>
        </a>
      </section>

      <footer className="foundation__footer">
        <span>阿野 / 健身知识 Agent</span>
        <span>LOCAL FOUNDATION</span>
      </footer>
    </main>
  );
}
```

Create `apps/web/src/app/globals.css`:

```css
@import "@wild-force/ui/tokens.css";

* {
  box-sizing: border-box;
}

html,
body {
  min-height: 100%;
  margin: 0;
  background: var(--paper);
  color: var(--ink);
}

body {
  font-family: var(--font-body);
}

a {
  color: inherit;
}

.foundation {
  min-height: 100vh;
  min-height: 100svh;
  display: grid;
  grid-template-rows: auto 1fr auto;
  padding: 24px 32px;
  overflow-x: hidden;
}

.foundation__header,
.foundation__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  font-family: var(--font-brand);
  font-size: 12px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.foundation__header {
  padding-bottom: 20px;
  border-bottom: 1px solid var(--line);
}

.foundation__brand {
  font-size: 18px;
  font-weight: 700;
}

.foundation__mode,
.foundation__footer {
  color: var(--wolf-gray);
}

.foundation__content {
  width: min(100%, 880px);
  align-self: center;
  margin: clamp(40px, 8vh, 64px) auto;
}

.foundation__eyebrow {
  margin: 0 0 20px;
  color: var(--energy);
  font-family: var(--font-brand);
  font-size: 12px;
  letter-spacing: 0.18em;
}

.foundation h1 {
  max-width: 100%;
  margin: 0;
  font-size: clamp(52px, 8vw, 104px);
  font-weight: 600;
  letter-spacing: -0.06em;
  line-height: 0.98;
}

.foundation__summary {
  max-width: 640px;
  margin: 32px 0 48px;
  color: var(--wolf-dark);
  font-size: 17px;
  line-height: 1.8;
}

.foundation__checks {
  padding: 0;
  margin: 0;
  list-style: none;
  border-top: 1px solid var(--line-strong);
}

.foundation__checks li {
  display: grid;
  grid-template-columns: 48px 1fr;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid var(--line);
}

.foundation__checks span {
  color: var(--energy);
  font-family: var(--font-brand);
  font-size: 12px;
  letter-spacing: 0.12em;
}

.foundation__health {
  display: inline-flex;
  align-items: center;
  gap: 24px;
  margin-top: 32px;
  padding: 13px 22px;
  border: 1px solid var(--ink);
  border-radius: 999px;
  font-family: var(--font-brand);
  font-size: 12px;
  letter-spacing: 0.14em;
  text-decoration: none;
}

.foundation__health:focus-visible {
  outline: 2px solid var(--ink);
  outline-offset: 3px;
  box-shadow: 4px 4px 0 var(--energy);
}

.foundation__footer {
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

@media (max-width: 760px) {
  .foundation {
    padding: 18px;
  }

  .foundation__content {
    margin: 48px auto;
  }

  .foundation__header,
  .foundation__footer {
    align-items: flex-start;
    font-size: 10px;
  }

  .foundation h1 {
    font-size: clamp(40px, 12vw, 60px);
  }

  .foundation__summary {
    margin: 24px 0 36px;
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
  }
}
```

- [x] **Step 7: Run browser, type and build evidence**

Run:

```bash
corepack pnpm test:e2e
corepack pnpm typecheck
corepack pnpm build
```

Expected: desktop and mobile projects each pass both Playwright tests; type-check and production build exit `0`. Root scripts that invoke pnpm recursively must call `corepack pnpm`, not a bare user-level `pnpm`, so the nested command cannot drift from `packageManager`.

- [x] **Step 8: Commit the observable vertical slice**

```bash
git add -- .gitignore package.json scripts/verify-foundation-structure.mjs docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md apps/web packages/ui/src playwright.config.ts tests/e2e
git commit -m "feat: add branded foundation health surface"
```

---

### Task 5: Encode lint, formatting, scope and aggregate quality gates

**Files:**
- Create: `eslint.config.mjs`
- Create: `scripts/check-format.mjs`
- Create: `scripts/verify-no-database-yet.mjs`
- Modify: `scripts/verify-foundation-structure.mjs`
- Modify: `docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md`
- Test: root `package.json` commands

**Interfaces:**
- Consumes: current workspace files and approved dependency direction
- Produces: `format:check`, `lint`, `db:check`, `verify:structure`, and aggregate `verify` failure surfaces

**Observed implementation refinement (2026-08-04):** The first ESLint run proved that root-only `.next/**` ignores do not exclude `apps/web/.next`; the implemented config therefore uses nested generated-directory ignores and declares `apps/web/` as the Next.js root. Independent review also found that the draft format, database and import checks were closed-world. The implemented gates scan root contracts plus source/scripts, inspect every workspace manifest and the lockfile for the approved forbidden database/queue packages, and inspect all formal source module specifiers rather than a fixed file list. These refinements keep the same foundation-slice boundary while preventing generated-code false positives and future-source false negatives.

- [x] **Step 1: Run the declared commands and observe missing-gate failures**

Run:

```bash
corepack pnpm format:check
corepack pnpm lint
corepack pnpm db:check
```

Expected: FAIL because the formatting script, ESLint config and database-scope script are not yet present.

- [x] **Step 2: Add the flat ESLint configuration**

Create `eslint.config.mjs`:

```js
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([
    ".next/**",
    ".superpowers/**",
    "artifacts/**",
    "coverage/**",
    "docs/**",
    "node_modules/**",
    "playwright-report/**",
    "prototypes/**",
    "scripts/**",
    "test-results/**",
  ]),
]);
```

- [x] **Step 3: Add a deterministic whitespace and newline check**

Create `scripts/check-format.mjs`:

```js
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const roots = ["apps", "packages", "tests"];
const rootFiles = [
  "AGENTS.md",
  "ARCHITECTURE.md",
  "eslint.config.mjs",
  "package.json",
  "playwright.config.ts",
  "pnpm-workspace.yaml",
  "tsconfig.base.json",
  "vitest.config.ts",
  "vitest.integration.config.ts",
];
const extensions = new Set([".css", ".json", ".md", ".ts", ".tsx", ".yaml"]);

async function collect(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collect(entryPath)));
    else if (extensions.has(path.extname(entry.name))) files.push(entryPath);
  }

  return files;
}

const files = [...rootFiles];
for (const root of roots) files.push(...(await collect(root)));

for (const file of files) {
  const source = await readFile(file, "utf8");
  assert.match(source, /\r?\n$/, `${file} must end with a newline`);
  source.split(/\r?\n/).forEach((line, index) => {
    assert.doesNotMatch(line, /[ \t]+$/, `${file}:${index + 1} has trailing whitespace`);
  });
}

console.log(`✓ checked formatting boundaries for ${files.length} files`);
```

- [x] **Step 4: Add the explicit no-database-yet gate**

Create `scripts/verify-no-database-yet.mjs`:

```js
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

let databasePackageExists = true;
try {
  await access("packages/db");
} catch {
  databasePackageExists = false;
}
assert.equal(databasePackageExists, false, "packages/db must not exist in the foundation slice");

const lockfile = await readFile("pnpm-lock.yaml", "utf8");
for (const forbidden of ["drizzle-orm", "pg-boss", "pgvector", "pg@"] ) {
  assert.equal(lockfile.includes(forbidden), false, `${forbidden} is outside the foundation slice`);
}

console.log("✓ database and queue dependencies are absent from the foundation slice");
```

- [x] **Step 5: Enforce package direction and forbidden prototype imports**

Insert the following assertions immediately before the existing success `console.log` in `scripts/verify-foundation-structure.mjs`:

```js
const sourceFiles = [
  "apps/web/src/app/layout.tsx",
  "apps/web/src/app/page.tsx",
  "apps/web/src/app/api/health/route.ts",
  "apps/web/src/lib/health.ts",
  "apps/web/src/lib/runtime-config.ts",
  "packages/contracts/src/health.ts",
];

for (const path of sourceFiles) {
  const source = await readFile(path, "utf8");
  assert.doesNotMatch(source, /prototypes\//, `${path} must not import prototypes`);
}

const contractSource = await readFile("packages/contracts/src/health.ts", "utf8");
assert.doesNotMatch(contractSource, /apps\/|next(?:\/|\")/, "contracts must not depend on the web app or Next.js");
```

- [x] **Step 6: Run every local gate**

Run:

```bash
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm db:check
corepack pnpm build
corepack pnpm test:e2e
corepack pnpm verify:structure
corepack pnpm verify:prototype
```

Expected: every command exits `0`. Fix the responsible file; do not weaken or skip a failing gate.

- [x] **Step 7: Commit the encoded quality gates**

```bash
git add -- eslint.config.mjs scripts/check-format.mjs scripts/verify-no-database-yet.mjs scripts/verify-foundation-structure.mjs docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md
git commit -m "test: encode formal foundation gates"
```

---

### Task 6: Record observed evidence and close only the foundation slice

**Files:**
- Create: `docs/qa/2026-08-04-engineering-foundation-acceptance.md`
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Test: all declared quality commands

**Interfaces:**
- Consumes: observed command output, Git diff, built application and browser behavior
- Produces: durable evidence that the foundation slice is implemented and regression-checked; does not claim release readiness or deployment

- [x] **Step 1: Run the aggregate gate unchanged**

Run:

```bash
corepack pnpm verify
git diff --check
git status --short
```

Expected: `pnpm verify` and `git diff --check` exit `0`; status contains only Task 6 documentation changes.

- [x] **Step 2: Re-observe the production browser surface**

Run:

```bash
corepack pnpm test:e2e --project=desktop-chromium
corepack pnpm test:e2e --project=mobile-chromium
```

Expected: each command reports exactly two tests for its selected project. Playwright builds and starts the production Next.js server for each project, then observes `/` and `/api/health`. The diagnostic page explicitly denies real product capability; the health response matches the strict schema; no console error or horizontal overflow appears at desktop and mobile widths. Do not insert an extra standalone `--`: pnpm would pass it through and Playwright would run both configured projects, which does not prove project-specific selection.

- [x] **Step 3: Write the acceptance record with observed results only**

Create `docs/qa/2026-08-04-engineering-foundation-acceptance.md`:

````markdown
# Wild Force Engineering Foundation Acceptance

## Scope

This evidence covers only the pinned pnpm workspace, typed runtime configuration, health contract, branded diagnostic page and local quality gates. It does not prove authentication, persistence, knowledge retrieval, model calls, production readiness or deployment.

## Observed commands

The following commands were run on 2026-08-04 and exited 0:

```text
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm db:check
corepack pnpm build
corepack pnpm test:e2e
corepack pnpm test:e2e --project=desktop-chromium
corepack pnpm test:e2e --project=mobile-chromium
corepack pnpm verify:structure
corepack pnpm verify:prototype
corepack pnpm verify
node scripts/verify-project-contracts.mjs
git diff --check
```

Observed automated-test counts must also be recorded: 2 unit tests, 3 integration tests, 4 aggregate Playwright tests, and 2 tests in each focused desktop/mobile Playwright project.

## Browser evidence

- `/` displayed `WILD FORCE` and `工程地基已就绪`.
- The page explicitly stated that no real account, database or model is connected.
- `/api/health` returned `status=ok`, `service=wild-force-web`, the validated environment and non-empty application version.
- Desktop Chromium and mobile Chromium had no page-level horizontal overflow or browser error.

## Delivery state

The engineering foundation is implemented, focused checks passed and regression checks passed. The project is not release-ready and is not deployed. Authentication, database, chat, knowledge retrieval, model orchestration, provider credentials, domain, ICP filing, production resources and unresolved production asset authorization remain No-Go.
````

If any listed command did not actually run or did not exit `0`, omit the claim and keep the slice unproved instead of copying the expected text.

- [x] **Step 4: Update current project status without overstating completion**

Add this current-state summary to `PROJECT_STATUS.md` after all evidence passes:

```markdown
## 正式工程地基

已建立 Node.js `24.15.0` / pnpm `11.20.0` 单仓、Next.js Web 外壳、Zod 健康合同、Design Token、Vitest/Playwright 和聚合质量门槛。此状态只表示工程地基已实现并通过本地回归，不表示真实认证、数据库、知识库、模型、发布或部署已完成。
```

- [x] **Step 5: Re-run documentation and aggregate gates**

Run:

```bash
node scripts/verify-project-contracts.mjs
corepack pnpm verify
git diff --check
```

Expected: every command exits `0` after the status and evidence update.

- [x] **Step 6: Commit the acceptance evidence**

```bash
git add -- ARCHITECTURE.md PROJECT_STATUS.md docs/qa/2026-08-04-engineering-foundation-acceptance.md docs/superpowers/plans/2026-08-04-wild-force-engineering-foundation.md scripts/verify-project-contracts.mjs
git commit -m "docs: record engineering foundation evidence"
```

- [ ] **Step 7: Review the final range and report the honest state**

Run:

```bash
git log --oneline --decorate -6
git diff 6779622..HEAD --stat
git status --short
```

Expected: commits are separated by baseline, contracts, workspace, health contract, browser surface, quality gates and evidence; the worktree is clean. Report `implemented`, `focused checks passed` and `regression passed` only. Keep `release-ready` and `deployed` false.
