# Wild Force Demo Quota Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将已批准的游客/账号限额策略接入当前本地演示聊天，并在达到限额时显示剩余时间，同时保持真实认证与持久化 No-Go。

**Architecture:** `packages/auth` 继续提供纯 `evaluateQuota` 策略；`apps/web` 新增客户端模块内存 demo adapter，按 `guest`/`account` 维护演示窗口和幂等键。ChatWelcome 在发送前调用 adapter，重试不重复计数，拦截只发生在演示 UI，不改变 `/api/chat` 的生产授权边界。

**Tech Stack:** Node.js 24.15.0、TypeScript 6.0.3、React 19.2.8、Vitest 4.1.10、Playwright；不新增运行时依赖，不写 Cookie/Local Storage/数据库。

## Global Constraints

- 游客演示上限 10 次/小时，账号演示上限 50 次/24 小时；窗口恢复时间必须显示。
- 同一 `clientRequestId` 只计一次；失败、停止后的重试不重复计数。
- 配额状态只在当前页面模块内存中存在，刷新或新页面清空；文案必须标注“本地演示限额”。
- 真实认证、服务端限流、跨设备共享和生产审计仍未实现，不得宣称此切片提供生产安全保障。

---

### Task 1: 建立客户端 demo quota adapter

**Files:**
- Create: `apps/web/src/features/formal-shell/demo-quota-runtime.ts`
- Create: `tests/integration/demo-quota-runtime.test.ts`

**Interfaces:**
- `consumeDemoQuota(input: { identity: IdentityMode; idempotencyKey: string; now?: string }): DemoQuotaResult`
- `getDemoQuotaStatus(input: { identity: IdentityMode; now?: string }): DemoQuotaStatus`

- [x] 测试首次计数、重复键不计数、达到上限、窗口过期重置、非法时间和空键失败。
- [x] 实现窗口初始化、过期重建和 `evaluateQuota` 调用，返回稳定中文恢复时间字段。
- [x] 运行 focused Vitest 与 Web typecheck。

### Task 2: 接入 ChatWelcome 发送前守门

**Files:**
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `apps/web/src/features/formal-shell/chat-composer.tsx` (only if status slot is needed)

**Interfaces:**
- 发送成功后显示“本地演示限额 · 剩余 N 次 · HH:MM 恢复”。
- 被拦截时不发送 `/api/chat`，显示“本地演示限额已用尽”。

- [x] 添加 UI 状态测试，确保拦截不启动生成且重试不重复计数。
- [x] 保持游客/账号现有会话、反馈和导出行为不变。

### Task 3: 浏览器边界验收

**Files:**
- Modify: `tests/e2e/formal-shell.spec.ts`

- [x] 桌面测试消费游客演示限额并断言第 11 次被拦截、页面无外部请求。
- [x] 账号路径断言初始为 50 次，重试不改变剩余次数。
- [x] 运行 focused Playwright，至少覆盖一个桌面和一个移动视口。

### Task 4: 文档与聚合门槛

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`

- [x] 记录 demo-only 限额边界和真实生产 No-Go。
- [x] 运行 `corepack pnpm verify` 与 `git diff --check`，以实际统计更新文档。

## Observed focused checks

- `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/demo-quota-runtime.test.ts` — 4/4 passed.
- `corepack pnpm --filter @wild-force/web typecheck` — passed.
- `corepack pnpm lint` — passed.
- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=desktop-1440 --grep "enforces the local guest demo quota|shows the account quota"` — 2/2 passed.
- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts --project=mobile-390 --grep "shows the account quota"` — 1/1 passed.
- `corepack pnpm verify` — format 209 files, unit 245/245, integration 141/141, build passed, E2E 85 passed/39 skipped (124 total), structure/prototype/contracts passed.
- `git diff --check` — passed; Git only reported existing LF→CRLF normalization warnings.
