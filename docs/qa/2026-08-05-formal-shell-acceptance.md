# Wild Force Formal Shell Acceptance

## Scope

- Date: 2026-08-05 (Asia/Shanghai)
- Accepted implementation commit: `5673f7e0a5e31d0d6edaf9c7592e2520b3c2471a`
- Routes: `/`, `/login`, `/chat?identity=guest|account`, retained `/api/health`
- Surface: local formal page shell only. It contains no real authentication, database persistence, ordinary question answering, knowledge retrieval, model orchestration, external provider or production deployment.

## Executable gates

| Command | Exit | Observed result |
| --- | ---: | --- |
| `corepack pnpm format:check` | 0 | Formatting boundaries passed for 59 files. |
| `corepack pnpm lint` | 0 | ESLint completed with zero warnings. |
| `corepack pnpm typecheck` | 0 | Contracts and Web TypeScript checks passed. |
| `corepack pnpm test` | 0 | 1 file, 2 tests passed. |
| `corepack pnpm test:integration` | 0 | 3 files, 17 tests passed. |
| `corepack pnpm db:check` | 0 | Database and queue dependencies remain absent. |
| `corepack pnpm build` | 0 | Next.js production build compiled; `/`, `/login`, `/chat` and `/api/health` were emitted. |
| `corepack pnpm test:e2e` | 0 | 48 project/test executions: 44 passed, 4 viewport-condition skips. |
| `corepack pnpm verify:structure` | 0 | Formal workspace structure remained pinned. |
| `corepack pnpm verify:prototype` | 0 | Login/chat prototype, root contracts and formal-shell migration boundaries passed. |
| `corepack pnpm verify` | 0 | Aggregate gate repeated all checks; E2E reported 44 passed and 4 conditional skips. |
| `git diff --check` | 0 | No whitespace error; Windows line-ending conversion warnings only. |

Additional focused observations after review fixes:

- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=mobile-390 --grep "mobile conversation drawer"`: exit 0, 1/1 passed.
- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "local, ephemeral"`: exit 0, 4/4 viewport projects passed.

## Four-viewport browser acceptance

| Project | Viewport | Observed result |
| --- | --- | --- |
| `desktop-1440` | 1440×1000 | Routes, desktop 272px ↔ 72px sidebar, enhanced/static wolf behavior and all negative boundaries passed. |
| `desktop-1024` | 1024×1000 | Routes, desktop sidebar, layout width and all negative boundaries passed. |
| `desktop-short-720` | 720×500 | Short single-column layout, 288px drawer, static wolf fallback and all negative boundaries passed. |
| `mobile-390` | 390×844 | Mobile drawer, focus containment/restoration, static wolf fallback and all negative boundaries passed. |

The four conditional skips are intentional: the desktop-sidebar test skips the two viewports at 760px or below, and the mobile-drawer test skips the two viewports above 760px.

## Observed boundaries

- Local-only requests: listeners were attached before the first navigation; no request origin outside `http://127.0.0.1:3100` was observed across all formal routes, guest/account submissions and local simulated login.
- Empty browser persistence: Cookies, Local Storage, Session Storage, IndexedDB database enumeration and Cache Storage keys were empty. Enumeration being unavailable or throwing is a test failure rather than an empty result.
- Browser health: no `console.error` or uncaught `pageerror` was observed after the final navigation reached network idle.
- Overflow: document scroll width did not exceed client width on `/`, `/login`, guest chat or account chat at any approved viewport.
- Honest chat boundary: recommendation submission displayed `问答服务将在下一切片接入`; no `[data-answer]` node was created.
- Reduced motion and WebGL failure: the static wolf remained visible and navigation to login remained operable.
- Renderer cleanup: leaving the portal removed the wolf nodes; when WebGL was available, the retained canvas handle reported a lost context.
- Keyboard and drawer: the mobile drawer focused its close control, contained reverse-tab focus, closed through Escape, close control and the visible backdrop region, and restored focus to the `会话` trigger.

## Diagnostic incident

The first full E2E attempt ended before tests started with Windows `EBUSY` while Next.js tried to replace an old `.next` source-map file. A read-only process/port check found no project Node process or relevant listener. A standalone production build then exited 0 without deleting the build directory, and subsequent complete E2E runs exited 0. This was treated as a transient local file lock, not as passing product evidence from the failed attempt.

## Checks not run

- Native browser zoom at exactly 200%; the 720×500 viewport is only an equivalent CSS-layout check.
- A real touch device with mobile browser chrome, notch safe area and software keyboard.
- Additional screenshot-based visual approval for the formal Next.js shell; automated browser behavior does not replace product-owner visual review.
- Any external authentication, SMS, email, database, knowledge source, model, cloud, domain, ICP or production deployment check, because those systems are absent from this slice.

## Remaining risks and delivery state

- Static wolf and WebGL enhancement behavior is verified in bundled Chromium, but GPU/driver behavior varies across real devices.
- The local simulated identity query is presentation state, not authorization; it must not be extended into a production security boundary.
- Ordinary answers, citations, feedback upload and account history remain absent, so this slice is not a usable fitness Agent backend.
- The formal page shell is implemented and regression-verified. The project is not release-ready and is not deployed.
