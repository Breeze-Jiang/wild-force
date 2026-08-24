# Wild Force Provider-Neutral Conversation History

## Goal

在不接入真实 Better Auth、PostgreSQL、Cookie 或云端服务的前提下，固化登录用户会话历史的项目自有记录、授权和失败语义，为后续真实持久化提供可替换合同。

## Scope and non-goals

- 定义会话摘要、问答轮次、回答来源与版本元数据的存储边界；
- 只允许账号 actor 读取、重命名、追加和删除自己的会话；
- 访客、跨账号访问、已删除会话和空标题均失败闭合；
- 删除立即从正常读取结果中消失，但当前内存 fake 不模拟 7 天/30 天物理清除；
- 通过 provider-neutral `withTransaction` 保证追加问答轮次与会话更新时间原子提交；
- 实现防御性复制、重复 turn ID/会话 ID 拒绝、事务冲突和失败回滚测试；
- 不接入真实认证、数据库、导出下载、跨设备 API、Cookie 或浏览器持久化。

## Acceptance evidence

- `corepack pnpm exec vitest run packages/history/src/repository.test.ts packages/history/src/service.test.ts`
- `corepack pnpm exec vitest run --config vitest.integration.config.ts tests/integration/formal-session-runtime.test.ts`
- `corepack pnpm exec playwright test tests/e2e/formal-shell.spec.ts -g "adds a completed account answer|renames and confirms deletion" --workers=2`
- `corepack pnpm --filter @wild-force/history typecheck`
- `corepack pnpm verify && git diff --check`

## Status

- [x] History record and repository contracts
- [x] Account-scoped service orchestration
- [x] Atomic append/rename/delete and negative tests
- [x] Page completed-turn builder and service-boundary integration coverage
- [x] Formal provider-neutral auth/history runtime wiring with in-memory fakes
- [x] Completed-answer append, sidebar count, rename and confirmed delete browser slice
- [ ] Real authenticated Cookie/database adapter (requires separate approval)
