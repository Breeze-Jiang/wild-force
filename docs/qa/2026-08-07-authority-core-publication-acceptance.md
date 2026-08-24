# authority-core 发布剖面验收记录

## 范围

本切片新增 `authority-core` 发布剖面，先发布权威官方来源链；抖音创作者内容和动作演示仍保留在候选图，不进入核心快照。

## 已观察通过

```text
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm verify:structure
git diff --check
```

- 单元测试：160 项通过；
- 集成测试：78 项通过；
- 新增 authority-core 合成发布验收：通过；
- 新增 CLI 集成验收：通过。合成核心快照 `creators=[]`、`actionDemos=[]`，官方内容全部为 `origin.kind=source`，并能被 profile-aware published 校验重新验证。
- 快照 manifest 强制记录 `publicationProfile`；发布指针切换失败时会清理已落地的新版本目录，避免出现未激活孤儿版本。

## 当前 No-Go

真实候选包执行：

```text
corepack pnpm knowledge:validate --candidate --profile authority-core
```

结果为退出 1，原因是当前 25 条来源仍为 `candidate`，官方内容和结论链尚未完成逐条人工审核，因此核心剖面没有有效 admitted 来源和主题覆盖。该失败是预期的安全门槛，未创建 `active.json`，也未把抖音候选内容伪装成正式资料。

`corepack pnpm verify` 的单元、集成、类型、构建和结构部分通过；E2E 部分仍为 No-Go，因为聊天页已迁移到自由问答 `/api/chat`，旧 `formal-shell.spec.ts` 仍断言固定演示回答和来源按钮。该问题与本切片无关，但必须在真实模型/快照接入前迁移验收合同。

## 下一步

由真实审核人逐条确认 25 条权威来源、对应官方内容、13 条结论及证据关系后，再执行：

```text
corepack pnpm knowledge:validate --candidate --profile authority-core
corepack pnpm knowledge:publish --version YYYY-MM-DD.N --profile authority-core
corepack pnpm knowledge:validate --published
```

抖音内容继续走独立的 creator-supplement 审核和发布流程。
