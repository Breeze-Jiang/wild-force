# Wild Force Architecture Contract

## Responsibility

This document records approved modules, public interfaces, dependency direction and critical flows for the formal application. `PROJECT_STATUS.md` distinguishes approved architecture from observed implementation. Update this document when a module, public interface, stored schema, on-wire schema or critical data flow changes.

Product behavior belongs to `PRD.md`; visual behavior belongs to `DESIGN.md`; approved technology and deployment choices belong to `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`; current implementation evidence belongs to `PROJECT_STATUS.md`.

## Current slice

The implemented formal-shell slice contains the branded `/` entry, complete local simulated `/login`, identity-aware `/chat` welcome shell and the retained strict `/api/health` endpoint. It contains no real authentication, persistent data, queue, knowledge retrieval, model call, object storage, external provider or production deployment.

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

- `apps/web`: Next.js pages and Node.js Route Handlers. It owns runtime environment parsing, the formal browser shell and the health HTTP surface.
- `packages/contracts`: Zod on-wire schemas and inferred TypeScript types. It does not import Next.js or application modules.
- `packages/ui`: framework-neutral CSS Design Tokens for the approved visual baseline. It does not import application, data or external-service code.

`apps/web` may import `contracts` and `ui`. Neither package may import `apps/web`. Formal runtime code may not import `prototypes/`.

## Formal shell modules

- `apps/web/src/app/(portal)`: server route group for `/` and `/login`; its layout owns one persistent `PortalShell`.
- `apps/web/src/features/formal-shell/contracts.ts`: pure identity normalization and local simulated-auth validation.
- `PortalShell` / `WolfStage`: static-first portal scene; releases listeners, animation frames, textures and WebGL context when the route group unmounts.
- `LoginExperience`: React-memory-only demonstration form; no network or browser persistence.
- `apps/web/src/app/chat/page.tsx`: server normalization of the untrusted identity query.
- `ChatWelcome` / `ChatSidebar`: welcome-only composer and accessible desktop/mobile navigation; no answer generation.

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

export type IdentityMode = 'guest' | 'account';
export function parseIdentityMode(
  value: string | string[] | undefined,
): IdentityMode;
export function validateMockAuth(input: MockAuthInput): MockAuthResult;
export function selectWolfMode(
  capabilities: WolfCapabilities,
): 'static' | 'enhanced';
export function createWolfRenderer(
  options: WolfRendererOptions,
): WolfRendererHandle;
```

`GET /api/health` runs on the Node.js runtime and returns exactly `HealthResponse`. Unknown fields are rejected by the strict schema. Invalid runtime configuration prevents the handler from reporting a healthy state.

The `identity` query is demonstration presentation state, not authentication or authorization. Missing, array or invalid values normalize to `guest` on the server boundary.

## Formal shell and health flow

```text
GET / -> static brand and wolf -> optional WebGL enhancement -> OPEN
GET /login -> local React validation -> /chat?identity=account
Guest action -> /chat?identity=guest
GET /chat -> server identity normalization -> welcome-only chat shell
Leaving (portal) -> cancel frame/listeners -> delete WebGL resources -> lose context
Health caller -> GET /api/health -> parse server environment -> build typed response -> JSON
```

## Persistent and external state

No database, queue, account, user content, model or provider adapter is created in this slice. `db:check` mechanically verifies that this boundary remains true. Each later subsystem requires its own approved schema and failure contract before implementation.

`LoginExperience` keeps identifiers and secrets in React memory only; the formal shell does not write Cookie, Local Storage, Session Storage, IndexedDB or Cache Storage and does not call an external provider.

## Failure behavior

- Invalid `APP_ENV` or empty `APP_VERSION`: health construction fails validation and cannot return a false `ok` result.
- Missing, array or invalid `identity`: `/chat` renders the guest state instead of granting account presentation state.
- Invalid local simulated login: field-level errors render and focus the first invalid control; no navigation or network call occurs.
- Empty chat submission: an inline error is shown and the composer regains focus. Non-empty submission shows `问答服务将在下一切片接入` and creates no answer.
- Reduced motion, mobile capability or WebGL initialization/texture failure: the static wolf remains usable and navigation continues.
- Leaving the portal route group: active renderer work is cancelled and its WebGL resources and context are released before chat renders.
- Missing app code, invalid imports or incompatible dependencies: type-check or build fails.
- External requests, browser persistence, browser errors, missing keyboard behavior or horizontal overflow at any approved viewport: Playwright fails.
- Presence of database packages in this slice: `db:check` fails.
- Missing root contracts or forbidden prototype imports: the structural verification fails.

## Executable quality gates

`corepack pnpm verify` is the aggregate local gate. It runs formatting boundaries, ESLint, workspace type-checking, unit and integration tests, the no-database boundary, the production Next.js build, desktop/mobile Playwright checks, repository structure checks and the retained prototype/contract checks. Generated Next.js output is excluded from lint and formatting inputs; formal source, workspace manifests and the lockfile remain in scope for their owning checks.
