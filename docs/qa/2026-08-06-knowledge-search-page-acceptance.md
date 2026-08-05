# 独立知识检索页验收记录

## 验收范围

本记录只验收本地受控知识库计划的 Task 8：`/knowledge` 页面、同源只读检索交互、三类结果展示、来源展开、响应式布局、请求取消和部署文件追踪。它不验收真实权威语料、抖音博主作品、正式活动快照、聊天知识接入、模型服务或生产部署。

当前交付状态：Task 8 已实现，聚焦检查和完整回归已通过；项目仍不是发布就绪状态。

## 已观察结果

- 初始页不自动请求 `/api/knowledge/search`，不写 Cookie、Local Storage、Session Storage、IndexedDB 或 Cache Storage；
- 空提交就地提示并把焦点留在问题输入；
- 匹配结果显示结论、中文主题与结论类型、证据强度、适用范围和权威来源；
- 来源原链接仅在用户点击后以安全新标签打开；博主观点和动作演示不自动播放、不使用未知 iframe；
- 所有会存储或展示的来源、创作者和动作演示 URL 在知识合同源头只接受 `http:` / `https:`；`javascript:` 等非网页协议会在导入、发布和响应解析前被拒绝；
- “当前证据不足”与“医疗安全边界”是独立结果，医学边界不显示普通结论、博主观点或动作演示；
- 新提交会取消旧请求，组件卸载会取消活动请求，旧 generation 不能覆盖新结果；
- `apps/web` 启动时能向上定位仓库根目录；测试环境读取合成快照，其他环境读取正式发布目录；
- Next.js 测试构建的知识路由 trace 实际包含 `pnpm-workspace.yaml` 和测试活动快照；production trace 不包含测试快照。当前尚无正式 `content/knowledge/published` 文件可复制，首个真实快照发布后必须再次检查 production trace；
- 1440×1000、1024×1000、720×500、390×844 下没有页面级横向溢出、浏览器错误或非用户触发的外部请求。

## 执行证据

```text
corepack pnpm test:e2e tests/e2e/knowledge-page.spec.ts
结果：9 passed，3 skipped

corepack pnpm verify
结果：退出 0
单元测试：141 passed
集成测试：55 passed
浏览器测试：61 passed，19 skipped

corepack pnpm test packages/contracts/src/knowledge.test.ts
结果：40 passed；覆盖五类公开 URL 字段的 `javascript:` / `data:` / `ftp:` 拒绝，并确认普通 HTTP URL 仍可使用

APP_ENV=production corepack pnpm build
结果：退出 0；/knowledge 为静态页面，/api/knowledge/search 为动态 Node.js Route Handler

node scripts/verify-project-contracts.mjs
结果：退出 0

git diff --check
结果：退出 0
```

## 视觉证据

- `artifacts/screenshots/knowledge-page/knowledge-1440-final-idle.png`
- `artifacts/screenshots/knowledge-page/knowledge-1440-final-result.png`
- `artifacts/screenshots/knowledge-page/knowledge-1024-result.png`
- `artifacts/screenshots/knowledge-page/knowledge-720-result.png`
- `artifacts/screenshots/knowledge-page/knowledge-390-final-result.png`

最终视觉复核确认：1440px 主标题不再出现单字孤行；主题、结论类型、来源类型和动作标识使用中文合同标签；聊天内容区未引入狼头、WebGL、厚重阴影或大面积熔岩橙。

开发服务器截图左下角可能出现 Next.js 开发指示器；该指示器不出现在 production 构建或 Playwright 的 `next start` 验收中。

## 独立评审

- 正确性评审：未发现 Critical 或 Important 问题；population 只给已有匹配加权，不再单独制造无关命中；
- UI / 无障碍评审：输入框补回明确 `focus-visible` 轮廓；长结果从 `aria-live` 移出，只通过简短 `role=status` 播报结果；
- `web-design-guidelines`：表单补充 `name` 和 `type=search`，加载和示例占位使用省略号，交互元素补充 hover 与 touch 行为，标题使用平衡换行；
- React / Next.js 复核：无第三方客户端数据层、无自动请求、无模块级可变请求状态；一个 AbortController 和 generation 拒绝过期响应。
- 最终安全评审：实测 Zod `4.4.3` 的 `z.url()` 会接受 `javascript:`、`data:` 与 `ftp:`；已在共享知识合同中统一增加 HTTP(S) 协议白名单，并用先失败后通过的合同回归测试覆盖全部用户可见 URL 字段。

## 剩余 No-Go

- 尚未逐页核验并填充至少 25 份真实 Tier A/B 权威资料；
- 两名候选抖音创作者尚未达到各 20 条候选、10 条审核通过作品门槛；
- 没有正式活动快照，因此 production 页面会诚实返回“知识库尚未发布”；
- 聊天页仍未接入知识检索或模型编排；
- 原生浏览器 200% 缩放和真实触屏设备仍需人工确认；
- 域名、ICP、生产资源、回滚和监控未完成，公网发布保持 No-Go。
