# Wild Force Architecture Contract

## Responsibility

This document records approved modules, public interfaces, dependency direction and critical flows for the formal application. `PROJECT_STATUS.md` distinguishes approved architecture from observed implementation. Update this document when a module, public interface, stored schema, on-wire schema or critical data flow changes.

Product behavior belongs to `PRD.md`; visual behavior belongs to `DESIGN.md`; approved technology and deployment choices belong to `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`; current implementation evidence belongs to `PROJECT_STATUS.md`.

## Current slice

The implemented engineering-foundation slice contains no persistent data, authentication, queue, model call, search, object storage or production deployment. Its evidence covers only the workspace, typed runtime configuration, health contract, branded diagnostic page and quality gates.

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

The following interfaces are implemented and executable in the pinned workspace:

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

## Executable quality gates

`corepack pnpm verify` is the aggregate local gate. It runs formatting boundaries, ESLint, workspace type-checking, unit and integration tests, the no-database boundary, the production Next.js build, desktop/mobile Playwright checks, repository structure checks and the retained prototype/contract checks. Generated Next.js output is excluded from lint and formatting inputs; formal source, workspace manifests and the lockfile remain in scope for their owning checks.
