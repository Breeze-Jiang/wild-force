# Wild Force Architecture Contract

## Responsibility

This document records approved modules, public interfaces, dependency direction and critical flows for the formal application. `PROJECT_STATUS.md` distinguishes approved architecture from observed implementation. Update this document when a module, public interface, stored schema, on-wire schema or critical data flow changes.

Product behavior belongs to `PRD.md`; visual behavior belongs to `DESIGN.md`; approved technology and deployment choices belong to `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`; current implementation evidence belongs to `PROJECT_STATUS.md`.

## Current slice

The implemented formal application contains the branded `/` entry, complete local simulated `/login`, identity-aware `/chat` shell, one deterministic ordinary-answer demonstration, a low-noise `/knowledge` search page, the retained strict `/api/health` endpoint and a read-only `/api/knowledge/search` endpoint. A separate repository-local knowledge subsystem now provides strict candidate contracts, publication gates, immutable fingerprinted snapshots, deterministic retrieval and controlled development commands. The knowledge page requests only the same-origin route after explicit submission and keeps query, filters and results in React memory. The route reads only the active published snapshot; `APP_ENV=test` selects an explicitly synthetic fixture. The repository does not yet contain the required real corpus or an active production snapshot, and the chat demonstration does not consume the knowledge route. There is still no real authentication, database, queue, model call, object storage, external provider or production deployment.

## Modules

```text
apps/web
  -> packages/contracts
  -> packages/ui

scripts/knowledge-*.mjs
  -> packages/knowledge
  -> packages/contracts

packages/knowledge
  -> packages/contracts

packages/contracts
  -> zod

packages/ui
  -> no runtime package dependency
```

- `apps/web`: Next.js pages and Node.js Route Handlers. It owns runtime environment parsing, the formal browser shell, health HTTP surface and read-only knowledge search HTTP adapter.
- `packages/contracts`: Zod on-wire schemas and inferred TypeScript types. It does not import Next.js or application modules.
- `packages/knowledge`: framework-neutral candidate loading, graph/publication validation, immutable snapshot publication, fingerprint verification and deterministic search. It imports only the contracts package and Node.js standard library.
- `packages/ui`: framework-neutral CSS Design Tokens for the approved visual baseline. It does not import application, data or external-service code.
- `scripts/knowledge-*.mjs`: local development-only import, validation, review-report, publication, availability and creator-deficit commands. They enforce fixed arguments and repository-contained real paths; they are not public Route Handlers.

`apps/web` may import `contracts` and `ui`. Neither package may import `apps/web`. Formal runtime code may not import `prototypes/`.

## Formal shell modules

- `apps/web/src/app/(portal)`: server route group for `/` and `/login`; its layout owns one persistent `PortalShell`.
- `apps/web/src/features/formal-shell/contracts.ts`: pure identity normalization and local simulated-auth validation.
- `PortalShell` / `WolfStage`: static-first portal scene; releases listeners, animation frames, textures and WebGL context when the route group unmounts.
- `LoginExperience`: React-memory-only demonstration form; no network or browser persistence.
- `apps/web/src/app/chat/page.tsx`: server normalization of the untrusted identity query.
- `ChatWelcome` / `ChatSidebar`: high-level identity, navigation, new-conversation and demonstration-request orchestration.
- `ChatComposer` / `ChatTranscript`: exact-question eligibility, send/stop controls and the editing-style progressive answer reading column.
- `AnswerSources` / `AnswerActions`: two static source disclosures, Clipboard interaction and page-memory-only feedback.
- `demo-answer-reducer.ts` / `demo-ndjson-parser.ts`: strict `idle / generating / stopped / failed / complete` state transitions and defensive NDJSON framing, schema and sequence validation.
- `use-demo-answer.ts`: exactly one active `AbortController`, monotonically increasing request generation, explicit stop/retry/reset and unmount cleanup.
- `apps/web/src/app/api/chat/demo/route.ts`: same-origin Node.js deterministic NDJSON demonstration; it never calls a model, knowledge store, database, source site or external provider.
- `apps/web/src/app/knowledge/page.tsx`: server-rendered knowledge desk shell and navigation entry points.
- `KnowledgeSearch`: React-memory-only query, filters, cancellation generation and strict same-origin response parsing; it never searches automatically or writes browser persistence.
- `KnowledgeResult`: text-only rendering of the three search outcomes, localized contract labels, auditable source disclosure and user-triggered safe external links.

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

export const DEMO_CHAT_QUESTION: '新手一周练几次力量训练合适？';
export const DEMO_ANSWER_ID: 'training-frequency-v1';
export const demoChatRequestSchema: z.ZodType<{
  question: string;
  scenario: 'success' | 'failure';
}>;
export const demoChatEventSchema: z.ZodType<DemoChatEvent>;
```

`GET /api/health` runs on the Node.js runtime and returns exactly `HealthResponse`. Unknown fields are rejected by the strict schema. Invalid runtime configuration prevents the handler from reporting a healthy state.

The `identity` query is demonstration presentation state, not authentication or authorization. Missing, array or invalid values normalize to `guest` on the server boundary.

`@wild-force/contracts/demo-chat` is the only on-wire source for the strict request, error, answer-block, source and event contracts. `POST /api/chat/demo` accepts JSON only, returns `400` for malformed requests, `422` for well-formed unsupported questions and otherwise streams non-cacheable `application/x-ndjson; charset=utf-8`. The five event variants are `answer-start`, `answer-block`, `answer-sources`, `answer-complete` and `answer-error`; success contains block indexes `0 / 1 / 2`, then exactly two sources, then completion. The controlled failure contains start, block `0` and error only.

`@wild-force/contracts/knowledge` is the stored-object and future search-wire source for `CreatorRecord`, `SourceRecord`, `ContentItem`, `KnowledgeClaim`, `EvidenceRelation`, `ActionDemo`, append-only `ReviewRecord`, candidate bundles, immutable snapshots and deterministic search outcomes. `@wild-force/knowledge` exposes strict loading, publication validation, published-snapshot validation, atomic publication and deterministic retrieval. A published manifest fingerprints both runtime records and the successful pre-projection validation summary, preserving the 25-source, 20-candidate/10-published-per-creator, 13-topic and 7-movement audit evidence without exposing candidate records at runtime.

`POST /api/knowledge/search` runs on the Node.js runtime, accepts only strict `application/json` `KnowledgeSearchRequest` bodies and always returns `Cache-Control: no-store`. It delegates snapshot loading to `loadActiveSnapshot` and ranking to `searchKnowledge`; it does not read candidate files or contact external sites. Invalid input returns `400 INVALID_REQUEST`, a missing active snapshot returns `503 KNOWLEDGE_NOT_PUBLISHED`, and an invalid snapshot returns `500 KNOWLEDGE_SNAPSHOT_INVALID` without exposing paths or validation details.

The route resolves the monorepo root by walking upward to `pnpm-workspace.yaml`, so filtered `pnpm` starts from `apps/web` and repository-root integration tests select the same content roots. Next.js output tracing is rooted at the monorepo and narrowly includes that marker plus the production snapshot directory, or the synthetic fixture only when `APP_ENV=test`.

## Formal shell and health flow

```text
GET / -> static brand and wolf -> optional WebGL enhancement -> OPEN
GET /login -> local React validation -> /chat?identity=account
Guest action -> /chat?identity=guest
GET /chat -> server identity/failure-demo normalization -> welcome or local demonstration transcript
GET /knowledge -> idle knowledge desk -> explicit submit -> same-origin read-only search -> matched / insufficient / medical boundary
Supported question -> POST /api/chat/demo -> start -> 3 blocks -> 2 static sources -> complete
Controlled failure -> start -> block 0 -> error -> manual retry replaces assistant attempt
Stop/new chat/unmount -> abort active request -> reject stale-generation events
Leaving (portal) -> cancel frame/listeners -> delete WebGL resources -> lose context
Health caller -> GET /api/health -> parse server environment -> build typed response -> JSON
Controlled JSON import -> strict parse -> merge existing candidate bundles/reviews -> graph validation -> temporary candidate -> atomic rename -> append review JSONL
Candidate validation -> deterministic errors/counts -> No-Go or publish command -> immutable version snapshot -> fingerprint re-read -> atomic active pointer
Published validation -> active snapshot parse/fingerprint -> runtime graph checks + fingerprinted pre-publication counts -> JSON audit
Explicit URL list -> one request per URL -> stop on timeout, 401/403/429, login or captcha boundary -> local JSON status
POST /api/knowledge/search -> strict request -> active published snapshot -> deterministic search -> strict no-store response
```

## Persistent and external state

No database, queue, account, model or provider adapter is created in this slice. `db:check` mechanically verifies that boundary. The knowledge subsystem persists only explicitly imported repository JSON/JSONL and immutable local snapshots; the required real source/creator corpus and active snapshot have not yet been created. The route integration fixture under `tests/fixtures/knowledge/published` is synthetic test data and is selected only when `APP_ENV=test`. The supported chat question, streamed blocks, source disclosure, vote and optional feedback still live only in React page memory; its two source records are application fixtures and are not retrieved through the knowledge subsystem.

`LoginExperience` keeps identifiers and secrets in React memory only; the formal shell, answer demonstration and knowledge page do not write Cookie, Local Storage, Session Storage, IndexedDB or Cache Storage. The only automatic answer request is same-origin `/api/chat/demo`; the knowledge page calls same-origin `/api/knowledge/search` only after explicit submission. Source and creator sites open only after an explicit user click with safe new-tab attributes.

## Failure behavior

- Invalid `APP_ENV` or empty `APP_VERSION`: health construction fails validation and cannot return a false `ok` result.
- Missing, array or invalid `identity`: `/chat` renders the guest state instead of granting account presentation state.
- Invalid local simulated login: field-level errors render and focus the first invalid control; no navigation or network call occurs.
- Empty chat submission: an inline error is shown and the composer regains focus. Any non-empty question except the one approved demonstration question remains on the welcome view, shows the exact scope notice and creates no question or answer node.
- Invalid content type, malformed JSON or an invalid request shape returns `400`; a supported request shape with another question returns `422` without exposing the answer fixture.
- Invalid NDJSON framing, schema, event order, answer identity, event count, line size or premature EOF retains accepted blocks, enters `failed` and offers manual retry.
- Explicit stop retains accepted blocks without sources or completed-answer actions. Retry preserves exactly one user question, replaces the assistant attempt and rejects events from an older request generation.
- Controlled `demo=failure` is consumed once per conversation and becomes available again only after `新建对话`; the failed attempt ends after the first block and never exposes sources.
- Clipboard denial leaves the completed answer intact and provides manual-copy guidance. Votes and feedback remain in page memory, and empty feedback focuses the first required reason.
- Reduced motion, mobile capability or WebGL initialization/texture failure: the static wolf remains usable and navigation continues.
- Leaving the portal route group: active renderer work is cancelled and its WebGL resources and context are released before chat renders.
- Missing app code, invalid imports or incompatible dependencies: type-check or build fails.
- External requests, browser persistence, browser errors, missing keyboard behavior or horizontal overflow at any approved viewport: Playwright fails.
- Presence of database packages in this slice: `db:check` fails.
- Unknown knowledge-command flags or repository-external real paths: the command exits `2` before reading or writing content.
- Invalid candidate schema, dangling/duplicate references or malformed review JSONL: import/validation exits `1`; no snapshot is selected.
- Publication threshold, review, creator-admission, evidence, topic or movement failure: publication exits `1` and preserves the prior active pointer.
- Published snapshot schema, manifest-summary or fingerprint mismatch: active loading/validation fails closed.
- Availability timeout, 401/403/429, login/captcha interstitial or unavailable page: the URL is recorded once without retry or bypass; any non-available result leaves the command No-Go.
- Missing root contracts or forbidden prototype imports: the structural verification fails.
- A missing workspace marker, missing activity pointer or invalid knowledge trace fails closed with the stable knowledge error contract; no filesystem path or validation detail reaches the browser.
- A newer knowledge search aborts the prior request; unmount aborts the active request, and stale generations cannot replace the current result.

## Executable quality gates

`corepack pnpm verify` is the aggregate local gate. It runs formatting boundaries, ESLint, workspace type-checking, unit and integration tests, the no-database boundary, the production Next.js build, desktop/mobile Playwright checks, repository structure checks and the retained prototype/contract checks. Generated Next.js output is excluded from lint and formatting inputs; formal source, workspace manifests and the lockfile remain in scope for their owning checks.
