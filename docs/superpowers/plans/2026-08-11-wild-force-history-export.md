# Wild Force History Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让账号演示用户下载包含 JSON 与 Markdown 的本地历史 ZIP，同时保持游客隔离和未来云端可替换边界。

**Architecture:** 在 `packages/history` 增加纯函数导出合同和无依赖 ZIP Store 编码器；`apps/web` 的 demo account runtime 只负责账号授权和活动历史读取，页面负责触发 Blob 下载与公告。导出模块不访问网络、浏览器存储或数据库。

**Tech Stack:** Node.js 24.15.0、TypeScript 6.0.3、Zod 4.4.3、Vitest 4.1.10、Next.js 16.2.12；不新增运行时依赖。

## Global Constraints

- 游客不可导出，跨账号和已删除会话必须失败闭合。
- JSON/Markdown 只包含当前账号可见的历史正文、来源和版本元数据。
- ZIP 使用 UTF-8、无压缩 Store 条目和 CRC-32，不产生临时文件。
- 不接入 Better Auth、PostgreSQL、Cookie、云端接口、外部来源或模型。
- 任何导出失败不得清除当前聊天状态；下载后释放 Blob URL。

---

### Task 1: 定义导出合同与纯函数编码器

**Files:**
- Create: `packages/history/src/export.ts`
- Create: `packages/history/src/export.test.ts`
- Modify: `packages/history/package.json`

**Interfaces:**
- `buildHistoryExport(input: { actor: HistoryActor; conversations: readonly ConversationRecord[]; exportedAt: string }): HistoryExportArtifact`
- `HistoryExportArtifact = { filename: string; mimeType: 'application/zip'; bytes: Uint8Array; json: string; markdown: string }`
- `HistoryExportError.code` 为 `unauthorized | invalid-history`。

- [x] 写失败测试：游客、跨账号、删除记录、非法时间和重复轮次拒绝；空历史成功；ZIP 可解码并包含两个文件。
- [x] 运行 `corepack pnpm exec vitest run packages/history/src/export.test.ts`，验证 ZIP 内容与授权边界。
- [x] 实现严格 Zod 解析、JSON/Markdown 序列化、CRC-32 和 Store ZIP 编码。
- [x] 运行同一 focused 测试并确认通过。

### Task 2: 接入账号演示运行时

**Files:**
- Modify: `apps/web/src/features/formal-shell/demo-account-runtime.ts`
- Create: `tests/integration/demo-account-export.test.ts`

**Interfaces:**
- `exportDemoAccountHistory(input: { exportedAt?: string }): Promise<HistoryExportArtifact>`

- [x] 写游客拒绝、跨账号隔离、删除隔离和重复导出稳定性的集成测试。
- [x] 运行 `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/demo-account-export.test.ts`，验证账号导出边界。
- [x] 通过已建立的 account actor 读取活动历史并调用 `buildHistoryExport`，不新增存储。
- [x] 运行 focused 集成测试并确认通过。

### Task 3: 接入聊天页下载体验

**Files:**
- Modify: `apps/web/src/features/formal-shell/chat-sidebar.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.tsx`
- Modify: `apps/web/src/features/formal-shell/chat-welcome.module.css`
- Modify: `tests/e2e/formal-shell.spec.ts`

**Interfaces:**
- 账号侧栏显示按钮 `导出历史`；游客 DOM 不包含该按钮。
- 成功下载触发 `download` 文件名并公告；异常公告 `导出失败，请稍后重试`。

- [x] 写桌面/移动账号入口、游客无入口和下载失败 E2E 断言。
- [x] 实现内存 Blob 下载、对象 URL 清理和失败状态保留。
- [x] 运行 focused Playwright 用例，四视口至少覆盖桌面和移动账号路径。

### Task 4: 同步文档与聚合门槛

**Files:**
- Modify: `ARCHITECTURE.md`
- Modify: `PROJECT_STATUS.md`
- Modify: `scripts/verify-project-contracts.mjs`
- Modify: this plan

- [x] 记录导出格式、授权边界、No-Go 范围和实际测试数量。
- [x] 运行 `corepack pnpm verify:prototype && git diff --check`。
- [x] 运行 `corepack pnpm verify`，实际输出为单元 245/245、集成 137/137、E2E 82 通过 / 34 跳过（共 116），聚合门槛退出 0。
