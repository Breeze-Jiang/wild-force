# Wild Force Formal Shell Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first formal Wild Force browser flow from `/` through local simulated access at `/login` to the identity-aware chat welcome shell at `/chat`, without adding real authentication, persistence, question answering, external requests or deployment.

**Architecture:** Keep the root Next.js layout and metadata server-owned. Place `/` and `/login` in a shared `(portal)` route group whose client `PortalShell` owns exactly one progressively enhanced `WolfStage`; keep `/chat` outside that group so leaving the portal releases the renderer. Put pure identity and simulated-auth contracts in `apps/web/src/features/formal-shell`, keep interactive UI in focused Client Components, and leave `packages/ui` as framework-neutral Design Tokens only.

**Tech Stack:** Node.js `24.15.0`, pnpm `11.20.0`, Next.js `16.2.12`, React `19.2.8`, TypeScript `6.0.3`, CSS Modules, browser WebGL 1, Vitest `4.1.10`, Playwright `1.62.1`.

## Global Constraints

- The approved design source is `docs/superpowers/specs/2026-08-05-wild-force-formal-shell-migration-design.md`.
- Formal runtime code must not import or read from `prototypes/`; only the four approved wolf image/depth assets may be copied into `apps/web/public/brand`.
- Do not add dependencies, an iframe, the original bundled React/Three/Vite runtime, remote fonts or remote media.
- `/` and `/login` share one `WolfStage`; `/chat` contains no wolf image, canvas, WebGL context or continuous scan animation.
- Authentication is a local demonstration only. It must not call `fetch`, XHR, WebSocket, Better Auth or any provider.
- Login inputs remain only in React memory. Do not write Cookie, Local Storage, Session Storage, IndexedDB or Cache Storage.
- The demonstration code is `246810`; the approved email is `demo@wildforce.local`; the approved phone is `13800138000`; passwords require at least 6 characters.
- Successful simulated access navigates to `/chat?identity=account`; guest access navigates to `/chat?identity=guest`; missing, array or invalid identity values normalize to `guest`.
- The chat welcome page never creates an answer. Non-empty submission shows `问答服务将在下一切片接入`; empty submission reports an inline error and focuses the composer.
- Preserve `GET /api/health`, the root server layout, the Node.js runtime contract and every existing aggregate quality gate.
- Verify `1440×1000`, `1024×1000`, `720×500` and `390×844`; no viewport may have page-level horizontal overflow.
- Desktop sidebar width changes only between `272px` and `72px`. At `760px` and below, use a `288px` modal drawer with Escape, backdrop, focus containment and focus restoration.
- Reduced-motion and WebGL failure keep every route and form usable with the static wolf image.
- Do not claim real authentication, database, knowledge retrieval, model orchestration, release readiness or deployment.

## File Map

### Create

- `apps/web/public/brand/wolf-desktop.png`: approved 2048×1200 desktop color image.
- `apps/web/public/brand/wolf-depth-desktop.png`: approved 2048×1200 desktop depth image.
- `apps/web/public/brand/wolf-mobile.jpg`: approved 660×1434 mobile color image.
- `apps/web/public/brand/wolf-depth-mobile.jpg`: approved 660×1434 mobile depth image.
- `apps/web/src/app/(portal)/layout.tsx`: server route-group boundary for the shared portal scene.
- `apps/web/src/app/(portal)/page.tsx`: server entry route.
- `apps/web/src/app/(portal)/login/page.tsx`: server login route.
- `apps/web/src/app/chat/page.tsx`: server identity normalization boundary for the chat welcome route.
- `apps/web/src/features/formal-shell/contracts.ts`: pure identity and simulated-auth types and validation.
- `apps/web/src/features/formal-shell/portal-shell.tsx`: persistent client shell for entry/login routes.
- `apps/web/src/features/formal-shell/brand-landing.tsx`: branded entry content and one-shot `OPEN` navigation.
- `apps/web/src/features/formal-shell/wolf-stage.tsx`: static-first wolf figure and renderer lifecycle adapter.
- `apps/web/src/features/formal-shell/wolf-renderer.ts`: dependency-free WebGL renderer and cleanup handle.
- `apps/web/src/features/formal-shell/portal-shell.module.css`: portal, landing and wolf-stage visual rules.
- `apps/web/src/features/formal-shell/login-experience.tsx`: all local login/register form state.
- `apps/web/src/features/formal-shell/contact-dialog.tsx`: accessible local administrator-contact dialog.
- `apps/web/src/features/formal-shell/login-experience.module.css`: login layout and validation states.
- `apps/web/src/features/formal-shell/chat-welcome.tsx`: chat welcome state, composer and sidebar orchestration.
- `apps/web/src/features/formal-shell/chat-sidebar.tsx`: desktop sidebar and mobile modal drawer.
- `apps/web/src/features/formal-shell/focus-trap.ts`: focus containment and restoration helper.
- `apps/web/src/features/formal-shell/chat-welcome.module.css`: low-noise desktop/mobile chat shell.
- `tests/integration/formal-shell-contracts.test.ts`: pure identity and simulated-auth contract tests.
- `tests/integration/wolf-policy.test.ts`: progressive-enhancement policy tests.
- `tests/e2e/formal-shell.spec.ts`: full route, interaction, privacy, viewport and accessibility acceptance.
- `docs/qa/2026-08-05-formal-shell-acceptance.md`: observed commands and browser evidence.

### Modify

- `apps/web/src/app/layout.tsx`: product metadata only; remain a Server Component.
- `apps/web/src/app/globals.css`: retain token import and install only global reset/accessibility rules.
- `playwright.config.ts`: replace generic desktop/mobile projects with the four approved viewports.
- `scripts/verify-project-contracts.mjs`: assert the implemented formal-shell architecture and honest status.
- `ARCHITECTURE.md`: record implemented modules, interfaces, flow and failure behavior.
- `DESIGN.md`: record that the approved shell has been implemented without changing the visual baseline.
- `PROJECT_STATUS.md`: distinguish implemented shell from absent real services.

### Delete

- `apps/web/src/app/page.tsx`: the engineering diagnostic route is replaced by `(portal)/page.tsx`; keeping both would define `/` twice.
- `tests/e2e/foundation.spec.ts`: its old diagnostic-page assertions are replaced by the formal-shell suite; the strict health assertion moves unchanged.

---

### Task 1: Pure Identity and Simulated-Auth Contracts

**Files:**
- Create: `apps/web/src/features/formal-shell/contracts.ts`
- Create: `tests/integration/formal-shell-contracts.test.ts`

**Interfaces:**
- Consumes: no browser API and no project runtime state.
- Produces: `IdentityMode`, `parseIdentityMode`, `AuthIntent`, `IdentityChannel`, `AuthMethod`, `MockAuthInput`, `MockAuthResult`, `validateMockAuth`.

- [ ] **Step 1: Write the failing contract tests**

Create `tests/integration/formal-shell-contracts.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  parseIdentityMode,
  validateMockAuth,
} from '../../apps/web/src/features/formal-shell/contracts';

describe('formal shell identity contract', () => {
  it.each([
    [undefined, 'guest'],
    ['guest', 'guest'],
    ['account', 'account'],
    ['admin', 'guest'],
    [['account'], 'guest'],
  ] as const)('normalizes %j to %s', (value, expected) => {
    expect(parseIdentityMode(value)).toBe(expected);
  });
});

describe('local simulated authentication', () => {
  it('accepts a valid email and demonstration code', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'email',
        method: 'code',
        identifier: 'demo@wildforce.local',
        secret: '246810',
      }),
    ).toEqual({ ok: true });
  });

  it('accepts a valid phone and six-character password', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'phone',
        method: 'password',
        identifier: '13800138000',
        secret: 'wild66',
      }),
    ).toEqual({ ok: true });
  });

  it('returns field errors for invalid email and code', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'email',
        method: 'code',
        identifier: 'not-an-email',
        secret: '123456',
      }),
    ).toEqual({
      ok: false,
      errors: {
        identifier: '请输入有效的邮箱地址',
        secret: '请输入演示验证码 246810',
      },
    });
  });

  it('rejects a short password', () => {
    expect(
      validateMockAuth({
        intent: 'login',
        channel: 'phone',
        method: 'password',
        identifier: '13800138000',
        secret: '12345',
      }),
    ).toEqual({
      ok: false,
      errors: { secret: '密码至少需要 6 个字符' },
    });
  });

  it('limits registration to the approved whitelist', () => {
    expect(
      validateMockAuth({
        intent: 'register',
        channel: 'email',
        method: 'password',
        identifier: 'new@example.com',
        secret: '123456',
      }),
    ).toEqual({
      ok: false,
      errors: {
        identifier: '该账号尚未获得内测资格，请联系管理员',
      },
    });
  });
});
```

- [ ] **Step 2: Run the focused test and observe the missing-module failure**

Run:

```powershell
corepack pnpm test:integration -- tests/integration/formal-shell-contracts.test.ts
```

Expected: exit non-zero because `apps/web/src/features/formal-shell/contracts.ts` does not exist.

- [ ] **Step 3: Implement the pure contracts**

Create `apps/web/src/features/formal-shell/contracts.ts`:

```ts
export type IdentityMode = 'guest' | 'account';
export type AuthIntent = 'login' | 'register';
export type IdentityChannel = 'email' | 'phone';
export type AuthMethod = 'password' | 'code';

export type MockAuthInput = {
  intent: AuthIntent;
  channel: IdentityChannel;
  method: AuthMethod;
  identifier: string;
  secret: string;
};

export type MockAuthErrors = Partial<
  Record<'identifier' | 'secret', string>
>;

export type MockAuthResult =
  | { ok: true }
  | { ok: false; errors: MockAuthErrors };

const DEMO_CODE = '246810';
const WHITELIST = new Set(['demo@wildforce.local', '13800138000']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^1\d{10}$/;

export function parseIdentityMode(
  value: string | string[] | undefined,
): IdentityMode {
  return value === 'account' ? 'account' : 'guest';
}

export function validateMockAuth(input: MockAuthInput): MockAuthResult {
  const identifier = input.identifier.trim();
  const secret = input.secret.trim();
  const errors: MockAuthErrors = {};

  if (
    (input.channel === 'email' && !EMAIL_PATTERN.test(identifier)) ||
    (input.channel === 'phone' && !PHONE_PATTERN.test(identifier))
  ) {
    errors.identifier =
      input.channel === 'email'
        ? '请输入有效的邮箱地址'
        : '请输入 11 位中国大陆手机号';
  }

  if (!errors.identifier && input.intent === 'register' && !WHITELIST.has(identifier)) {
    errors.identifier = '该账号尚未获得内测资格，请联系管理员';
  }

  if (input.method === 'code' && secret !== DEMO_CODE) {
    errors.secret = '请输入演示验证码 246810';
  }

  if (input.method === 'password' && secret.length < 6) {
    errors.secret = '密码至少需要 6 个字符';
  }

  return Object.keys(errors).length === 0
    ? { ok: true }
    : { ok: false, errors };
}
```

- [ ] **Step 4: Run focused and adjacent checks**

Run:

```powershell
corepack pnpm test:integration -- tests/integration/formal-shell-contracts.test.ts
corepack pnpm typecheck
```

Expected: both commands exit `0`; the focused file reports five identity rows and five simulated-auth cases passing.

- [ ] **Step 5: Commit the contract slice**

```powershell
git add -- apps/web/src/features/formal-shell/contracts.ts tests/integration/formal-shell-contracts.test.ts
git commit -m "feat: add formal shell identity contracts"
```

---

### Task 2: Static Portal Routes and Approved Media

**Files:**
- Copy: `prototypes/login-b/assets/wolf-desktop.png` → `apps/web/public/brand/wolf-desktop.png`
- Copy: `prototypes/login-b/assets/wolf-depth-desktop.png` → `apps/web/public/brand/wolf-depth-desktop.png`
- Copy: `prototypes/login-b/assets/wolf-mobile.jpg` → `apps/web/public/brand/wolf-mobile.jpg`
- Copy: `prototypes/login-b/assets/wolf-depth-mobile.jpg` → `apps/web/public/brand/wolf-depth-mobile.jpg`
- Create: `apps/web/src/app/(portal)/layout.tsx`
- Create: `apps/web/src/app/(portal)/page.tsx`
- Create: `apps/web/src/app/(portal)/login/page.tsx`
- Create: `apps/web/src/features/formal-shell/portal-shell.tsx`
- Create: `apps/web/src/features/formal-shell/brand-landing.tsx`
- Create: `apps/web/src/features/formal-shell/wolf-stage.tsx`
- Create: `apps/web/src/features/formal-shell/portal-shell.module.css`
- Modify: `apps/web/src/app/layout.tsx`
- Modify: `apps/web/src/app/globals.css`
- Delete: `apps/web/src/app/page.tsx`
- Create: `tests/e2e/formal-shell.spec.ts`
- Delete: `tests/e2e/foundation.spec.ts`

**Interfaces:**
- Consumes: Next.js server routes and the four fixed `/brand/*` URLs.
- Produces: `PortalShell({children})`, `BrandLanding()`, `WolfStage()` and navigable `/` plus `/login` routes.

- [ ] **Step 1: Replace the obsolete page assertion with a failing portal assertion**

Create `tests/e2e/formal-shell.spec.ts`:

```ts
import { expect, test } from '@playwright/test';

test('opens the formal local-access route from the brand entry', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('WILD FORCE', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'AWAKEN THE FORCE WITHIN' })).toBeVisible();
  await page.getByRole('button', { name: 'OPEN' }).dblclick();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', { name: '进入野性力量' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: 'OPEN' })).toBeEnabled();
});

test('keeps the strict typed health response', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({
    status: 'ok',
    service: 'wild-force-web',
    environment: 'test',
    version: 'foundation-e2e',
  });
});
```

Delete `tests/e2e/foundation.spec.ts` in the same change so the old diagnostic heading is no longer part of the intended contract.

- [ ] **Step 2: Run the portal test and observe the old diagnostic page**

Run:

```powershell
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium
```

Expected: the first test fails because the current `/` route still shows `工程地基已就绪`; the health test passes.

- [ ] **Step 3: Copy only the approved binary assets**

Run:

```powershell
New-Item -ItemType Directory -Force -Path apps/web/public/brand
Copy-Item -LiteralPath prototypes/login-b/assets/wolf-desktop.png -Destination apps/web/public/brand/wolf-desktop.png
Copy-Item -LiteralPath prototypes/login-b/assets/wolf-depth-desktop.png -Destination apps/web/public/brand/wolf-depth-desktop.png
Copy-Item -LiteralPath prototypes/login-b/assets/wolf-mobile.jpg -Destination apps/web/public/brand/wolf-mobile.jpg
Copy-Item -LiteralPath prototypes/login-b/assets/wolf-depth-mobile.jpg -Destination apps/web/public/brand/wolf-depth-mobile.jpg
```

Run:

```powershell
Get-FileHash apps/web/public/brand/wolf-desktop.png
Get-FileHash prototypes/login-b/assets/wolf-desktop.png
Get-FileHash apps/web/public/brand/wolf-depth-desktop.png
Get-FileHash prototypes/login-b/assets/wolf-depth-desktop.png
Get-FileHash apps/web/public/brand/wolf-mobile.jpg
Get-FileHash prototypes/login-b/assets/wolf-mobile.jpg
Get-FileHash apps/web/public/brand/wolf-depth-mobile.jpg
Get-FileHash prototypes/login-b/assets/wolf-depth-mobile.jpg
```

Expected: each source/destination pair has the same SHA-256 value. Do not copy any `.js`, `.html` or `.css` file from `prototypes/`.

- [ ] **Step 4: Create the static-first route group**

Create `apps/web/src/app/(portal)/layout.tsx`:

```tsx
import type { ReactNode } from 'react';
import { PortalShell } from '../../features/formal-shell/portal-shell';

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <PortalShell>{children}</PortalShell>;
}
```

Create `apps/web/src/app/(portal)/page.tsx`:

```tsx
import { BrandLanding } from '../../features/formal-shell/brand-landing';

export default function BrandEntryPage() {
  return <BrandLanding />;
}
```

Create `apps/web/src/app/(portal)/login/page.tsx`:

```tsx
export default function LoginPage() {
  return (
    <section aria-labelledby="auth-title" className="portal-placeholder">
      <p>LOCAL / SIMULATED ACCESS</p>
      <h1 id="auth-title">进入野性力量</h1>
      <p>内测交互演示，不会发送短信或邮件。</p>
    </section>
  );
}
```

Create `apps/web/src/features/formal-shell/portal-shell.tsx`:

```tsx
'use client';

import type { ReactNode } from 'react';
import styles from './portal-shell.module.css';
import { WolfStage } from './wolf-stage';

export function PortalShell({ children }: { children: ReactNode }) {
  return (
    <main className={styles.shell}>
      <header className={styles.topRail}>
        <span className={styles.brand}>WILD FORCE</span>
        <span>AYE / FITNESS KNOWLEDGE AGENT</span>
        <span><i className={styles.statusDot} /> PORTAL ONLINE</span>
      </header>
      <div className={styles.grid}>
        <div className={styles.routeContent}>{children}</div>
        <WolfStage />
      </div>
      <footer className={styles.bottomRail}>
        <span>WILD FORCE / AYE</span>
        <span>BUILD THE BODY · QUESTION THE NOISE</span>
        <span>LOCAL / SIMULATED ACCESS</span>
      </footer>
    </main>
  );
}
```

Create `apps/web/src/features/formal-shell/brand-landing.tsx`:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from './portal-shell.module.css';

export function BrandLanding() {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  function openPortal() {
    if (leaving) return;
    setLeaving(true);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      router.push('/login');
      return;
    }
    window.setTimeout(() => router.push('/login'), 220);
  }

  return (
    <section className={styles.landing} aria-labelledby="landing-title" data-leaving={leaving}>
      <p className={styles.eyebrow}>THE INNER FRONTIER / 内在边界</p>
      <h1 id="landing-title">AWAKEN THE FORCE WITHIN</h1>
      <p className={styles.copy}>让证据穿过噪音。<br />和阿野一起，更清楚地训练。</p>
      <button type="button" className={styles.openButton} onClick={openPortal} disabled={leaving}>
        OPEN <span aria-hidden="true">↗</span>
      </button>
      <p className={styles.foot}>WILD FORCE · EST. 2026</p>
    </section>
  );
}
```

Create the static version of `apps/web/src/features/formal-shell/wolf-stage.tsx`:

```tsx
/* eslint-disable @next/next/no-img-element -- picture selects fixed approved desktop/mobile assets */
import styles from './portal-shell.module.css';

export function WolfStage() {
  return (
    <figure className={styles.wolfStage} data-wolf-state="static">
      <div className={styles.stageLabel}><span>THE GUARDIAN</span><span>STATIC READY</span></div>
      <picture className={styles.wolfPicture}>
        <source media="(max-width: 760px)" srcSet="/brand/wolf-mobile.jpg" />
        <img
          src="/brand/wolf-desktop.png"
          width={2048}
          height={1200}
          alt="佩戴熔岩橙色扫描镜的黑色狼头"
          decoding="async"
        />
      </picture>
      <figcaption><span>STATIC FIRST</span><span>WOLF / 01</span></figcaption>
    </figure>
  );
}
```

- [ ] **Step 5: Install the portal visual baseline**

Create `apps/web/src/features/formal-shell/portal-shell.module.css` with the complete static layout:

```css
.shell { min-height: 100svh; display: grid; grid-template-rows: 58px minmax(0, 1fr) 34px; overflow: hidden; background: var(--paper); }
.topRail, .bottomRail { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 0 28px; border-block: 1px solid var(--line); font-family: var(--font-brand); font-size: 10px; letter-spacing: .16em; text-transform: uppercase; }
.topRail { border-top: 0; }
.bottomRail { border-bottom: 0; color: var(--wolf-gray); }
.brand { font-size: 13px; font-weight: 800; }
.statusDot { display: inline-block; width: 6px; height: 6px; margin-right: 8px; border-radius: 50%; background: var(--energy); box-shadow: 0 0 0 4px rgb(217 84 43 / 10%); }
.grid { min-height: 0; position: relative; display: grid; grid-template-columns: minmax(260px, 24fr) minmax(0, 48fr) minmax(340px, 28fr); }
.routeContent { min-width: 0; z-index: 2; grid-area: 1 / 1 / 2 / 4; display: grid; grid-template-columns: inherit; pointer-events: none; }
.routeContent > * { pointer-events: auto; }
.landing, :global(.portal-placeholder) { height: 100%; display: flex; flex-direction: column; justify-content: center; padding: clamp(28px, 3vw, 48px); background: var(--paper); }
.landing { grid-column: 1; border-right: 1px solid var(--line); }
:global(.portal-placeholder) { grid-column: 3; border-left: 1px solid var(--line); }
.eyebrow, .foot, .stageLabel, .wolfStage figcaption { font-family: var(--font-brand); font-size: 10px; letter-spacing: .16em; text-transform: uppercase; }
.eyebrow { color: var(--energy); }
.landing h1 { max-width: 620px; margin: 16px 0 24px; font-family: var(--font-brand); font-size: clamp(52px, 7vw, 112px); line-height: .82; letter-spacing: -.06em; }
.copy { color: var(--wolf-dark); line-height: 1.8; }
.openButton { width: 156px; display: flex; justify-content: space-between; margin-top: 28px; padding: 14px 20px; border: 1px solid var(--ink); border-radius: 999px; background: transparent; font-family: var(--font-brand); letter-spacing: .16em; }
.openButton:disabled { opacity: .55; }
.foot { margin-top: auto; color: var(--wolf-gray); }
.wolfStage { min-width: 0; position: relative; z-index: 1; grid-column: 2; grid-row: 1; margin: 0; overflow: hidden; background: var(--ink); color: var(--paper); }
.wolfPicture, .wolfPicture img { width: 100%; height: 100%; display: block; }
.wolfPicture img { object-fit: cover; }
.stageLabel, .wolfStage figcaption { position: absolute; z-index: 2; left: 20px; right: 20px; display: flex; justify-content: space-between; }
.stageLabel { top: 18px; }
.wolfStage figcaption { bottom: 18px; }
@media (max-width: 760px) {
  .shell { grid-template-rows: 52px minmax(0, 1fr) 30px; }
  .topRail, .bottomRail { padding: 0 16px; font-size: 8px; }
  .topRail > span:nth-child(2), .bottomRail > span:nth-child(2) { display: none; }
  .grid { grid-template-columns: 1fr; }
  .routeContent { grid-area: 1 / 1; grid-template-columns: 1fr; color: var(--paper); }
  .wolfStage { position: absolute; inset: 52px 0 30px; }
  .landing { grid-column: 1; padding: 28px 20px; border: 0; background: linear-gradient(90deg, rgb(18 18 16 / 88%), rgb(18 18 16 / 18%)); }
  :global(.portal-placeholder) { grid-column: 1; border: 0; background: rgb(18 18 16 / 76%); }
  .landing h1 { max-width: 310px; font-size: clamp(52px, 18vw, 76px); }
  .copy { color: var(--paper); }
}
@media (prefers-reduced-motion: reduce) {
  .openButton { transition: none; }
}
```

Replace `apps/web/src/app/globals.css` with:

```css
@import "@wild-force/ui/tokens.css";

* { box-sizing: border-box; }
html, body { min-width: 320px; min-height: 100%; margin: 0; background: var(--paper); color: var(--ink); }
body { font-family: var(--font-body); -webkit-font-smoothing: antialiased; }
button, input, textarea { font: inherit; }
button:not(:disabled) { cursor: pointer; }
a { color: inherit; }
[hidden] { display: none !important; }
:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; box-shadow: 3px 3px 0 var(--energy); }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; animation-duration: .001ms !important; animation-iteration-count: 1 !important; transition-duration: .001ms !important; } }
```

Update only the metadata object in `apps/web/src/app/layout.tsx`:

```tsx
export const metadata: Metadata = {
  title: { default: '野性力量 · 阿野', template: '%s · 野性力量' },
  description: '野性力量健身知识 Agent 本地演示',
};
```

Delete `apps/web/src/app/page.tsx` after `(portal)/page.tsx` exists.

- [ ] **Step 6: Run the portal slice checks**

Run:

```powershell
corepack pnpm typecheck
corepack pnpm build
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium
node scripts/verify-foundation-structure.mjs
```

Expected: all commands exit `0`; `/` shows the entry, `OPEN` reaches `/login`, health remains strict, and the structure check proves no formal import references `prototypes/`.

- [ ] **Step 7: Commit the static portal slice**

```powershell
git add -- apps/web/public/brand apps/web/src/app apps/web/src/features/formal-shell/portal-shell.tsx apps/web/src/features/formal-shell/brand-landing.tsx apps/web/src/features/formal-shell/wolf-stage.tsx apps/web/src/features/formal-shell/portal-shell.module.css tests/e2e/formal-shell.spec.ts
git commit -m "feat: add formal branded portal routes"
```

---

### Task 3: Complete Local Login and Registration Experience

**Files:**
- Create: `apps/web/src/features/formal-shell/contact-dialog.tsx`
- Create: `apps/web/src/features/formal-shell/login-experience.tsx`
- Create: `apps/web/src/features/formal-shell/login-experience.module.css`
- Modify: `apps/web/src/app/(portal)/login/page.tsx`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: `validateMockAuth(input): MockAuthResult` from Task 1 and Next.js `useRouter`.
- Produces: `LoginExperience()` with all email/phone, password/code, login/register, whitelist, dialog and guest flows.

- [ ] **Step 1: Add failing browser tests for the approved login matrix**

Append to `tests/e2e/formal-shell.spec.ts`:

```ts
test('validates local login and reaches account chat', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('内测交互演示，不会发送短信或邮件。')).toBeVisible();
  await page.getByLabel('邮箱地址').fill('bad');
  await page.getByLabel('验证码').fill('123456');
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page.getByText('请输入有效的邮箱地址')).toBeVisible();
  await expect(page.getByLabel('邮箱地址')).toBeFocused();

  await page.getByRole('button', { name: '白名单注册' }).click();
  await page.getByRole('button', { name: '手机号' }).click();
  await page.getByRole('button', { name: '密码' }).click();
  await page.getByLabel('手机号码').fill('13800138000');
  await page.getByLabel('密码').fill('temporary');
  await page.reload();
  await expect(page.getByRole('button', { name: '登录' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '邮箱' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: '验证码' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('邮箱地址')).toHaveValue('');
  await expect(page.getByLabel('验证码')).toHaveValue('');

  await page.getByLabel('邮箱地址').fill('demo@wildforce.local');
  await page.getByLabel('验证码').fill('246810');
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page).toHaveURL('/chat?identity=account');
});

test('supports phone/password, whitelist failure, contact and guest routes', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '白名单注册' }).click();
  await page.getByRole('button', { name: '手机号' }).click();
  await page.getByRole('button', { name: '密码' }).click();
  await page.getByLabel('手机号码').fill('13900139000');
  await page.getByLabel('密码').fill('123456');
  await page.getByRole('button', { name: '申请并进入' }).click();
  await expect(page.getByText('该账号尚未获得内测资格，请联系管理员')).toBeVisible();

  await page.getByRole('button', { name: '未在白名单？联系管理员' }).click();
  await expect(page.getByRole('dialog', { name: '联系管理员' })).toBeVisible();
  await page.getByRole('button', { name: '知道了' }).click();
  await expect(page.getByRole('button', { name: '未在白名单？联系管理员' })).toBeFocused();

  await page.getByLabel('手机号码').fill('13800138000');
  await page.getByRole('button', { name: '申请并进入' }).click();
  await expect(page).toHaveURL('/chat?identity=account');

  await page.goto('/login');
  await page.getByRole('button', { name: '游客体验' }).click();
  await expect(page).toHaveURL('/chat?identity=guest');
});
```

- [ ] **Step 2: Run the login tests and observe missing controls**

Run:

```powershell
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium --grep="validates local login|supports phone"
```

Expected: exit non-zero because the login route still contains only static placeholder copy.

- [ ] **Step 3: Implement the accessible local dialog**

Create `apps/web/src/features/formal-shell/contact-dialog.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import styles from './login-experience.module.css';

export function ContactDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      titleRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog ref={dialogRef} className={styles.dialog} onClose={onClose} aria-labelledby="contact-title">
      <p>ACCESS REQUEST / 04</p>
      <h2 id="contact-title" ref={titleRef} tabIndex={-1}>联系管理员</h2>
      <p>当前是本地演示，尚未接入真实客服。管理员联系方式会在正式内测前单独批准。</p>
      <button type="button" onClick={onClose}>知道了</button>
    </dialog>
  );
}
```

- [ ] **Step 4: Implement the complete local form**

Create `apps/web/src/features/formal-shell/login-experience.tsx` with these exact state and submission rules:

```tsx
'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { AuthIntent, AuthMethod, IdentityChannel, MockAuthErrors } from './contracts';
import { validateMockAuth } from './contracts';
import { ContactDialog } from './contact-dialog';
import styles from './login-experience.module.css';

export function LoginExperience() {
  const router = useRouter();
  const identifierRef = useRef<HTMLInputElement>(null);
  const secretRef = useRef<HTMLInputElement>(null);
  const contactButtonRef = useRef<HTMLButtonElement>(null);
  const [intent, setIntent] = useState<AuthIntent>('login');
  const [channel, setChannel] = useState<IdentityChannel>('email');
  const [method, setMethod] = useState<AuthMethod>('code');
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [errors, setErrors] = useState<MockAuthErrors>({});
  const [status, setStatus] = useState('');
  const [contactOpen, setContactOpen] = useState(false);

  const identifierLabel = channel === 'email' ? '邮箱地址' : '手机号码';
  const secretLabel = method === 'code' ? '验证码' : '密码';

  function resetErrors() {
    setErrors({});
    setStatus('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = validateMockAuth({ intent, channel, method, identifier, secret });
    if (!result.ok) {
      setErrors(result.errors);
      if (result.errors.identifier) identifierRef.current?.focus();
      else if (result.errors.secret) secretRef.current?.focus();
      return;
    }
    setErrors({});
    router.push('/chat?identity=account');
  }

  return (
    <section className={styles.auth} aria-labelledby="auth-title">
      <aside className={styles.manifesto} aria-label="野性力量宣言">
        <p>THE INNER FRONTIER / 内在边界</p>
        <h2>AWAKEN<br />THE FORCE<br />WITHIN</h2>
        <p>让证据穿过噪音。<br />和阿野一起，更清楚地训练。</p>
        <small>WILD FORCE · EST. 2026</small>
      </aside>
      <div className={styles.panel}>
        <header>
        <p>SIGN IN / 01 · ENTER THE WILD</p>
        <h1 id="auth-title">进入野性力量</h1>
        <p className={styles.notice}>内测交互演示，不会发送短信或邮件。</p>
      </header>

      <div className={styles.switches} aria-label="登录或注册">
        {(['login', 'register'] as const).map((value) => (
          <button key={value} type="button" aria-pressed={intent === value} onClick={() => { setIntent(value); resetErrors(); }}>
            {value === 'login' ? '登录' : '白名单注册'}
          </button>
        ))}
      </div>

      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend>账号类型</legend>
          <div className={styles.switches}>
            {(['email', 'phone'] as const).map((value) => (
              <button key={value} type="button" aria-pressed={channel === value} onClick={() => { setChannel(value); setIdentifier(''); resetErrors(); }}>
                {value === 'email' ? '邮箱' : '手机号'}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>验证方式</legend>
          <div className={styles.switches}>
            {(['password', 'code'] as const).map((value) => (
              <button key={value} type="button" aria-pressed={method === value} onClick={() => { setMethod(value); setSecret(''); resetErrors(); }}>
                {value === 'password' ? '密码' : '验证码'}
              </button>
            ))}
          </div>
        </fieldset>

        <label htmlFor="login-identifier">{identifierLabel}</label>
        <input id="login-identifier" ref={identifierRef} value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.identifier)} aria-describedby="identifier-error" />
        <p id="identifier-error" className={styles.error} role="alert">{errors.identifier}</p>

        <label htmlFor="login-secret">{secretLabel}</label>
        <div className={styles.secretRow}>
          <input id="login-secret" ref={secretRef} type={method === 'password' ? 'password' : 'text'} value={secret} onChange={(event) => setSecret(event.target.value)} autoComplete="off" aria-invalid={Boolean(errors.secret)} aria-describedby="secret-error demo-code" />
          {method === 'code' && <button type="button" onClick={() => { setSecret('246810'); setStatus('演示验证码已填入'); }}>获取演示码</button>}
        </div>
        <p id="secret-error" className={styles.error} role="alert">{errors.secret}</p>
        {method === 'code' && <p id="demo-code" className={styles.demoCode}>演示验证码 <strong>246810</strong></p>}

        <p className={styles.persistence}>游客对话不保存 · 登录后保存将在后续真实认证切片接入</p>
        <button className={styles.submit} type="submit">{intent === 'login' ? '进入阿野' : '申请并进入'} <span aria-hidden="true">↗</span></button>
        <p aria-live="polite">{status}</p>
      </form>

      <button className={styles.guest} type="button" onClick={() => router.push('/chat?identity=guest')}>游客体验 <span aria-hidden="true">本次对话不保存 →</span></button>
      <button ref={contactButtonRef} className={styles.contact} type="button" onClick={() => setContactOpen(true)}>未在白名单？联系管理员</button>
        <ContactDialog open={contactOpen} onClose={() => { setContactOpen(false); window.setTimeout(() => contactButtonRef.current?.focus(), 0); }} />
      </div>
    </section>
  );
}
```

Replace `apps/web/src/app/(portal)/login/page.tsx` with:

```tsx
import type { Metadata } from 'next';
import { LoginExperience } from '../../../features/formal-shell/login-experience';

export const metadata: Metadata = { title: '本地模拟登录' };

export default function LoginPage() {
  return <LoginExperience />;
}
```

- [ ] **Step 5: Add the complete login styles**

Create `apps/web/src/features/formal-shell/login-experience.module.css`:

```css
.auth { grid-column: 1 / -1; height: 100%; min-height: 0; display: grid; grid-template-columns: minmax(260px, 24fr) minmax(0, 48fr) minmax(340px, 28fr); }
.manifesto, .panel { min-width: 0; pointer-events: auto; background: var(--paper); }
.manifesto { grid-column: 1; display: flex; flex-direction: column; overflow: hidden; padding: clamp(28px, 3vw, 48px); border-right: 1px solid var(--line); }
.manifesto > p:first-child, .manifesto small { font-family: var(--font-brand); font-size: 10px; letter-spacing: .14em; }
.manifesto h2 { margin: auto 0 24px; font-family: var(--font-brand); font-size: clamp(48px, 5.5vw, 92px); line-height: .82; letter-spacing: -.06em; }
.manifesto small { margin-top: auto; color: var(--wolf-gray); }
.panel { grid-column: 3; overflow: auto; padding: clamp(24px, 2.8vw, 44px); border-left: 1px solid var(--line); }
.auth header > p:first-child, .auth legend, .demoCode, .persistence { font-family: var(--font-brand); font-size: 10px; letter-spacing: .12em; text-transform: uppercase; }
.auth h1 { margin: 10px 0; font-family: var(--font-brand); font-size: clamp(36px, 4vw, 64px); line-height: .94; }
.notice { color: var(--wolf-brown); }
.auth form { display: grid; gap: 8px; margin-top: 24px; }
.auth fieldset { padding: 0; margin: 0 0 8px; border: 0; }
.switches { display: flex; gap: 6px; margin: 10px 0; }
.switches button { flex: 1; padding: 9px 12px; border: 1px solid var(--line-strong); border-radius: 999px; background: transparent; }
.switches button[aria-pressed="true"] { border-color: var(--ink); background: var(--ink); color: var(--paper); }
.auth input { width: 100%; min-height: 44px; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--line-strong); background: transparent; }
.auth input[aria-invalid="true"] { border-color: var(--danger); }
.secretRow { display: grid; grid-template-columns: 1fr auto; gap: 8px; }
.secretRow button { border: 1px solid var(--line-strong); background: transparent; }
.error { min-height: 18px; margin: 0; color: var(--danger); font-size: 12px; }
.demoCode, .persistence { margin: 4px 0; color: var(--wolf-gray); }
.submit, .guest { width: 100%; display: flex; justify-content: space-between; padding: 13px 18px; border: 1px solid var(--ink); border-radius: 999px; }
.submit { margin-top: 10px; background: var(--ink); color: var(--paper); }
.guest { margin-top: 14px; background: transparent; }
.contact { width: 100%; margin-top: 10px; border: 0; background: transparent; color: var(--wolf-brown); text-decoration: underline; }
.dialog { width: min(90vw, 440px); padding: 28px; border: 1px solid var(--ink); background: var(--paper-raised); color: var(--ink); }
.dialog::backdrop { background: rgb(18 18 16 / 64%); }
.dialog button { padding: 10px 18px; border: 1px solid var(--ink); border-radius: 999px; background: transparent; }
@media (max-width: 760px) { .auth { grid-column: 1; grid-template-columns: 1fr; margin: 18px; } .manifesto { display: none; } .panel { grid-column: 1; border: 1px solid rgb(241 240 235 / 24%); background: rgb(18 18 16 / 76%); color: var(--paper); backdrop-filter: blur(10px); } .auth input { color: var(--paper); } .submit { background: var(--paper); color: var(--ink); } .switches button[aria-pressed="true"] { background: var(--paper); color: var(--ink); } }
```

- [ ] **Step 6: Run focused browser and static checks**

Run:

```powershell
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium --grep="login|phone"
```

Expected: all commands exit `0`; invalid input focuses the first failed field, both credential modes work locally, whitelist registration is explicit, dialog focus returns, and guest/account URLs are exact.

- [ ] **Step 7: Commit the login slice**

```powershell
git add -- apps/web/src/app/'(portal)'/login/page.tsx apps/web/src/features/formal-shell/contact-dialog.tsx apps/web/src/features/formal-shell/login-experience.tsx apps/web/src/features/formal-shell/login-experience.module.css tests/e2e/formal-shell.spec.ts
git commit -m "feat: add local simulated login experience"
```

---

### Task 4: Identity-Aware Chat Welcome Shell

**Files:**
- Create: `apps/web/src/app/chat/page.tsx`
- Create: `apps/web/src/features/formal-shell/focus-trap.ts`
- Create: `apps/web/src/features/formal-shell/chat-sidebar.tsx`
- Create: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Create: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: `parseIdentityMode(value)` and `IdentityMode` from Task 1.
- Produces: server-normalized `/chat`, `ChatWelcome({identity})`, `ChatSidebar` and `trapFocus(container, event)`.

- [ ] **Step 1: Add failing chat-welcome behavior tests**

Append to `tests/e2e/formal-shell.spec.ts`:

```ts
test('normalizes identity and keeps the welcome composer honest', async ({ page }) => {
  await page.goto('/chat?identity=admin');
  await expect(page.getByText('游客对话不会保存')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '演示会话' })).toBeHidden();

  await page.getByRole('button', { name: /深蹲时膝盖/ }).click();
  await expect(page.getByLabel('向阿野提问')).toHaveValue('深蹲时膝盖到底能不能超过脚尖？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('问答服务将在下一切片接入')).toBeVisible();
  await expect(page.locator('[data-answer]')).toHaveCount(0);

  await page.getByLabel('向阿野提问').fill('');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('请先输入一个健身问题')).toBeVisible();
  await expect(page.getByLabel('向阿野提问')).toBeFocused();
});

test('shows only clearly labeled demonstration history for account mode', async ({ page }) => {
  await page.goto('/chat?identity=account');
  await expect(page.getByRole('navigation', { name: '演示会话' })).toBeVisible();
  await expect(page.getByText('演示历史 · 不代表云端已保存')).toBeVisible();
  await page.getByRole('button', { name: '退出登录演示' }).click();
  await expect(page).toHaveURL('/login');
});
```

- [ ] **Step 2: Run the chat tests and observe the missing route**

Run:

```powershell
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium --grep="identity|demonstration history"
```

Expected: exit non-zero because `/chat` does not exist.

- [ ] **Step 3: Add the server identity boundary**

Create `apps/web/src/app/chat/page.tsx`:

```tsx
import type { Metadata } from 'next';
import { ChatWelcome } from '../../features/formal-shell/chat-welcome';
import { parseIdentityMode } from '../../features/formal-shell/contracts';

export const metadata: Metadata = { title: '阿野对话' };

type ChatPageProps = {
  searchParams: Promise<{ identity?: string | string[] }>;
};

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const { identity } = await searchParams;
  return <ChatWelcome identity={parseIdentityMode(identity)} />;
}
```

- [ ] **Step 4: Implement reusable focus containment**

Create `apps/web/src/features/formal-shell/focus-trap.ts`:

```ts
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function trapFocus(container: HTMLElement, event: KeyboardEvent) {
  if (event.key !== 'Tab') return;
  const nodes = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (node) => !node.hidden && node.getAttribute('aria-hidden') !== 'true',
  );
  const first = nodes.at(0);
  const last = nodes.at(-1);
  if (!first || !last) return;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
```

- [ ] **Step 5: Implement the sidebar and mobile drawer**

Create `apps/web/src/features/formal-shell/chat-sidebar.tsx`:

```tsx
'use client';

import { useEffect, useRef } from 'react';
import type { IdentityMode } from './contracts';
import { trapFocus } from './focus-trap';
import styles from './chat-welcome.module.css';

type ChatSidebarProps = {
  identity: IdentityMode;
  collapsed: boolean;
  mobileOpen: boolean;
  onCollapse: () => void;
  onCloseMobile: () => void;
  onNewChat: () => void;
};

export function ChatSidebar(props: ChatSidebarProps) {
  const asideRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!props.mobileOpen) return;
    const aside = asideRef.current;
    const closeButton = aside?.querySelector<HTMLElement>('[data-drawer-close]');
    closeButton?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') props.onCloseMobile();
      else if (aside) trapFocus(aside, event);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [props.mobileOpen, props.onCloseMobile]);

  return (
    <>
      <aside ref={asideRef} id="chat-sidebar" className={styles.sidebar} data-collapsed={props.collapsed} data-mobile-open={props.mobileOpen} aria-label="会话历史" role={props.mobileOpen ? 'dialog' : undefined} aria-modal={props.mobileOpen || undefined}>
        <header className={styles.sidebarHeader}>
          <span className={styles.brandMark} aria-hidden="true">WF</span>
          <span className={styles.brandCopy}><b>WILD FORCE</b><small>阿野</small></span>
          <button type="button" data-drawer-close aria-label={props.mobileOpen ? '关闭会话栏' : props.collapsed ? '展开会话栏' : '收起会话栏'} onClick={props.mobileOpen ? props.onCloseMobile : props.onCollapse}>{props.mobileOpen ? '×' : props.collapsed ? '→' : '←'}</button>
        </header>
        <button type="button" className={styles.newChat} onClick={props.onNewChat}><span aria-hidden="true">＋</span><span>新建对话</span></button>
        {props.identity === 'account' ? (
          <nav className={styles.history} aria-label="演示会话">
            <p>TODAY / 今天</p>
            <button type="button"><span>新手训练频率</span><small>演示历史 · 不代表云端已保存</small></button>
          </nav>
        ) : (
          <p className={styles.guestNote}>游客对话不会保存</p>
        )}
        <footer className={styles.sidebarAccount}><span>AY</span><span>{props.identity === 'account' ? '已登录演示' : '游客演示'}</span></footer>
      </aside>
      {props.mobileOpen && <button type="button" className={styles.backdrop} aria-label="关闭会话栏" onClick={props.onCloseMobile} />}
    </>
  );
}
```

- [ ] **Step 6: Implement the welcome workspace and composer**

Create `apps/web/src/features/formal-shell/chat-welcome.tsx`:

```tsx
'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { IdentityMode } from './contracts';
import { ChatSidebar } from './chat-sidebar';
import styles from './chat-welcome.module.css';

const PROMPTS = [
  ['训练频率', '新手一周练几次力量训练合适？'],
  ['动作误区', '深蹲时膝盖到底能不能超过脚尖？'],
  ['基础饮食', '力量训练后一定要喝蛋白粉吗？'],
  ['观点核验', '帮我比较两个互相矛盾的健身说法。'],
] as const;

export function ChatWelcome({ identity }: { identity: IdentityMode }) {
  const router = useRouter();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    window.setTimeout(() => mobileToggleRef.current?.focus(), 0);
  }, []);

  function resetConversation() {
    setInput('');
    setError('');
    setStatus('');
    closeMobile();
    inputRef.current?.focus();
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!input.trim()) {
      setError('请先输入一个健身问题');
      setStatus('');
      inputRef.current?.focus();
      return;
    }
    setError('');
    setStatus('问答服务将在下一切片接入');
  }

  return (
    <main className={styles.shell} data-sidebar-state={collapsed ? 'collapsed' : 'expanded'}>
      <a className={styles.skipLink} href="#chat-main">跳到聊天内容</a>
      <p className={styles.demoNote}>本地界面演示 · 不连接真实账号、知识库或云端历史</p>
      <div className={styles.body}>
        <ChatSidebar identity={identity} collapsed={collapsed} mobileOpen={mobileOpen} onCollapse={() => setCollapsed((value) => !value)} onCloseMobile={closeMobile} onNewChat={resetConversation} />
        <section id="chat-main" className={styles.workspace} tabIndex={-1} inert={mobileOpen ? true : undefined}>
          <header className={styles.topbar}>
            <button ref={mobileToggleRef} className={styles.mobileToggle} type="button" aria-controls="chat-sidebar" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>会话</button>
            <div><b>KNOWLEDGE MODE</b><small>已审核知识优先 · 尚未接入</small></div>
            {identity === 'account' ? <button type="button" onClick={() => router.push('/login')}>退出登录演示</button> : <span>游客演示</span>}
          </header>
          <div className={styles.welcome}>
            <p>ASK. VERIFY. MOVE.</p>
            <h1>今天想弄明白什么？</h1>
            <div className={styles.prompts} aria-label="推荐问题">
              {PROMPTS.map(([label, question]) => <button key={question} type="button" onClick={() => { setInput(question); setError(''); inputRef.current?.focus(); }}><span>{label}</span><b>{question}</b><i aria-hidden="true">↗</i></button>)}
            </div>
          </div>
          <form className={styles.composer} onSubmit={submit}>
            <label className="sr-only" htmlFor="chat-input">向阿野提问</label>
            <textarea id="chat-input" ref={inputRef} value={input} onChange={(event) => setInput(event.target.value)} placeholder="输入你的健身问题" rows={2} aria-describedby="composer-error composer-status" />
            <button type="submit">发送</button>
            <p id="composer-error" className={styles.error} role="alert">{error}</p>
            <p id="composer-status" className={styles.status} role="status">{status}</p>
          </form>
        </section>
      </div>
    </main>
  );
}
```

- [ ] **Step 7: Add the low-noise responsive chat styles**

Create `apps/web/src/features/formal-shell/chat-welcome.module.css`:

```css
.shell { --sidebar: 272px; height: 100svh; overflow: hidden; background: var(--paper); }
.shell[data-sidebar-state="collapsed"] { --sidebar: 72px; }
.demoNote { height: 28px; display: grid; place-items: center; margin: 0; border-bottom: 1px solid var(--line); color: var(--wolf-brown); font: 700 9px/1 var(--font-brand); letter-spacing: .18em; text-transform: uppercase; }
.body { height: calc(100svh - 28px); display: grid; grid-template-columns: var(--sidebar) minmax(0, 1fr); }
.sidebar { min-width: 0; display: grid; grid-template-rows: auto auto minmax(0, 1fr) auto; overflow: hidden; border-right: 1px solid var(--line-strong); background: var(--paper); transition: width 180ms ease; }
.sidebarHeader, .sidebarAccount { min-height: 72px; display: flex; align-items: center; gap: 12px; padding: 16px; border-bottom: 1px solid var(--line); }
.sidebarHeader button { margin-left: auto; border: 0; background: transparent; }
.brandMark { width: 38px; height: 38px; flex: 0 0 38px; display: grid; place-items: center; border: 1px solid var(--ink); transform: rotate(45deg); font: 800 10px/1 var(--font-brand); }
.brandCopy { min-width: 132px; display: grid; }
.brandCopy b { font-family: var(--font-brand); }
.brandCopy small { color: var(--wolf-gray); }
.newChat { margin: 14px; padding: 11px; border: 1px solid var(--ink); border-radius: 999px; background: transparent; white-space: nowrap; }
.history { padding: 10px 14px; }
.history > p { color: var(--wolf-gray); font: 10px/1 var(--font-brand); letter-spacing: .14em; }
.history button { width: 100%; display: grid; gap: 4px; padding: 12px; border: 0; border-left: 2px solid var(--energy); background: var(--paper-raised); text-align: left; }
.history small, .guestNote { color: var(--wolf-gray); }
.guestNote { padding: 18px; }
.sidebarAccount { border-top: 1px solid var(--line); border-bottom: 0; }
.sidebar[data-collapsed="true"] .brandCopy, .sidebar[data-collapsed="true"] .newChat span:last-child, .sidebar[data-collapsed="true"] .history, .sidebar[data-collapsed="true"] .guestNote, .sidebar[data-collapsed="true"] .sidebarAccount span:last-child { display: none; }
.workspace { min-width: 0; display: grid; grid-template-rows: 72px minmax(0, 1fr) auto; }
.topbar { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 0 24px; border-bottom: 1px solid var(--line); }
.topbar > div { display: grid; }
.topbar small { color: var(--wolf-gray); }
.topbar button { border: 0; background: transparent; }
.mobileToggle { display: none; }
.welcome { width: min(100% - 48px, 840px); align-self: center; margin: 28px auto; }
.welcome > p { color: var(--energy); font: 10px/1 var(--font-brand); letter-spacing: .18em; }
.welcome h1 { margin: 16px 0 34px; font-size: clamp(40px, 5vw, 72px); letter-spacing: -.055em; }
.prompts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border-top: 1px solid var(--line-strong); }
.prompts button { min-width: 0; display: grid; grid-template-columns: 1fr auto; gap: 8px; padding: 16px 6px; border: 0; border-bottom: 1px solid var(--line); background: transparent; text-align: left; }
.prompts button:nth-child(odd) { margin-right: 16px; }
.prompts span { grid-column: 1 / -1; color: var(--wolf-gray); font-size: 11px; }
.prompts b { font-weight: 500; }
.composer { width: min(100% - 48px, 960px); display: grid; grid-template-columns: 1fr auto; gap: 8px; margin: 0 auto 24px; padding: 12px; border: 1px solid var(--line-strong); background: var(--paper-raised); }
.composer textarea { min-width: 0; resize: none; border: 0; outline: 0; background: transparent; }
.composer > button { align-self: start; padding: 10px 16px; border: 1px solid var(--ink); border-radius: 999px; background: var(--ink); color: var(--paper); }
.error, .status { grid-column: 1 / -1; min-height: 18px; margin: 0; font-size: 12px; }
.error { color: var(--danger); }
.status { color: var(--wolf-brown); }
.skipLink { position: fixed; z-index: 100; top: 8px; left: 8px; padding: 10px 14px; background: var(--paper-raised); transform: translateY(-160%); }
.skipLink:focus-visible { transform: translateY(0); }
.backdrop { display: none; }
@media (max-width: 760px) {
  .body { display: block; }
  .sidebar { position: fixed; z-index: 30; inset: 28px auto 0 0; width: 288px; transform: translateX(-100%); transition: transform 180ms ease; }
  .sidebar[data-mobile-open="true"] { transform: translateX(0); }
  .backdrop { position: fixed; z-index: 20; inset: 28px 0 0; display: block; border: 0; background: rgb(18 18 16 / 50%); }
  .workspace { height: 100%; grid-template-rows: 64px minmax(0, 1fr) auto; }
  .mobileToggle { display: inline-flex; }
  .welcome { width: min(100% - 32px, 520px); overflow: auto; }
  .welcome h1 { font-size: clamp(36px, 11vw, 52px); }
  .prompts { grid-template-columns: 1fr; }
  .prompts button:nth-child(odd) { margin-right: 0; }
  .composer { width: calc(100% - 24px); margin-bottom: max(12px, env(safe-area-inset-bottom)); }
}
```

- [ ] **Step 8: Run chat behavior, keyboard and responsive checks**

Run:

```powershell
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium --grep="identity|demonstration history"
```

Expected: all commands exit `0`; invalid identity is guest, account history is visibly a demonstration, recommendation only fills, empty/non-empty submission semantics are exact, and no answer node exists.

- [ ] **Step 9: Commit the chat-welcome slice**

```powershell
git add -- apps/web/src/app/chat/page.tsx apps/web/src/features/formal-shell/focus-trap.ts apps/web/src/features/formal-shell/chat-sidebar.tsx apps/web/src/features/formal-shell/chat-welcome.tsx apps/web/src/features/formal-shell/chat-welcome.module.css tests/e2e/formal-shell.spec.ts
git commit -m "feat: add identity aware chat welcome shell"
```

---

### Task 5: Progressive WebGL Wolf Stage and Deterministic Cleanup

**Files:**
- Create: `apps/web/src/features/formal-shell/wolf-renderer.ts`
- Create: `tests/integration/wolf-policy.test.ts`
- Modify: `apps/web/src/features/formal-shell/wolf-stage.tsx`
- Modify: `apps/web/src/features/formal-shell/portal-shell.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: local `/brand/wolf-*.{png,jpg}` and a single canvas.
- Produces: `selectWolfMode`, `WolfRendererOptions`, `createWolfRenderer(options): WolfRendererHandle`, one animation loop, explicit `setVisible` and idempotent `destroy`.

- [ ] **Step 1: Write failing enhancement-policy tests**

Create `tests/integration/wolf-policy.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { selectWolfMode } from '../../apps/web/src/features/formal-shell/wolf-renderer';

describe('wolf enhancement policy', () => {
  it('enhances only a motion-enabled desktop with WebGL', () => {
    expect(selectWolfMode({ reducedMotion: false, mobile: false, webgl: true })).toBe('enhanced');
  });

  it.each([
    { reducedMotion: true, mobile: false, webgl: true },
    { reducedMotion: false, mobile: true, webgl: true },
    { reducedMotion: false, mobile: false, webgl: false },
  ])('uses a static stage for $reducedMotion/$mobile/$webgl', (capabilities) => {
    expect(selectWolfMode(capabilities)).toBe('static');
  });
});
```

- [ ] **Step 2: Run the policy test and observe the missing renderer module**

Run:

```powershell
corepack pnpm test:integration -- tests/integration/wolf-policy.test.ts
```

Expected: exit non-zero because `wolf-renderer.ts` does not exist.

- [ ] **Step 3: Implement the dependency-free renderer contract**

Create `apps/web/src/features/formal-shell/wolf-renderer.ts` with these exported contracts and renderer behavior:

```ts
export type WolfMode = 'static' | 'enhanced';
export type WolfCapabilities = { reducedMotion: boolean; mobile: boolean; webgl: boolean };
export type WolfRendererState = 'loading' | 'active' | 'paused' | 'released' | 'failed';
export type WolfRendererHandle = { setPointer(x: number, y: number): void; setVisible(visible: boolean): void; destroy(): void };
export type WolfRendererOptions = {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  imageUrl: string;
  depthUrl: string;
  onState(state: WolfRendererState): void;
};

export function selectWolfMode(capabilities: WolfCapabilities): WolfMode {
  return !capabilities.reducedMotion && !capabilities.mobile && capabilities.webgl ? 'enhanced' : 'static';
}

const VERTEX = `attribute vec2 a_position; attribute vec2 a_uv; varying vec2 v_uv; void main(){v_uv=a_uv;gl_Position=vec4(a_position,0.0,1.0);}`;
const FRAGMENT = `precision mediump float; uniform sampler2D u_image; uniform sampler2D u_depth; uniform vec2 u_pointer; varying vec2 v_uv; void main(){float d=texture2D(u_depth,v_uv).r-.5;vec2 uv=v_uv+u_pointer*d*.025;gl_FragColor=texture2D(u_image,uv);}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('shader allocation failed');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? 'shader compile failed';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function loadTexture(gl: WebGLRenderingContext, url: string) {
  return new Promise<WebGLTexture>((resolve, reject) => {
    const texture = gl.createTexture();
    if (!texture) return reject(new Error('texture allocation failed'));
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      resolve(texture);
    };
    image.onerror = () => {
      gl.deleteTexture(texture);
      reject(new Error(`image load failed: ${url}`));
    };
    image.src = url;
  });
}

export function createWolfRenderer(options: WolfRendererOptions): WolfRendererHandle {
  const gl = options.gl;
  let frame = 0;
  let visible = true;
  let released = false;
  let ready = false;
  let pointerX = 0;
  let pointerY = 0;
  const buffers: WebGLBuffer[] = [];
  const programs: WebGLProgram[] = [];
  const shaders: WebGLShader[] = [];
  const textures: WebGLTexture[] = [];
  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  try {
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
    shaders.push(vertex);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
    shaders.push(fragment);
    program = gl.createProgram();
    buffer = gl.createBuffer();
    if (!program || !buffer) throw new Error('WebGL resource allocation failed');
    programs.push(program);
    buffers.push(buffer);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'program link failed');
    }
  } catch (error) {
    for (const resource of buffers) gl.deleteBuffer(resource);
    for (const shader of shaders) gl.deleteShader(shader);
    for (const linkedProgram of programs) gl.deleteProgram(linkedProgram);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    throw error;
  }
  if (!program || !buffer) throw new Error('WebGL initialization failed');
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,0,0, 1,-1,1,0, -1,1,0,1, 1,1,1,1]), gl.STATIC_DRAW);
  const stride = 4 * Float32Array.BYTES_PER_ELEMENT;
  const position = gl.getAttribLocation(program, 'a_position');
  const uv = gl.getAttribLocation(program, 'a_uv');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, stride, 2 * Float32Array.BYTES_PER_ELEMENT);
  const pointer = gl.getUniformLocation(program, 'u_pointer');

  function draw() {
    if (released || !visible || !ready) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = Math.max(1, Math.floor(options.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(options.canvas.clientHeight * dpr));
    if (options.canvas.width !== width || options.canvas.height !== height) {
      options.canvas.width = width;
      options.canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.uniform2f(pointer, pointerX, pointerY);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    frame = window.requestAnimationFrame(draw);
  }

  void Promise.allSettled([loadTexture(gl, options.imageUrl), loadTexture(gl, options.depthUrl)])
    .then((results) => {
      const loaded = results.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
      if (released) {
        for (const texture of loaded) gl.deleteTexture(texture);
        return;
      }
      if (results.some((result) => result.status === 'rejected')) {
        for (const texture of loaded) gl.deleteTexture(texture);
        options.onState('failed');
        return;
      }
      const [image, depth] = loaded;
      if (!image || !depth) {
        options.onState('failed');
        return;
      }
      textures.push(image, depth);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, image);
      gl.uniform1i(gl.getUniformLocation(program, 'u_image'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depth);
      gl.uniform1i(gl.getUniformLocation(program, 'u_depth'), 1);
      ready = true;
      options.onState('active');
      draw();
    });

  return {
    setPointer(x, y) { pointerX = Math.max(-1, Math.min(1, x)); pointerY = Math.max(-1, Math.min(1, y)); },
    setVisible(nextVisible) {
      visible = nextVisible;
      window.cancelAnimationFrame(frame);
      if (!visible) {
        options.onState('paused');
      } else if (ready) {
        options.onState('active');
        draw();
      }
    },
    destroy() {
      if (released) return;
      released = true;
      window.cancelAnimationFrame(frame);
      for (const texture of textures) gl.deleteTexture(texture);
      for (const resource of buffers) gl.deleteBuffer(resource);
      for (const shader of shaders) gl.deleteShader(shader);
      for (const linkedProgram of programs) gl.deleteProgram(linkedProgram);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      options.onState('released');
    },
  };
}
```

- [ ] **Step 4: Wire progressive enhancement and lifecycle cleanup**

Replace `apps/web/src/features/formal-shell/wolf-stage.tsx` with a Client Component that:

```tsx
'use client';

/* eslint-disable @next/next/no-img-element -- picture selects fixed approved desktop/mobile assets */
import { useEffect, useRef, useState } from 'react';
import { createWolfRenderer, selectWolfMode } from './wolf-renderer';
import type { WolfRendererState } from './wolf-renderer';
import styles from './portal-shell.module.css';

export function WolfStage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<WolfRendererState>('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = window.matchMedia('(max-width: 760px)').matches;
    if (reducedMotion || mobile) {
      setState('failed');
      return;
    }
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true });
    if (selectWolfMode({ reducedMotion, mobile, webgl: Boolean(gl) }) === 'static' || !gl) {
      setState('failed');
      return;
    }

    let renderer: ReturnType<typeof createWolfRenderer>;
    try {
      renderer = createWolfRenderer({ canvas, gl, imageUrl: '/brand/wolf-desktop.png', depthUrl: '/brand/wolf-depth-desktop.png', onState: setState });
    } catch {
      setState('failed');
      return;
    }
    function onPointer(event: PointerEvent) {
      renderer.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * -2 + 1);
    }
    function onVisibility() { renderer.setVisible(document.visibilityState === 'visible'); }
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      renderer.destroy();
    };
  }, []);

  return (
    <figure className={styles.wolfStage} data-wolf-state={state === 'active' ? 'active' : 'static'}>
      <div className={styles.stageLabel}><span>THE GUARDIAN</span><span>{state === 'active' ? 'DEPTH ONLINE' : 'STATIC READY'}</span></div>
      <picture className={styles.wolfPicture}>
        <source media="(max-width: 760px)" srcSet="/brand/wolf-mobile.jpg" />
        <img src="/brand/wolf-desktop.png" width={2048} height={1200} alt="佩戴熔岩橙色扫描镜的黑色狼头" decoding="async" />
      </picture>
      <canvas ref={canvasRef} className={styles.wolfCanvas} data-wolf-canvas aria-hidden="true" />
      <figcaption><span>{state === 'active' ? 'MOVE TO READ DEPTH' : 'STATIC FIRST'}</span><span>WOLF / 01</span></figcaption>
    </figure>
  );
}
```

Append to `portal-shell.module.css`:

```css
.wolfCanvas { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; transition: opacity 420ms ease; }
.wolfStage[data-wolf-state="active"] .wolfCanvas { opacity: 1; }
.wolfStage[data-wolf-state="active"] .wolfPicture { opacity: 0; }
@media (max-width: 760px), (prefers-reduced-motion: reduce) { .wolfCanvas { display: none; } }
```

- [ ] **Step 5: Add browser assertions for one scene, static reduction and cleanup**

Append to `tests/e2e/formal-shell.spec.ts`:

```ts
test('keeps one portal wolf scene and unloads it before chat', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-wolf-state]')).toHaveCount(1);
  await expect(page.locator('[data-wolf-canvas]')).toHaveCount(1);
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.locator('[data-wolf-state]')).toHaveCount(1);
  await page.getByRole('button', { name: '游客体验' }).click();
  await expect(page).toHaveURL('/chat?identity=guest');
  await expect(page.locator('[data-wolf-state], [data-wolf-canvas]')).toHaveCount(0);
});

test('uses the static wolf under reduced motion without blocking navigation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('[data-wolf-state]')).toHaveAttribute('data-wolf-state', 'static');
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
});

test('falls back to the static wolf when WebGL is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, thisArg, args) {
        if (args[0] === 'webgl' || args[0] === 'experimental-webgl') return null;
        return Reflect.apply(target, thisArg, args);
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('[data-wolf-state]')).toHaveAttribute('data-wolf-state', 'static');
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
});
```

- [ ] **Step 6: Run renderer policy and lifecycle checks**

Run:

```powershell
corepack pnpm test:integration -- tests/integration/wolf-policy.test.ts
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-chromium --grep="wolf"
```

Expected: all commands exit `0`; policy tests report 4 passing cases; portal has one scene; chat has none; reduced motion remains navigable.

- [ ] **Step 7: Commit the renderer slice**

```powershell
git add -- apps/web/src/features/formal-shell/wolf-renderer.ts apps/web/src/features/formal-shell/wolf-stage.tsx apps/web/src/features/formal-shell/portal-shell.module.css tests/integration/wolf-policy.test.ts tests/e2e/formal-shell.spec.ts
git commit -m "feat: add progressive wolf stage"
```

---

### Task 6: Full Viewport, Privacy and Keyboard Acceptance

**Files:**
- Modify: `playwright.config.ts`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Consumes: all formal routes and the observable DOM/state contracts from Tasks 2–5.
- Produces: four exact viewport projects plus negative assertions for external network, browser persistence, browser errors, overflow and mobile focus behavior.

- [ ] **Step 1: Replace the Playwright projects with exact acceptance viewports**

Replace the `projects` array in `playwright.config.ts`:

```ts
projects: [
  { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
  { name: 'desktop-1024', use: { ...devices['Desktop Chrome'], viewport: { width: 1024, height: 1000 } } },
  { name: 'desktop-short-720', use: { ...devices['Desktop Chrome'], viewport: { width: 720, height: 500 } } },
  { name: 'mobile-390', use: { ...devices['Pixel 5'], viewport: { width: 390, height: 844 } } },
],
```

- [ ] **Step 2: Add a shared negative-observation helper to the E2E file**

Add below the imports in `tests/e2e/formal-shell.spec.ts`:

```ts
function observeBrowser(page: import('@playwright/test').Page, allowedOrigin: string) {
  const errors: string[] = [];
  const external: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== allowedOrigin) external.push(request.url());
  });
  return { errors, external };
}

async function expectNoOverflow(page: import('@playwright/test').Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

async function expectNoPersistence(page: import('@playwright/test').Page) {
  expect(await page.context().cookies()).toEqual([]);
  expect(await page.evaluate(async () => {
    let indexed = 0;
    let cacheEntries = 0;
    try {
      indexed = typeof indexedDB.databases === 'function' ? (await indexedDB.databases()).length : 0;
    } catch {
      indexed = 0;
    }
    try {
      cacheEntries = typeof window.caches === 'undefined' ? 0 : (await window.caches.keys()).length;
    } catch {
      cacheEntries = 0;
    }
    return { local: localStorage.length, session: sessionStorage.length, indexed, caches: cacheEntries };
  })).toEqual({ local: 0, session: 0, indexed: 0, caches: 0 });
}
```

- [ ] **Step 3: Add privacy, overflow and browser-error acceptance**

Append:

```ts
test('keeps every formal route local, ephemeral and overflow-free', async ({ page }, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') throw new Error('Playwright baseURL must be configured');
  const observed = observeBrowser(page, new URL(baseURL).origin);
  for (const route of ['/', '/login', '/chat?identity=guest', '/chat?identity=account']) {
    await page.goto(route);
    await expectNoOverflow(page);
  }
  for (const identity of ['guest', 'account']) {
    await page.goto(`/chat?identity=${identity}`);
    await page.getByRole('button', { name: /深蹲时膝盖/ }).click();
    await page.getByRole('button', { name: '发送' }).click();
    await expect(page.getByText('问答服务将在下一切片接入')).toBeVisible();
    await expectNoPersistence(page);
  }
  await page.goto('/login');
  await page.getByLabel('邮箱地址').fill('demo@wildforce.local');
  await page.getByLabel('验证码').fill('246810');
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expectNoPersistence(page);
  expect(observed.external).toEqual([]);
  expect(observed.errors).toEqual([]);
});
```

- [ ] **Step 4: Add exact desktop sidebar and mobile drawer tests**

Append:

```ts
test('collapses and restores the desktop sidebar', async ({ page }) => {
  const viewport = page.viewportSize();
  test.skip(!viewport || viewport.width <= 760);
  await page.goto('/chat?identity=account');
  const shell = page.locator('main[data-sidebar-state]');
  const sidebar = page.locator('#chat-sidebar');
  await expect(shell).toHaveAttribute('data-sidebar-state', 'expanded');
  expect(Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(272);
  await page.getByRole('button', { name: '收起会话栏' }).click();
  await expect(shell).toHaveAttribute('data-sidebar-state', 'collapsed');
  expect(Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(72);
  await page.getByRole('button', { name: '展开会话栏' }).click();
  await expect(shell).toHaveAttribute('data-sidebar-state', 'expanded');
});

test('contains and restores focus for the mobile conversation drawer', async ({ page }) => {
  const viewport = page.viewportSize();
  test.skip(!viewport || viewport.width > 760);
  await page.goto('/chat?identity=guest');
  const trigger = page.getByRole('button', { name: '会话' });
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: '会话历史' });
  await expect(drawer).toHaveAttribute('data-mobile-open', 'true');
  expect(Math.round((await drawer.boundingBox())?.width ?? 0)).toBe(288);
  await expect(page.getByRole('button', { name: '关闭会话栏' }).first()).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  expect(await drawer.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('button', { name: '关闭会话栏' }).last().click();
  await expect(trigger).toBeFocused();
});
```

- [ ] **Step 5: Run the full browser suite**

Run:

```powershell
corepack pnpm test:e2e
```

Expected: all four projects exit `0`; route flow, health, auth, chat, renderer, reduced motion, privacy, overflow, desktop sidebar and mobile drawer tests pass. A failure leaves this task incomplete and must be diagnosed before proceeding to the documentation task.

- [ ] **Step 6: Run the complete pre-documentation regression**

Run:

```powershell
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
git diff --check
```

Expected: every command exits `0`. Preserve the exact command output and Playwright test counts for Task 7 evidence.

- [ ] **Step 7: Commit the acceptance hardening**

```powershell
git add -- playwright.config.ts tests/e2e/formal-shell.spec.ts apps/web/src/features/formal-shell/chat-sidebar.tsx apps/web/src/features/formal-shell/chat-welcome.tsx
git commit -m "test: verify formal shell browser boundaries"
```

---

### Task 7: Architecture, Status and Final Evidence Synchronization

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `DESIGN.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Create: `docs/qa/2026-08-05-formal-shell-acceptance.md`

**Interfaces:**
- Consumes: only observed results from Tasks 1–6.
- Produces: durable implemented-state contracts without claiming real services, release readiness or deployment.

- [ ] **Step 1: Update the architecture contract to the executable shell**

Replace `ARCHITECTURE.md` sections `Current slice`, `Modules`, `Public interfaces`, request flow and failure behavior with text that includes these exact executable interfaces:

```md
## Current slice

The implemented formal-shell slice contains the branded `/` entry, complete local simulated `/login`, identity-aware `/chat` welcome shell and the retained strict `/api/health` endpoint. It contains no real authentication, persistent data, queue, knowledge retrieval, model call, object storage, external provider or production deployment.

## Formal shell modules

- `apps/web/src/app/(portal)`: server route group for `/` and `/login`; its layout owns one persistent `PortalShell`.
- `apps/web/src/features/formal-shell/contracts.ts`: pure identity normalization and local simulated-auth validation.
- `PortalShell` / `WolfStage`: static-first portal scene; releases listeners, animation frames, textures and WebGL context when the route group unmounts.
- `LoginExperience`: React-memory-only demonstration form; no network or browser persistence.
- `apps/web/src/app/chat/page.tsx`: server normalization of the untrusted identity query.
- `ChatWelcome` / `ChatSidebar`: welcome-only composer and accessible desktop/mobile navigation; no answer generation.

```ts
export type IdentityMode = 'guest' | 'account';
export function parseIdentityMode(value: string | string[] | undefined): IdentityMode;
export function validateMockAuth(input: MockAuthInput): MockAuthResult;
export function selectWolfMode(capabilities: WolfCapabilities): 'static' | 'enhanced';
export function createWolfRenderer(options: WolfRendererOptions): WolfRendererHandle;
```

## Formal shell flow

```text
GET / -> static brand and wolf -> optional WebGL enhancement -> OPEN
GET /login -> local React validation -> /chat?identity=account
Guest action -> /chat?identity=guest
GET /chat -> server identity normalization -> welcome-only chat shell
Leaving (portal) -> cancel frame/listeners -> delete WebGL resources -> lose context
```
```

Retain the existing package dependency direction and strict health interface unchanged.

- [ ] **Step 2: Update design and project status honestly**

In `DESIGN.md`, change the current-version sentence to state that the first formal shell is implemented and browser-verified, while ordinary answers remain the next independent slice. Do not remove the historical prototype evidence.

In `PROJECT_STATUS.md`, use these exact state statements only after Task 6 is green:

```md
首个正式页面外壳已实现：`/` 品牌入口、`/login` 本地模拟登录、`/chat?identity=guest|account` 聊天欢迎页和保留的 `/api/health` 健康接口。

这不代表真实认证、数据库持久化、知识检索、普通问答、模型编排、发布就绪或部署已经实现。
```

Move the formal-shell implementation out of `尚未开始`; keep ordinary question answering, real authentication, database, knowledge base, model and production release in that section.

- [ ] **Step 3: Make project-contract verification protect the implemented state**

Update `scripts/verify-project-contracts.mjs` so `assertHasLines('PROJECT_STATUS', ...)` requires the two exact statements from Step 2 and `assertHasLines('架构合同', ...)` requires the route-group, identity and no-persistence lines from Step 1. Add negative assertions:

```js
assert.doesNotMatch(status, /真实认证已实现|知识库已实现|问答服务已接入|发布就绪|已经部署|已部署/);
assert.match(architecture, /Formal runtime code may not import `prototypes\/`\./);
```

Run:

```powershell
node scripts/verify-project-contracts.mjs
```

Expected: exit `0` and output a new final line `✓ 正式页面外壳实现状态与非目标契约齐全`.

- [ ] **Step 4: Record observed QA evidence**

Create `docs/qa/2026-08-05-formal-shell-acceptance.md` after rerunning the commands. The document must list the actual commit, exact commands, exit codes, Playwright counts, four viewport results, observed local-only request result, empty storage result, reduced-motion result, wolf cleanup result, keyboard/drawer result, checks not run and remaining risks. If any required command is not exit `0`, record the failure and keep the slice unproved instead of writing a passing claim.

- [ ] **Step 5: Run the aggregate final gate from a clean application build**

Run:

```powershell
corepack pnpm verify
git diff --check
git status --short
```

Expected: `corepack pnpm verify` and `git diff --check` exit `0`; `git status --short` lists only the intended documentation, status and contract-check changes for this task.

- [ ] **Step 6: Review the final diff against the approved design**

Confirm all of the following from the diff and observed browser evidence:

```text
/ and /login share one portal scene
/chat contains no wolf canvas
identity query is demonstration state, not authorization
no fixed answer or source content exists
no external request or browser persistence exists
all four viewports pass
health and engineering gates remain green
status does not claim real services, release readiness or deployment
```

- [ ] **Step 7: Commit the synchronized evidence**

```powershell
git add -- ARCHITECTURE.md DESIGN.md PROJECT_STATUS.md scripts/verify-project-contracts.mjs docs/qa/2026-08-05-formal-shell-acceptance.md
git commit -m "docs: record formal shell acceptance"
```

## Final Delivery State

After every task and final gate passes, the allowed report is: the formal page shell is implemented, focused checks passed and regression checks passed. The project remains not release-ready and not deployed; real authentication, database, ordinary question answering, knowledge retrieval, model orchestration, provider credentials, domain, ICP filing and production resources remain absent or No-Go.
