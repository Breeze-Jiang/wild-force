# 野性力量项目状态

## 当前阶段

项目已完成第 6 步“建立轻量架构与可验证工程地基”。已批准的精确版本、单仓边界、北京正式环境、EdgeOne 模拟环境、PostgreSQL/pgvector、Better Auth、pg-boss、COS 和百炼模型选择已记录在 `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`；当前仓库已经用首个端到端切片证明正式工程可安装、可校验、可构建并可由真实浏览器观察。2026-08-05 已批准首个正式页面外壳迁移设计，下一步是在实施计划获批后迁移品牌入口、本地模拟登录和聊天欢迎页。

这不代表完整产品页面、真实认证、数据库、知识库、搜索或模型已经实现，也不代表项目可以发布或部署。

## 正式工程地基

已建立 Node.js `24.15.0` / pnpm `11.20.0` 单仓、Next.js Web 外壳、Zod 健康合同、Design Token、Vitest/Playwright 和聚合质量门槛。此状态只表示工程地基已实现并通过本地回归，不表示真实认证、数据库、知识库、模型、发布或部署已完成。

## 已完成

- 产品和 Agent 名称统一为“野性力量 / 阿野”。
- 产品合同已确认默认游客、可选登录、白名单注册、登录后云端历史，以及删除/注销后的 7 天主库、30 天备份清除时限。
- 正式工程边界已批准：管理员默认不能查看聊天正文；日志、删除、导出、地域、限额、成本、性能、可用性和 No-Go 门槛均有可观察契约。
- 正式技术栈已批准：Node.js `24.15.0`、pnpm `11.20.0`、Next.js `16.2.12`、React `19.2.8`、TypeScript `6.0.3`、ESLint `9.39.5` 及核心数据、认证、任务、存储和模型选择已锁定；初始候选 TypeScript `7.0.2` / ESLint `10.8.0` 因实装 peer 约束冲突已被拒绝。
- A 版以原源码落地页开场，运行时显示 `WILD FORCE`，由 `OPEN` 进入同风格登录门；狼头连续镜头、加载品牌和单重型场景冻结/恢复已完成 Chromium 验收。
- A 版登录或游客演示完成后会进入聊天欢迎页；身份通过 `guest | account` 显式 URL 枚举传递，缺失或非法值降级为游客，退出或游客选择登录会返回登录门。
- B 版保留独立结构和静态降级；A/B 两版模拟邮箱/手机、密码/验证码、白名单提示和游客入口均完成本地验收。
- 后续页面视觉统一沿用 A 版的骨白、煤黑、窄体英文、发丝线、椭圆按钮和少量熔岩橙；聊天区降低视觉噪音，不复用狼头或持续 WebGL。
- `prototypes/chat-a/` 已覆盖 7 个可刷新恢复的状态：欢迎、普通回答、生成中、失败重试、矛盾观点、安全边界和模型补充。
- 桌面侧栏支持 272px / 72px 往返；收起后侧栏轨道和正文顶部都保留展开入口。
- 会话演示支持重命名、删除取消与确认；反馈支持空原因校验、选择原因、提交和焦点恢复；账户菜单支持游客、登录和退出演示。
- 390px 移动端使用 288px 模态会话抽屉，支持遮罩、关闭、Escape、焦点循环和关闭后焦点恢复；游客仍可新建对话但看不到历史。
- `scripts/verify-chat-browser.mjs` 会启动临时本地服务器并真实验证桌面/移动登录与游客跨页流程、刷新、退出、非法身份降级，以及 1440×1000、1024×1000、720×500、390×844、7 个聊天状态、生成/重试、来源、反馈、会话、低动效和页面错误。
- 完整聊天验收截图已实际写入 `artifacts/screenshots/`；观察记录见 `docs/qa/2026-07-31-chat-a-acceptance.md`。
- 产品负责人已于 2026-08-05 确认参考源码与狼头图片可以用于正式产品。
- 首个正式页面外壳迁移设计已批准，记录在 `docs/superpowers/specs/2026-08-05-wild-force-formal-shell-migration-design.md`；当前尚未开始实现。

## 已验证质量门槛

以下命令在当前工作树已观察到退出 0：

```text
corepack pnpm format:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm test:integration
corepack pnpm db:check
corepack pnpm build
corepack pnpm test:e2e
corepack pnpm test:e2e --project=desktop-chromium
corepack pnpm test:e2e --project=mobile-chromium
corepack pnpm verify:structure
corepack pnpm verify:prototype
corepack pnpm verify
node scripts/verify-chat-prototype.mjs
node --check prototypes/chat-a/app.js
node --check scripts/verify-chat-browser.mjs
node scripts/verify-chat-browser.mjs
node scripts/verify-login-prototypes.mjs
node scripts/verify-project-contracts.mjs
git diff --check
```

## 尚未开始

- 已批准的品牌入口、本地模拟登录与聊天欢迎页向正式 Next.js 工程的迁移实现；
- 真实邮箱、短信、密码、白名单和会话后端；
- 知识库受控导入、来源白名单、实时检索、引用追踪和模型编排；
- 真实多轮对话、跨设备云端历史和账号数据治理实现；
- 生产域名、中国大陆 ICP 备案路径、正式部署和运行监控。

## 仍需人工确认

- 原生浏览器精确 200% 缩放，而不是 720×500 等效 CSS 视口；
- 至少一台真实触屏手机上的抽屉手势、软键盘、刘海安全区和输入区体验；

## 下一批准门槛

1. 下一实施切片必须复用当前锁文件、模块依赖方向、Design Token 和聚合 `verify` 门槛；
2. 正式页面迁移、数据库、真实认证、知识库和模型编排分别制定并批准可观察的垂直切片，不把静态原型数据迁入正式运行时；
3. 真实认证、数据库、知识库、模型和数据治理必须分别完成子系统架构、失败语义和负向测试后才能实现；
4. 正式对接外部服务前，再次核验当前 API、价格、配额、地域、隐私和故障边界并获得凭证/费用授权；
5. 域名、ICP 备案、生产资源、回滚和健康信号齐备前，正式发布与公网展示保持 No-Go。

本切片只实现不含持久数据和外部服务的工程地基；当前所有身份、会话、反馈和来源仍明确属于本地演示。

## 当前风险

- 参考源码与狼头图片已获产品负责人确认可用于正式产品；实现时仍须使用正式静态资源路径，不把原型目录作为运行时依赖；
- 登录、反馈、历史和来源均为模拟数据，不能被当成生产能力；
- 原生 200% 缩放、真实手机软键盘和触屏体验尚缺人工设备证据；
- 中国大陆公开部署所需域名和 ICP 备案尚未完成；短信、邮件和模型虽已选定技术方向，但真实 API、费用、凭证和故障边界仍未完成接入前验证。

更新条件：视觉基线、正式页面迁移、技术栈、账号数据规则、服务商或正式工程实施状态发生变化时同步更新。
