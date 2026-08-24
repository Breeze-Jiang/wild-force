# Wild Force Explicit Feedback Contract

## Goal

在不接入真实账号、数据库、模型或外部反馈服务的前提下，固化用户主动提交回答反馈时的严格载荷边界，避免 UI、Route Handler 和后续持久化 adapter 各自定义一套不一致的字段。

## Scope and non-goals

- 提供 `@wild-force/contracts/feedback` 的严格 Zod schema 和 TypeScript 类型；
- 支持点赞与点踩；点踩必须选择至少一个批准原因：内容错误、依据不足、没有回答问题、难以理解、存在风险；
- 载荷只允许携带当前问题、回答、来源、模型版本、知识版本和用途确认；
- 限制用户文本、来源数量、来源协议、知识版本和反馈原因重复；
- 点赞不能携带点踩原因或补充说明；
- 不创建反馈表，不上传反馈，不保存聊天正文，不接入账号、权限、审计或跨设备历史；
- 页面反馈载荷构建器只在上传边界前执行合同校验，不改变当前回答页的页面内存行为。

## Acceptance evidence

- `corepack pnpm exec vitest run packages/contracts/src/feedback.test.ts`
- `corepack pnpm --filter @wild-force/contracts typecheck`
- `corepack pnpm verify && git diff --check`

## Status

- [x] Strict feedback submission schema and reason semantics
- [x] Negative tests for purpose acknowledgement, unsafe links, unknown fields and size limits
- [x] Page-memory payload builder maps live citations and validates before any I/O
- [x] Formal answer metadata reaches the reducer and low-noise answer operations UI
- [x] Browser coverage for metadata display, purpose/reason validation, page-memory announcement and no persistence
- [x] Provider-neutral in-memory repository/service with atomic feedback + audit semantics
- [x] Page payload to service-boundary integration coverage for account and guest actors
- [x] Formal demo account wiring to the provider-neutral feedback service; guest feedback remains page-memory-only
- [ ] Feedback upload adapter (requires account, privacy, authorization, audit and database approval)
- [ ] Durable feedback storage and authorized review workflow
