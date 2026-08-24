# 野性力量 shadcn/ui 组件采用实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在保留野性力量视觉基线和业务行为的前提下，用项目自有的 shadcn/ui 风格组件替换登录、聊天、模型配置和知识检索页面的重复手写交互。

**Architecture:** 在 `apps/web/src/components/ui/` 建立项目自有的 Radix + CVA 基础组件，统一通过 `cn()` 合并类名，并用现有 CSS Modules/Design Token 适配视觉。页面只替换交互组件，不改变现有状态机、API 调用和页面布局；Dialog、AlertDialog、Sheet 的焦点行为交给 Radix 管理。

**Tech Stack:** React 19、Next.js 16、TypeScript 6、Radix UI primitives、class-variance-authority、clsx、现有 CSS Modules、Vitest、Playwright。

## Global Constraints

- 保留骨白画布、煤黑文字、发丝线、熔岩橙焦点色、椭圆按钮和低噪音聊天布局。
- 不修改原始落地页源码、狼头 Canvas/WebGL、落地页过渡和品牌入口结构。
- 不使用 Tailwind 重写现有页面，不引入完整 UI 框架或 CSS 重置。
- API Key 不写入浏览器持久化介质、Cookie 值、模型目录或响应。
- 不改变认证、历史、知识库、模型配置、聊天 API 和状态机。
- 组件迁移完成后删除对应不可达手写交互代码和重复样式。
- 每个页面迁移后运行受影响测试，最后运行完整质量门槛。

---

### Task 1: 安装 shadcn 基础依赖与建立组件工具

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Create: `apps/web/src/components/ui/utils.ts`
- Create: `apps/web/src/components/ui/ui-contract.test.ts`

**Interfaces:**
- Produces `cn(...inputs: ClassValue[]): string`，供所有 UI 组件和页面类名合并使用。
- Produces pinned dependencies: `@radix-ui/react-slot`, `@radix-ui/react-dialog`, `@radix-ui/react-alert-dialog`, `@radix-ui/react-checkbox`, `@radix-ui/react-select`, `@radix-ui/react-tooltip`, `class-variance-authority`, `clsx`。

- [x] **Step 1: Write the failing contract test**

```ts
import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('ui utilities', () => {
  it('merges falsy and conditional class values', () => {
    expect(cn('wf-button', false && 'hidden', undefined, 'wf-focus')).toBe('wf-button wf-focus');
  });
});
```

- [x] **Step 2: Run the focused test and confirm it fails**

Run: `corepack pnpm exec vitest run apps/web/src/components/ui/ui-contract.test.ts`

Expected: FAIL because `./utils` does not exist.

- [x] **Step 3: Install the exact dependencies and implement `cn`**

Run: `corepack pnpm add --filter @wild-force/web @radix-ui/react-slot @radix-ui/react-dialog @radix-ui/react-alert-dialog @radix-ui/react-checkbox @radix-ui/react-select @radix-ui/react-tooltip class-variance-authority clsx`

Create `utils.ts`:

```ts
import type { ClassValue } from 'clsx';
import clsx from 'clsx';

export function cn(...inputs: ClassValue[]): string {
  return clsx(inputs);
}
```

- [x] **Step 4: Run the focused test and dependency typecheck**

Run: `corepack pnpm exec vitest run apps/web/src/components/ui/ui-contract.test.ts && corepack pnpm typecheck`

Expected: PASS.

- [x] **Step 5: Run formatting and inspect the lockfile diff**

Run: `corepack pnpm format:check && git diff -- package.json apps/web/package.json pnpm-lock.yaml`

Expected: only the approved UI dependencies and lockfile entries change.

### Task 2: Build branded primitive components

**Files:**
- Create: `apps/web/src/components/ui/button.tsx`
- Create: `apps/web/src/components/ui/input.tsx`
- Create: `apps/web/src/components/ui/textarea.tsx`
- Create: `apps/web/src/components/ui/select.tsx`
- Create: `apps/web/src/components/ui/checkbox.tsx`
- Create: `apps/web/src/components/ui/badge.tsx`
- Create: `apps/web/src/components/ui/skeleton.tsx`
- Create: `apps/web/src/components/ui/tooltip.tsx`
- Create: `apps/web/src/components/ui/primitives.module.css`
- Modify: `apps/web/src/components/ui/ui-contract.test.ts`

**Interfaces:**
- `Button` supports `variant: 'primary' | 'outline' | 'ghost' | 'danger'`, `size: 'sm' | 'md' | 'icon'`, `asChild`, native button props and `data-disabled` styling.
- `Input`, `Textarea` forward refs and preserve all native form props.
- `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem` wrap Radix Select and expose the normal controlled API.
- `Checkbox` wraps Radix Checkbox with a visible checked indicator and native label compatibility.
- `Badge` supports `kind: 'neutral' | 'energy' | 'danger' | 'supplement'`.
- `Skeleton` renders an accessible loading placeholder with `aria-hidden` by default.
- `TooltipProvider`, `Tooltip`, `TooltipTrigger`, `TooltipContent` wrap Radix Tooltip without changing page layout.

- [x] **Step 1: Add DOM contract tests for variants and form forwarding**

Test requirements:

```ts
expect(render(<Button variant="primary">保存</Button>)).toHaveAttribute('data-variant', 'primary');
expect(render(<Input aria-invalid />)).toHaveAttribute('aria-invalid', 'true');
expect(render(<Textarea name="question" />)).toHaveAttribute('name', 'question');
```

- [x] **Step 2: Implement the components with Radix primitives and `forwardRef`**

Use CSS variables from `primitives.module.css`:

```css
.button { border: 1px solid var(--wf-line-strong); border-radius: 999px; }
.primary { background: var(--wf-ink); color: var(--wf-paper); }
.primary:hover { background: var(--wf-energy); border-color: var(--wf-energy); }
.outline { background: transparent; color: var(--wf-ink); }
.danger { border-color: var(--wf-danger); color: var(--wf-danger); }
.focus:focus-visible { outline: 2px solid var(--wf-energy); outline-offset: 2px; }
```

Use `data-state` from Radix for Select, Checkbox and Tooltip states. Do not add application state to these primitives.

- [x] **Step 3: Run component tests and lint**

Run: `corepack pnpm exec vitest run apps/web/src/components/ui/ui-contract.test.ts && corepack pnpm lint && corepack pnpm typecheck`

Expected: PASS with no new accessibility lint errors.

### Task 3: Add branded Dialog, AlertDialog and Sheet

**Files:**
- Create: `apps/web/src/components/ui/dialog.tsx`
- Create: `apps/web/src/components/ui/alert-dialog.tsx`
- Create: `apps/web/src/components/ui/sheet.tsx`
- Create: `apps/web/src/components/ui/overlay-contract.test.tsx`
- Create: `apps/web/src/components/ui/overlays.module.css`

**Interfaces:**
- Dialog exports `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogClose`.
- AlertDialog exports the equivalent alert-dialog primitives and requires an explicit cancel/action pair.
- Sheet exports `Sheet`, `SheetTrigger`, `SheetContent`, `SheetHeader`, `SheetTitle`, `SheetDescription`, `SheetClose` with `side: 'left' | 'right'`.
- All overlays use Radix focus management, close on Escape, and restore focus to the trigger.

- [x] **Step 1: Write overlay behavior tests**

Cover: open by trigger, title/description semantics, Escape close, focus restoration, alert cancel/action labels, Sheet left-side rendering.

- [x] **Step 2: Implement the Radix wrappers and branded overlay CSS**

Use `data-state='open'` and `data-side` for transitions. Keep overlay opacity low and borders thin; no default shadcn shadow stack.

- [x] **Step 3: Run focused overlay tests**

Run: `corepack pnpm exec vitest run apps/web/src/components/ui/overlay-contract.test.tsx && corepack pnpm typecheck && corepack pnpm lint`

Expected: PASS.

### Task 4: Migrate model settings page

**Files:**
- Modify: `apps/web/src/features/formal-shell/model-settings-page.tsx`
- Modify: `apps/web/src/features/formal-shell/model-settings-page.module.css`
- Modify: `apps/web/src/features/formal-shell/model-settings-client.ts` only if prop typing requires no behavior change
- Modify: `tests/e2e/formal-shell.spec.ts` for selector and keyboard assertions

**Interfaces:**
- Keep `ModelSettingsPage` props and `model-settings-client` functions unchanged.
- Replace native inputs/buttons with branded `Input`, `Button`, `Textarea` only where present; use `Tooltip` for the show/hide key action if icon-only treatment is introduced.

- [x] **Step 1: Add regression assertions before migration**

Assert save redirect, model default selection, delete availability for a no-key local model, and 390px `scrollWidth === clientWidth`.

- [x] **Step 2: Replace controls and map existing CSS classes to primitive variants**

Preserve labels, placeholders, `required`, `type`, `autoComplete`, status text and disabled behavior. Do not put API key into any new storage.

- [x] **Step 3: Remove unreachable duplicate button/input styles**

Keep layout-specific `.page`, `.header`, `.panel`, `.actions` rules; remove only rules replaced by primitive component styles.

- [x] **Step 4: Run focused page validation**

Run: `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "model|settings" && corepack pnpm typecheck && corepack pnpm lint`

Expected: PASS.

### Task 5: Migrate login controls and contact dialog

**Files:**
- Modify: `apps/web/src/features/formal-shell/login-experience.tsx`
- Modify: `apps/web/src/features/formal-shell/login-experience.module.css`
- Modify: `apps/web/src/features/formal-shell/contact-dialog.tsx`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Keep `validateMockAuth`, `submitEmailPasswordAuth`, `probeAuthRuntime` and router behavior unchanged.
- Replace manual contact dialog with `Dialog`; retain `contactButtonRef` focus restoration through Radix trigger semantics.

- [x] **Step 1: Add keyboard and validation regression assertions**

Cover email/password failure focus, guest route, contact dialog Escape close, and reduced-motion rendering.

- [x] **Step 2: Replace form controls with `Button`, `Input`, `Badge` and `Dialog`**

Keep channel/method switches as accessible pressed buttons; style through `Button variant="ghost"` or a dedicated `toggle` class rather than native radio markup.

- [x] **Step 3: Remove duplicate dialog focus trap and obsolete styles**

Delete only manual `dialogRef`, `titleRef`, `showModal/close` effect and focus-specific CSS that Radix now owns. Keep page-level pointer and wolf-stage behavior unchanged.

- [x] **Step 4: Run login browser checks**

Run: `node scripts/verify-login-prototypes.mjs && corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "login|contact"`

Expected: PASS.

### Task 6: Migrate knowledge search controls

**Files:**
- Modify: `apps/web/src/features/knowledge/knowledge-search.tsx`
- Modify: `apps/web/src/features/knowledge/knowledge.module.css`
- Modify: `apps/web/src/features/knowledge/knowledge-result.tsx` only for Badge mapping if needed
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Keep `KnowledgeSearchRequest`, response parsing, abort/generation guards and `KnowledgeResult` unchanged.

- [x] **Step 1: Add result/loading/empty-state regression assertions**

Cover empty query focus, loading text, topic/movement controlled values, and result/error state transitions.

- [x] **Step 2: Replace query input, selects, submit button and loading line**

Use `Input`, `Select`, `Button`, `Skeleton`, and `Badge`; preserve `aria-describedby`, `aria-invalid`, `aria-busy` and live status.

- [x] **Step 3: Run knowledge page checks**

Run: `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "knowledge" && corepack pnpm typecheck && corepack pnpm lint`

Expected: PASS and no mobile overflow.

### Task 7: Migrate chat composer, feedback dialog and delete confirmation

**Files:**
- Modify: `apps/web/src/features/formal-shell/chat-composer.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-sidebar.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-transcript.tsx`
- Modify: `apps/web/src/features/formal-shell/live-answer-actions.tsx`
- Modify: `apps/web/src/features/formal-shell/answer-actions.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Keep `ChatComposerProps`, `ChatWelcome` callbacks, answer reducer actions, history clients and feedback submission contracts unchanged.
- Use `Button`, `Textarea`, `Select`, `Badge`, `Dialog`, `AlertDialog`, `Skeleton` at render boundaries only.

- [x] **Step 1: Add chat behavior assertions before migration**

Cover send/stop, model selection and settings navigation, answer feedback validation, delete cancel/confirm, generation skeleton and answer metadata.

- [x] **Step 2: Replace composer and status controls**

Preserve the current textarea max length and inline error; use `Textarea` and branded `Button` variants. Use `Badge` for model/source status without changing copy.

- [x] **Step 3: Replace feedback dialog and delete confirmation**

Use `Dialog` for feedback with Radix Checkbox items and `AlertDialog` for deletion. Remove `trapFocus` calls only after the new overlay tests and browser checks pass.

- [x] **Step 4: Replace loading placeholders with `Skeleton`**

Keep answer stream state and text announcements unchanged; Skeleton must remain decorative while the live status carries the readable state.

- [x] **Step 5: Run chat browser checks**

Run: `node scripts/verify-chat-prototype.mjs && corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "chat|feedback|history"`

Expected: PASS across desktop and mobile viewports.

### Task 8: Replace mobile sidebar with Sheet

**Files:**
- Modify: `apps/web/src/features/formal-shell/chat-sidebar.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Delete only after migration: `apps/web/src/features/formal-shell/focus-trap.ts`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- Keep `ChatSidebar` props, `collapsed`, `mobileOpen`, `onCloseMobile`, `mobileToggleRef` and desktop layout behavior unchanged.
- Mobile mode uses `Sheet side="left"`; desktop mode remains the existing inline sidebar.

- [x] **Step 1: Add mobile Sheet assertions**

Cover opening from the session button, overlay close, Escape close, focus return, and desktop collapse/expand round trip.

- [x] **Step 2: Render Sheet only for mobile mode**

Avoid mounting two interactive copies of the same conversation controls at once; use the existing conversation callbacks and one shared content renderer.

- [x] **Step 3: Remove manual focus trap only after browser pass**

Delete `focus-trap.ts` only when no import remains and TypeScript confirms it is unreachable.

- [x] **Step 4: Run mobile and desktop checks**

Run: `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --grep "sidebar|drawer|mobile" && corepack pnpm typecheck && corepack pnpm lint`

Expected: PASS with no horizontal overflow.

### Task 9: Final cleanup, documentation and quality gate

**Files:**
- Modify: `DESIGN.md`
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `README.md`
- Modify: `scripts/verify-project-contracts.mjs` only if a new documented contract is required

**Interfaces:**
- Document the branded shadcn component boundary and the rule that primitives may evolve independently from page state machines.

- [x] **Step 1: Search for removed manual overlay/focus code**

Run: `rg "trapFocus|showModal|dialogRef|dialogBackdrop|modelSetup" apps/web/src`

Expected: no unreachable migration leftovers except explicitly retained native platform behavior documented in the architecture.

- [x] **Step 2: Update design and architecture records**

Record the component directory, Radix focus ownership, page migration status and non-goals. Keep `DESIGN.md` as the visual source of truth.

- [x] **Step 3: Run the complete quality gate**

Run:

```cmd
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm db:check
corepack pnpm verify:production-access
corepack pnpm build
corepack pnpm test:e2e
corepack pnpm verify:structure
corepack pnpm verify:prototype
corepack pnpm verify-project-contracts
git diff --check
```

Expected: all commands exit 0; no API, knowledge, authentication, history, model configuration or landing-page regressions.

- [x] **Step 4: Capture final browser evidence**

Capture 1440px and 390px screenshots for `/login`, `/chat?identity=guest`, `/knowledge` and `/settings/models`; verify `scrollWidth === clientWidth`, keyboard Escape/focus restoration, and reduced-motion behavior.

## Final implementation checkpoint (2026-08-24)

- Tasks 1-9 are complete: the model settings, login, knowledge search, chat, feedback, history deletion and mobile sidebar surfaces use the project-owned shadcn/Radix primitives without changing their application state contracts.
- A final requirement audit moved the model settings return link through `Button asChild`, preserving native link navigation while completing the specified return-button replacement. Its E2E coverage verifies the primitive marker, Enter activation, and desktop/mobile layout.
- The source boundary check passes for 48 feature files. No native business-layer `<button>`, `<input>`, `<textarea>`, `<select>`, `<dialog>` or manual focus trap remains.
- Primitive contracts now render the actual React/Radix components instead of reading source strings. Eight render contracts cover form forwarding, variants, Select/Checkbox state, branded status primitives, and closed Dialog/AlertDialog/Sheet triggers; Vitest collects both `.test.ts` and `.test.tsx`.
- Dialog and AlertDialog now share `@radix-ui/react-dialog` `1.1.15`, preventing split overlay contexts. Contact, feedback and deletion flows pass Escape-close and trigger-focus-restoration coverage.
- Mobile chat hides the inline desktop sidebar at 390px and uses the Sheet copy only; open, close, Escape and focus restoration are covered without horizontal overflow.
- Contact Dialog and mobile Sheet coverage now runs under reduced-motion emulation, directly asserts that overlay animation is disabled, and retains Tab/Escape/focus-restoration checks.
- The complete `corepack pnpm verify` gate passes: 394/394 unit tests, 193/193 integration tests, and 115 E2E tests passed with 85 viewport-conditional skips. Formatting, lint, typecheck, database structure, production No-Go, two production builds, formal structure, UI boundary and prototype contracts also pass.
- Final evidence is stored in `artifacts/screenshots/shadcn-acceptance/`: 1440px and 390px captures for login, guest chat, knowledge search and model settings. All eight captures report no horizontal overflow.
- This checkpoint completes the local shadcn/ui migration and acceptance only. Production access, cloud rollout and the remaining No-Go items in `PROJECT_STATUS.md` are unchanged.
