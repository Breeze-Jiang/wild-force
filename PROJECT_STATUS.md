# 野性力量项目状态

## 2026-08-24 shadcn/ui 最终验收

- shadcn/ui 迁移已完成：模型配置、登录与联系管理员、知识检索、聊天输入、回答反馈、来源、回答版本、历史删除和移动侧栏均使用项目自有 Radix/CVA 原语，业务状态机和 API 合同保持不变。
- 最终逐项审计修复了模型配置页唯一遗漏的“返回聊天”控件：它现在通过 `Button asChild` 保留链接语义与原导航行为；E2E 同时验证项目 Button 标记、Enter 激活和 1440px/390px 无溢出。
- `scripts/verify-ui-boundary.mjs` 已通过：48 个 feature 文件不再直接使用原生业务按钮、输入框、选择框、`dialog` 或手写焦点陷阱；守门同时拒绝手写 dialog 语义、已知 focus-trap 标记和 window/document 全局 keydown 监听，七类基础原语均暴露稳定 `data-slot` 标识。
- 联系管理员 Dialog、回答反馈 Dialog 和历史删除 AlertDialog 均通过 Escape 关闭与触发入口焦点恢复；`@radix-ui/react-dialog` 已统一为 `1.1.15`，避免 Dialog 与 AlertDialog 使用不同覆盖层上下文。
- 390px 聊天页默认隐藏桌面内联侧栏，只挂载移动 Sheet；打开、关闭、Escape、焦点恢复及无横向溢出均有浏览器覆盖。
- 登录 Dialog 与移动 Sheet 的浏览器验收已在 `prefers-reduced-motion: reduce` 下直接断言无覆盖层动画，并继续验证 Tab、Escape 与焦点恢复。
- 基础组件合同不再读取源码字符串：Vitest 现在真实渲染 Button、Input、Textarea、Select、Checkbox、Badge、Skeleton 及关闭态 Dialog/AlertDialog/Sheet trigger，8/8 通过；`.test.tsx` 已纳入默认收集范围。
- 最新 `corepack pnpm verify` 在当前工作树退出 0：单元测试 394/394、集成测试 193/193、E2E 115 通过且 85 条按视口条件跳过，共 200 项、0 失败。格式、lint、类型、数据库结构、生产访问 No-Go、两次生产构建、正式工程结构、UI 边界与原型合同均通过。
- 最终截图位于 `artifacts/screenshots/shadcn-acceptance/`，包含 `/login`、`/chat?identity=guest`、`/knowledge`、`/settings/models` 的 1440px 与 390px 共八张证据图；所有页面均无横向溢出。
- 本节取代此前同日迁移过程中关于 `EPERM`、E2E 未完成和待重跑质量门的临时记录。shadcn/ui 本地迁移已经验收完成，但云资源、生产 Cookie、正式部署和其他生产 No-Go 项仍未完成。

## 2026-08-23 会话级网页模型配置

- 新增 `/settings/models`：本地用户可在网页填写模型名称、OpenAI Chat Completions 兼容接口、模型标识和可选 API Key，测试连接、保存、编辑或删除，无需重启即可在聊天页使用。
- 配置只存在当前 Node 进程的 8 小时内存注册表；浏览器只持有随机 `HttpOnly`、`SameSite=Strict` 会话 Cookie。API Key 不写数据库、环境文件、浏览器存储、Cookie 值、模型目录或 API 响应。
- 公网接口强制 HTTPS；只有 `localhost`、`127.0.0.1` 和 `::1` 允许 HTTP，支持无密钥 Ollama/LM Studio。生产环境关闭本入口，仍不是生产密钥托管方案。
- 保存后自动返回原身份聊天页，并默认选中该会话模型；删除后从模型目录消失。390px 移动端无横向溢出。
- 验证证据：格式、类型检查、lint、385/385 单元测试、项目契约检查和生产构建通过；浏览器完成保存、跳转和模型默认选择；接口验证公网 HTTP、跨站变更请求被拒绝，IPv6 回环可用，密钥不出现在 PUT/GET 响应中。

## 2026-08-23 登录狼头与自定义模型入口

- 登录页不再隐藏共享 `WolfStage`，中间区域恢复静态狼头并在桌面端继续支持深度动态；聊天页仍保持低噪音，不显示狼头。
- 聊天输入区新增“添加自定义模型”入口。自定义 OpenAI-compatible 模型通过 `CUSTOM_MODEL_*` 服务端变量接入，浏览器不接收或保存 API Key；配置后刷新页面即可出现在模型列表。
- 实际浏览器验证：`/login` 狼头可见，`/chat?identity=guest` 可见模型选择器和自定义模型说明入口。

## 2026-08-23 本地启动验证补充

- 已移除 Compose 的固定 `container_name`，改为使用 `wild-force` 项目名生成容器，避免旧本地容器占名导致重复启动失败。
- `setup-local` 现在仅在子进程环境中传递迁移确认标记，不把确认值写入 `.env.local`。
- 已在保留原有本地数据卷的情况下同步本地账号密码并完成初始化：容器健康、向量扩展可用、9/9 migration 已应用、运行账号权限隔离通过。
- Next.js 已在 `http://localhost:3000` 启动；首页、登录页、聊天页和 `/api/models` 均返回 200。真实模型列表当前显示百炼，模型密钥仍需本机环境配置。

## 2026-08-23 本地可运行、模型目录与知识库入口

- 根目录提供 `docker-compose.yml`、`setup:local`、`dev:local` 和 `verify:local`，新用户按 README 可在本机启动 PostgreSQL/pgvector、迁移和 Next.js。
- `/api/models` 只返回服务端已配置模型的公开目录；百炼、OpenAI 和自定义 OpenAI-compatible 端点统一由服务端适配，聊天请求可携带 `modelId`，浏览器不会接触 API Key。
- 登录用户历史读写链路已保留；游客仍不保存历史。
- `content/knowledge/README.md` 固化导入、校验、审核、发布、索引流程；权威来源与创作者视频继续分离，知识库可按更新计划受控补充。
- 本切片已通过 Web 类型检查、lint、项目契约检查和 `git diff --check`。真实模型调用仍需要用户在 `apps/web/.env.local` 配置密钥；云 RDS 与生产部署继续 No-Go。

## 2026-08-18 本机真实模型问答切片

- 新增 `LOCAL_LIVE_MODEL_ENABLED=true` 的本机开发开关：仅在 `APP_ENV=development` 且请求来自 `localhost`、`127.0.0.1` 或 `::1` 时跳过持久认证/配额门，继续使用正式知识快照和百炼适配器；默认关闭，生产环境不受影响。
- 已用真实百炼 `qwen3.7-plus` 完成一次页面级验证：`/api/chat` 返回 200，观察到 57 个 NDJSON 事件、54 个增量，模型版本元数据正确且无错误事件。
- 该切片不保存历史、不提供公网防刷能力，正式认证、持久配额和生产部署仍为 No-Go。

## 2026-08-16 登录与聊天源码风格统一

- `/login` 与 `/chat` 已统一到原始落地页的白色实验画布：煤黑细线、`#ff4d1c` 信号色、几何线框、悬停位移和扫描动效；移除深色狼头工作台作为登录/聊天主视觉。
- 登录页保留邮箱/手机号、密码/验证码、白名单注册、游客体验和联系管理员等现有业务逻辑；聊天页保留问答、来源、参考媒体、反馈、历史和侧栏收起/展开行为。
- 已验证 1440px 桌面与 390px 移动端无横向溢出；侧栏收起/展开状态可往返；`prefers-reduced-motion` 关闭非必要动效。
- 已修复浏览器放大/矮视口下登录页外层双重滚动与中文标题换行：portal 外壳固定为 `100svh`，登录面板在桌面低高度视口收紧间距并保持标题单行；新增 `1638×960` 回归用例。
- 证据：`corepack pnpm format:check`、`corepack pnpm lint`、`corepack pnpm typecheck`、`node scripts/verify-login-prototypes.mjs`、`node scripts/verify-chat-prototype.mjs`、`node scripts/verify-project-contracts.mjs` 和 `git diff --check` 通过；Chromium/axe 检查登录与聊天无实际违规。

## 2026-08-16 参考工作台动态交互切片

- 按已批准的狼头源码视觉完成一轮统一动态交互：落地页指针驱动的网格/狼头微偏移、扫描轨道与 `OPEN` 离场过渡；登录页按渠道、验证方式和提交状态显示克制的能量反馈；聊天页输入状态、字符计数、生成中骨架、来源展开/收起和顶部状态扫描已落地。
- 本切片只修改正式壳层的 React/CSS 表现层，不修改认证、聊天请求、知识库、历史或配额接口；参考 Topview/LumeFlow 的工作台反馈结构，但不引入其广告、积分、付费和商业转化内容。
- 证据：`corepack pnpm format:check`、`corepack pnpm lint`、`corepack pnpm typecheck` 通过；本地 8770 服务的 Chromium 桌面与 390px 移动检查通过，三页无横向溢出，OPEN 导航、生成中骨架和移动侧栏开关均可用。截图位于 `artifacts/screenshots/source-style/interaction-*.png`。
- 本地开发服务仍由已有 8770 进程提供；尝试启动 3000 时发现 8770 已占用，未停止用户现有服务。

## 2026-08-16 源码式落地页重构

- 根据用户提供的完整 HTML 实际截图复核后，确认旧版只是狼头背景近似，不符合“落地页直接照搬源码效果”的要求；已将 `/` 重构为源码式白底实验画布：顶部 `WILD FORCE / ENTER HERE / TOME`、动态几何碎片与线框、中心标题与 `OPEN THE TRAIL`、底部轨道、右下信息框和短预加载。
- 原源码中的 `feylin` 仅替换为 `WILD FORCE`，入口点击仍进入 `/login`；登录页、聊天页和认证/知识库接口未改动。

## 2026-08-16 原始源码直连落地页

- 根据用户反馈，停止使用 React/CSS 仿制几何效果；已将用户提供的完整 4.7MB HTML 原样复制为 `apps/web/public/source-landing.html`，`/` 通过同源 iframe 直接运行原始 Canvas、GSAP、预加载和页面动画。
- 外层 React 只负责两项适配：将源码内 `feylin` 替换为 `WILD FORCE`，并将原始 `ENTER HERE / Open the Trail` 链接改为顶层 `/login`；未改动源码动画和页面结构。
- Chromium 已验证源码品牌可见、桌面/390px 移动端无溢出，点击原始 `Open the Trail` 可进入 `/login`。原始源码资源不依赖项目运行时 React 组件，登录/聊天页继续使用正式工程实现。

## 2026-08-12 正式聊天认证与持久配额检查点

- 默认 `POST /api/chat` 已接入配置门控的 Better Auth Cookie Session 与 PostgreSQL 持久配额：仅 `DATABASE_URL`、`AUTH_SECRET`、`AUTH_BASE_URL` 完整且 `CHAT_AUTH_QUOTA_ENABLED=true` 时启用；`APP_ENV=test` 保留自动化 seam，`APP_ENV=demo` 提供读取真实 authority-core 快照的离线 fake-model 本地 MVP seam。
- 认证、历史和聊天配额共享一个进程级数据库 runtime；`AuthRuntime` 现在同时暴露 `sessionReader`、`historyService` 和 `quotaService`，避免为每条 Route 创建独立连接池。
- 游客配额使用一小时 `wf_guest_quota` 签名 Cookie：128-bit 随机 ID、HMAC-SHA-256、`HttpOnly`、`SameSite=Lax`、API 限定路径，生产环境增加 `Secure`；不读取 IP、User-Agent、URL identity 或请求体账号字段。
- 配额耗尽返回 `429 QUOTA_EXCEEDED` 与 `Retry-After`；配置、认证或配额存储故障返回非缓存 `503 AUTH_UNAVAILABLE`。两类失败都在知识库和模型加载前短路，新 Cookie 在 429 或下游 503 中仍会下发。
- 聚焦 Cookie/auth runtime 单测 9/9、live-chat route 集成测试 10/10、Web/Auth 类型检查和 lint 已通过。最终 `corepack pnpm verify` 通过：单元测试 350/350、集成测试 148/148、E2E 104 项通过且 72 项按视口条件跳过（共 176 项），格式、lint、类型、数据库结构、生产 No-Go、生产构建、项目结构和原型合同守门均通过。删除游客 Cookie 可重置额度，公开生产防刷、云数据库、生产 Cookie 配置和正式环境 UI 验收仍为 No-Go。
- `chat:preflight-local` 已建立开发环境整链路预检入口：连接前拒绝非 localhost/测试库、非本地认证基址和非批准百炼 HTTPS 主机，临时启动 Next 并通过默认 `/api/chat` 验证持久游客配额、正式快照和百炼流；输出仅包含阶段码、事件计数和版本，不包含秘密、Cookie 或回答正文。2026-08-12 已在一次性 localhost `pgvector/pgvector:pg16` 容器中应用 8 份 migration 后真实通过：数据库观察到 1 个游客配额桶、1 个幂等键和 8 条 migration journal；聊天流观察到 2 个状态、46 个增量和 1 个完成事件，知识版本 `2026-08-07.1`、模型版本 `qwen3.7-plus`、结果 `insufficient-evidence`。容器、匿名卷和本次下载镜像均已删除。

## 2026-08-12 账号历史写入 API 检查点

- 已实现严格的服务端账号历史写入合同与配置门控路由：`POST /api/history`、`POST /api/history/{conversationId}/turns`、`PATCH /api/history/{conversationId}` 和 `DELETE /api/history/{conversationId}`。
- 授权只来自 Better Auth Cookie Session；URL、请求体和自报 Header 中的账号身份均被忽略。写入请求不能提交生命周期时间，所有响应均为 `no-store`。
- 创建和追加支持幂等重放；相同标识对应不同业务内容时返回 `409 HISTORY_CONFLICT`。删除可安全重试，不泄露不可访问资源是否存在。
- 聚焦合同、历史服务、runtime 和路由测试 33/33 通过，受影响的 Web/history 类型检查、项目合同守门和 `git diff --check` 通过。最终 `corepack pnpm verify` 也已通过：单元测试 341/341、集成测试 144/144、E2E 99 通过且 57 条按视口条件跳过，生产构建与结构/原型守门均为绿色；本切片没有修改 schema/migration，因此未重复 Docker 数据库套件。
- 聊天页面已完成云端历史浏览器写入接线：首个回答完成后创建会话并追加轮次，后续回答只追加；云端重命名/删除可用；失败保存保留回答并支持稳定 ID 重试；新建对话不会创建空记录，迟到写结果不会回填新对话。生产 Cookie、云 PostgreSQL、跨设备同步、物理保留期清理和公网部署继续 No-Go。
- 账号历史页面写入切片最终聚合门已通过：格式、lint、全工作区类型、生产 No-Go、构建、结构与原型守门均为绿色；单元测试 347/347、集成测试 144/144、E2E 104 通过且 72 条按视口条件跳过。新增浏览器证据覆盖新建对话零创建、迟到写结果隔离和写入 `401` 返回登录。首次聚合门曾发现并修复 effect 同步 setState 与渲染期读取 ref 两个 React lint 问题；修复后完整复验通过。数据库 schema/migration 未变，未重复运行 Docker 数据库套件。

## 当前阶段

项目已完成第 6 步“建立轻量架构与可验证工程地基”、正式页面外壳切片、自由问答与页面内多轮追问切片、本地受控知识库工程能力 Task 1–8、演示问答限额切片，以及服务端配额合同切片。数据库切片现已补齐 provider-neutral 迁移执行器、项目自有 `pg 8.22.0` 驱动、Better Auth Drizzle 适配器、`knowledge:project-local` 受控投影命令、fake-driver 失败语义测试和显式 localhost pgvector 集成测试（数据库套件串行执行）；正式云数据库与应用运行时接入仍保持 No-Go。已批准的精确版本、单仓边界、北京正式环境、EdgeOne 模拟环境、PostgreSQL/pgvector、Better Auth、pg-boss、COS 和百炼模型选择记录在 `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`，但后续真实服务选择尚未接入当前运行时。

正式工程已实现：`/` 品牌入口、`/login` 本地模拟登录、`/chat?identity=guest|account` 聊天外壳、`/knowledge` 低噪音知识检索页、`POST /api/chat/demo` 本地确定性 NDJSON 演示流和保留的 `/api/health` 健康接口。

自由问答单轮与页面内多轮追问已实现并通过回归验证；多轮只保留当前页面最近 6 个完整问答轮次，刷新或新建对话都会清空。

自由问答现在不再在输入端限制为固定问题；`POST /api/chat` 已支持严格请求、NDJSON 状态/回答/引用/完成事件，并通过注入 fake model 的集成测试。百炼适配器已加入配置、SSE 解析、超时、取消和错误归一化测试；当前真实运行环境仍因缺少百炼凭证而返回明确的 503，不会把模型常识伪装成已审核答案。知识检索 API 已能读取正式 authority-core 快照。

知识合同、候选校验、检索和受控命令已实现；独立 `authority-core` 发布剖面已落地首个正式快照，抖音作者候选仍保持独立补充流程，未进入核心快照。

本地知识合同、发布门槛、不可变快照、确定性检索库、受控命令、只读知识搜索 API 和独立知识检索页已经实现。正式活动快照为 `authority-core / 2026-08-07.1`，包含 25 条权威来源、25 条官方内容、13 条已审核结论和 37 条证据关系；抖音补充内容不在该快照内。配置门控的本地 `/api/auth/[...all]`、账号历史读写 API 和账号反馈上传 API 已实现；登录 UI 已完成同源邮箱密码渐进接线与 `AUTH_UNAVAILABLE`-only 演示回退。账号聊天 UI 已消费历史读写 API：严格 `200` 显示云端可写记录，首答成功后创建并追加，后续只追加，保存失败可重试，仅明确 `503 HISTORY_UNAVAILABLE` 进入已标注的本地演示，`401 AUTH_REQUIRED` 返回登录，其余失败显示手动重试；手机号/验证码真实认证、云数据库、跨设备同步、真实邮箱/短信、生产 Cookie、真实模型凭证、反馈审核后台和生产部署仍未完成。

数据库切片进展：已新增 `packages/db` 关系模型、Drizzle 配置、八个 SQL migration、运行时配置/预检适配器、provider-neutral `migrator`、项目自有 `pg-driver` 及 `db:check` 结构守门；第二个 migration 已固定 `knowledge_embeddings` 的 `vector(1536)`、cosine 距离和 HNSW 索引，第三个 migration 保留幂等主键修复，第四个 migration 扩展知识记录 ID 并保存审核目标顺序/原始时间文本，第六个 migration 新增独立配额桶与幂等键表。八份 migration 已在一次性本地 pgvector 容器中执行并通过实际 SQL 查询；迁移执行器通过 fake driver 验证幂等重跑、有效前缀续跑、journal 无序读取、SQL/记录写入失败回滚、校验和漂移和历史缺口拒绝，并通过显式 localhost 集成测试验证真实 `pg` 事务、失败回滚、重复执行跳过、authority-core 投影/读回和配额并发事务。正式应用仍不连接数据库或记录凭证，未创建云端资源。

## 正式工程地基

已建立 Node.js `24.15.0` / pnpm `11.20.0` 单仓、Next.js Web 外壳、Zod 健康与演示问答合同、Design Token、Vitest/Playwright 和聚合质量门槛。正式外壳只使用 React 内存中的本地模拟状态；演示回答只调用同源 Route Handler，不调用外部服务，也不写入 Cookie、Local Storage、Session Storage、IndexedDB 或 Cache Storage。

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
- 首个正式页面外壳迁移设计已实现：`/` 与 `/login` 共享静态优先、渐进增强的狼头舞台，进入 `/chat` 后释放 WebGL 资源；聊天页不包含狼头或持续 WebGL。
- 本地模拟登录支持邮箱/手机、密码/验证码、白名单注册提示、联系管理员和游客入口；输入仅保存在 React 内存，刷新后清空。
- `/chat` 在服务端把缺失、数组或非法身份降级为游客；账户历史明确标注为演示。正式聊天通过 `/api/chat` 接受任意非空问题，并在回答中区分已审核资料依据、证据不足 · 阿野补充、阿野知识补充和医疗安全边界。
- 正式聊天已增加可选 `reference-media` NDJSON 事件与“相关参考”外链卡：只接受已发布、可访问、非商业、普通风险且有已审核博主名称的 `external-original` 作品；卡片不自动请求外部资源、不嵌入播放器，媒体失败不影响主要回答，医疗安全边界不显示媒体。
- 自由问答状态机覆盖 `idle / generating / stopped / failed / complete`；停止、重试、过期事件和卸载清理均由单活动请求合同控制。当前页面内连续追问时，检索使用“上一问 + 当前追问”，模型最多收到最近 6 个完整问答轮次；失败、停止和生成中内容不会进入后续模型历史；重试复用原 `clientRequestId`，新建对话生成新的 `conversationId` 并清空页面内存状态。
- 完整回答显示已审核来源区域和安全原链接；证据不足回答显示独立的 `证据不足 · 阿野补充` 标签且不显示伪造来源，医疗边界回答显示就医提示；游客数据只存在 React 内存，刷新后清空且不会上传。
- 根目录与 `apps/web/.env.example` 已提供百炼配置模板；Next.js 本地运行从 `apps/web/.env.local` 读取。真实 `BAILIAN_API_KEY` 不写入仓库，未授权或缺少密钥时保持 503 失败闭合；真实预检服务已在验证后关闭。
- 严格解析器拒绝未知字段、未知事件、超限行/事件数、回答 ID 不一致、回答块乱序、提前来源/媒体和缺少来源的完成事件；正式运行时不使用 `dangerouslySetInnerHTML`。
- 正式页面已在 1440×1000、1024×1000、720×500、390×844 四个视口完成无横向溢出、无外部请求、无浏览器持久化、无浏览器错误、侧栏/抽屉键盘、狼头降级/清理和合成媒体外链卡验收。
- `@wild-force/contracts/knowledge` 已建立创作者、权威来源、内容、结论、证据关系、动作演示、审核记录、候选包、不可变快照和检索结果的严格合同；未知字段和非法状态拒绝。
- `@wild-force/knowledge` 已实现候选图校验、25 份权威来源、两名创作者各 20/10、13 个主题、7 个动作等发布门槛，以及稳定 JSON、SHA-256、不可覆盖版本、发布锁、临时写入、原子活动指针和加载时指纹复核。
- 快照清单会保存并指纹保护发布前验证统计；发布后仍可审计候选/已发布作品门槛，同时运行时快照不会泄漏 candidate、rejected 或 retired 内容。
- 确定性检索已实现固定权重、跨环境稳定同分排序、NFKC 归一化、权威证据优先、同动作演示关联、普通不足证据和医学安全边界；不调用模型、分词包或网络。
- `knowledge:import / validate / review / publish / availability / deficit` 六个受控命令已实现：固定参数、真实路径限制、候选包跨文件合并、审核 JSONL 追加、原子候选写入、失败发布保留活动指针，以及 30 秒单次 URL 检查并在登录、验证码、401/403/429 时停止。
- `knowledge:update-plan --as-of YYYY-MM-DD` 只读输出过期来源、缺失主题和待人工审核结论，不修改候选包、不创建活动指针、不自动发布。
- `tests/evals/fitness-answer-cases.json` 与集成评测覆盖训练、蛋白质、恢复、矛盾观点、证据不足、伪引用、疼痛和用药边界；当前 9/9 评测通过。
- `docs/qa/2026-08-06-fitness-knowledge-pre-review.md` 已给出 13 条候选结论的预审核建议；该文件不等同于人工批准，不触发发布。
- 产品负责人确认后，13 条结论已进入发布状态并保留 9 条 `approve`、4 条 `restrict` 审核记录；25 条来源、25 条官方内容和 37 条证据关系均追加了可审计的 `product-owner` 审核记录。
- `authority-core / 2026-08-07.1` 已生成不可变快照并成为活动指针，指纹为 `sha256:c93f9f86dc5a52787f39221dc81f59902f3ce80ed2995fd5c53461c92effce08`；发布后校验通过。
- `/api/knowledge/search` 已在真实开发运行时验证训练频率、补剂和医疗安全边界三类结果；检索层新增 canonical 人群键到中文适用范围的显式映射。
- `@wild-force/knowledge/hybrid-search` 已建立可替换的混合检索接口：保留原 `searchKnowledge` 兼容入口，通过注入 `VectorRetriever` 合并关键词、向量和权威证据分数，默认权重为 `0.50 / 0.35 / 0.15`。当前正式运行时尚未配置向量提供者，因此明确使用关键词回退，不伪装成已启用向量语义。
- `tests/evals/knowledge-retrieval-cases.json` 与 `corepack pnpm test:retrieval` 已建立 10 个检索用例和 1 个稳定性用例，覆盖口语化训练频率、训练量、恢复、蛋白质、动作学习、睡眠、减脂、关键词基线、证据不足和医疗边界；评测使用确定性向量替身，不调用外部 Embedding 服务。
- `docs/superpowers/specs/2026-08-08-wild-force-knowledge-database-design.md` 已固化知识库到 PostgreSQL/pgvector 的表映射、证据关系、不可变快照、切片、向量派生、迁移回滚和失败语义；用户已批准 1536 维 Embedding，schema 与第二个 migration 已固定 `vector(1536)`、cosine 距离和 HNSW 索引。知识与认证相关六份 migration 及 authority-core 投影/读回适配器已在一次性本地 pgvector 容器中执行并通过实际 SQL 查询；正式运行时仍未连接数据库、未创建云资源或回填 Embedding。
- `packages/db/src/migrator.ts` 已实现 provider-neutral 迁移执行器：按严格 ID 顺序校验计划，使用 SQL SHA-256 校验和检测漂移，跳过已应用前缀，并通过注入事务驱动保证 SQL 或 journal 写入失败时都回滚；`packages/db/src/migrator.test.ts` 已覆盖幂等、续跑、无序 journal、两阶段失败回滚、校验和漂移和历史缺口。
- 2026-08-09 方案一复核已在全新临时 `pgvector/pgvector:pg16` 容器中重跑五份 migration：结构断言通过，`vector(1536)` 写入与 cosine 自检通过，authority-core 25/25/13/37/39 条记录投影、幂等重跑、完整读回和关键词检索通过；错误维度/距离度量被 CHECK 约束拒绝，测试事务回滚后无残留记录；容器和本次下载镜像已清理。该证据仍只覆盖本地数据库，不代表正式云实例已接入。
- 2026-08-10 已在重新下载的相同摘要 `pgvector/pgvector:pg16` 镜像和全新临时容器中复跑 `corepack pnpm test:database:integration`：2/2 通过，再次覆盖五份 migration、失败回滚、幂等重跑、`vector(1536)`/cosine HNSW、authority-core 25/25/13/37/39 投影读回、受控本地命令与指纹保护。测试后容器和镜像均已删除，没有保留数据库卷或测试凭证；正式云数据库与应用运行时接入仍为 No-Go。
- `packages/db/src/pg-driver.ts` 已实现批准版本 `pg 8.22.0` 的迁移驱动，包含独立 journal、参数化记录、BEGIN/COMMIT/ROLLBACK 和连接释放；`packages/knowledge/src/postgres-store.ts` 已实现只读 authority-core 投影/读回与 `postgres-local` store 模式，并拒绝同版本指纹覆盖。5 个驱动适配器单元测试通过；`tests/database/pg-migration-driver.test.ts` 只接受 localhost 与固定测试库名，Docker-backed 数据库集成测试已扩展为 5/5 通过并在完成后清理容器和镜像；数据库测试文件已固定串行执行，避免共享临时库的 DDL 死锁。
- `knowledge:project-local --version YYYY-MM-DD.N` 已实现：只接受仓库内已发布快照和 `localhost/127.0.0.1 + wild_force_adapter_test`，成功输出不含凭证的 JSON 计数；远程数据库、未知参数、非法版本在连接前失败。根工作区已显式声明 `@wild-force/db` 开发依赖。
- `apps/web/src/features/local-inference/` 已实现无模型生命周期地基和模型清单合同：严格能力结果、Worker 事件解析、生成代际隔离、进度/停止/协议错误/释放状态、可注入 Worker 控制器，以及 HTTPS 来源、不可变 revision、许可证、权重指纹和 Embedding 维度兼容校验；默认关闭，不创建真实 Worker、不下载模型、不写浏览器持久化，也不改变 `/api/chat`。
- `packages/auth` 已建立 provider-neutral 认证策略、repository 与 service 地基：邮箱/手机号规范化与白名单拒绝原因、7 天无活动/30 天绝对时限会话判定、游客/账号限额与幂等键只计一次规则，以及 Account/Session/Allowlist 窄接口和防御性内存 fake 均有独立失败测试；内存 fake 还提供 `withTransaction` 的原子提交、完整回滚、串行事务和外部写入冲突检测；`createAuthService` 已串联白名单账号幂等创建、禁用账号拒绝 Session 和活动 Session 解析；Better Auth `1.6.25` 工厂、官方 Drizzle PostgreSQL 适配器和 `auth_allowlist` schema 已完成；本地 5/5 数据库测试验证白名单注册、Cookie Session 解析、非白名单拒绝、外键级联和迁移回滚。该适配器现已接入配置门控的同源认证 Route；登录 UI 已接入同源邮箱密码渐进流程并保留明确演示回退，手机号/验证码、生产 PostgreSQL、真实邮件/短信和生产 Cookie 仍未接入，不能视为生产登录。
- `packages/auth/src/quota-repository.ts` 与 `quota-service.ts` 已补齐服务端配额合同：可信服务端桶键、guest 10 次/小时、account 50 次/24 小时、幂等键去重、窗口恢复、事务回滚/冲突和并发消费均有失败测试；该服务现由共享认证 runtime 通过 PostgreSQL adapter 提供给配置门控的 `/api/chat`，仍不能视为已完成公开生产防刷。
- `packages/auth/src/trusted-context.ts` 已补齐可信认证上下文合同：仅接受服务端适配器提供的 token 摘要、游客桶键和时间；活动 session 映射为 account actor，缺失/无效/过期/撤销 session 失败闭合为 guest，非法适配器输入失败闭合。该 resolver 不读取 URL、请求体或 Cookie，也未接入正式 Route Handler。
- `packages/auth/src/chat-quota-boundary.ts` 已补齐可信上下文到服务端配额的窄适配边界：只映射 `context.kind`、服务端桶键和原始幂等键，非法上下文/请求键/时间在调用仓储前失败闭合；配置门控的 `/api/chat` 已接入该边界，并用服务端签发的短期游客 Cookie 建立持久桶键。
- `packages/auth/src/better-auth-adapter.ts` 已完成 Better Auth `1.6.25` 工厂合同：注入数据库适配器和白名单 resolver，启用邮箱密码；只有显式注入 OTP sender 时才注册邮箱验证码插件；在 `databaseHooks.user.create.before` 拒绝非白名单注册，并配置 7 天无活动 Session；`better-auth-adapter.test.ts` 使用官方 memory adapter 验证白名单注册、拒绝写入、Cookie Session 解析和伪造 Cookie 失败。该适配器现由配置门控的认证 Route 调用；缺少配置时返回 `503 AUTH_UNAVAILABLE`，真实邮件/短信、生产 Cookie 和云 PostgreSQL 仍未接入，不能视为真实登录。
- 已新增 `verify:production-access` 无网络 readiness 守门：非生产环境明确保持 No-Go；生产环境必须显式设置批准标记，且会拒绝 localhost/测试数据库、占位凭证和非 HTTPS 模型端点，输出不包含连接串或 API Key。
- `@wild-force/contracts/feedback` 已建立显式反馈提交合同：点赞/点踩原因、问题/回答/来源、模型与知识版本、用途确认、来源协议、字段长度和原因重复均严格校验；当前只作为上传前合同，反馈仍停留在页面内存，不创建反馈表或外部上传。
- `apps/web/src/features/formal-shell/feedback-submission.ts` 已增加页面反馈载荷构建器：将实时回答引用映射为严格来源字段，在上传边界前校验用途确认、点踩原因、来源协议和版本格式；构建器不联网、不写存储，仍保持当前页面内存行为。
- 正式 `/api/chat` 已将回答版本元数据贯通到 `done` 事件：模型适配器提供 `modelVersion`，知识上下文提供活动快照版本；reducer 保存 `answerId` 与 metadata，完成回答低噪音显示“资料版本 · 模型版本”。
- `live-answer-actions.tsx` 已接入正式完成回答：复制、点赞、点踩、五项原因、补充说明和用途确认均可操作；提交前严格校验，成功后仅页面内存记录并公告，不上传、不写浏览器存储。浏览器验收已覆盖元数据显示、用途未确认失败、点踩无原因失败、成功公告和无持久化。
- `@wild-force/feedback` 已新增 provider-neutral repository/service 内存 fake：反馈记录与提交审计原子写入，审计失败、重复 ID、访客提交和事务冲突均有失败测试；正式账号演示已通过 `demo-account-runtime` 接入该服务，游客仍在页面内存中拒绝进入服务边界；没有真实上传或持久化。
- `@wild-force/history` 已新增 provider-neutral 会话历史 repository/service 内存 fake：会话标题、最多 100 条问答轮次、来源/回答版本、账号隔离、重命名、追加和删除边界均有严格合同与失败测试；页面完成轮次 builder 到服务层边界集成测试通过。正式页面已通过 `formal-session-runtime` 接入 auth/history fake，登录演示会加载一个本地内存会话，游客仍不加载或保存历史。
- `formal-session-runtime.ts` 已实现账号 actor 建立、会话恢复、账号范围读取、跨账号失败闭合和登出清空；`demo-account-runtime.ts` 只在客户端模块内存中提供可重复的本地演示账号与起始会话，不创建 Cookie、数据库记录或跨设备历史。
- 完成回答会通过 `buildPageMemoryHistoryTurn` 追加到当前演示会话，侧栏显示问答数量；新建对话创建新的内存会话，账号可重命名并在二次确认后删除，删除后立即刷新侧栏并切换活动会话。
- 演示问答限额已接入 ChatWelcome：游客 10 次/小时、账号 50 次/24 小时，同一演示请求键只计一次；达到限额时显示“本地演示限额已用尽”和恢复时间，并在发送前阻止新的 `/api/chat` 请求。限额仅存在客户端模块内存，刷新页面清空；真实服务端限流、跨设备共享和生产审计仍为 No-Go。集成测试覆盖窗口、幂等、上限、恢复和非法输入；桌面端游客第 11 次拦截、桌面/移动账号初始 50 次及失败重试不重复扣次已通过 Playwright。
- `@wild-force/history/export` 与 `exportDemoAccountHistory` 已完成：账号侧栏可下载 `wild-force-history-YYYY-MM-DD.zip`，包含版本化 JSON 与 Markdown；游客入口、跨账号、删除会话、非法历史和下载失败均闭合，导出只在内存中构建，不访问网络或浏览器持久化。
- 2026-08-10 已完成 `Xenova/multilingual-e5-small` 端侧 Embedding 候选的公开元数据核验：Transformers.js/ONNX 适配、384 维、512 token 上限、revision `761b726dd34fb83930e26aab4e9ac3899aa1fa78`、量化文件体积和许可证元数据均有来源记录；转换仓库缺少独立 LICENSE 文件，文件级 SHA-256、再分发边界、中国大陆可达性、设备矩阵和 384 维独立索引仍未确认，因此候选保持 Proposed / No-Go。记录见 `docs/qa/2026-08-10-local-embedding-candidate-check.md`。
- 2026-08-10 已补充 200% 缩放压力的自动化触屏验收：在 195×422 等效 CSS 视口下，聊天输入区保持可见、页面无横向滚动、移动会话抽屉可通过触屏打开并在关闭后恢复焦点；为此移除了全局 320px 最小宽度，并在短视口下约束欢迎区高度，避免覆盖顶部会话入口。该证据仍不替代原生浏览器 200% 与真实手机人工验收。
- 2026-08-11 修复生产构建下聊天首屏的 React #418 hydration mismatch：配额模块内存窗口改为客户端 hydration 后读取，服务端首帧使用确定性占位；focused E2E 通过，完整 E2E 恢复为 85 通过、39 按视口条件跳过（共 124 项）。
- 2026-08-11 Better Auth PostgreSQL 真实本地切片已通过：`corepack pnpm test:database:integration` 在一次性 `pgvector/pgvector:pg16` localhost 容器中 5/5 通过，覆盖五份 migration、幂等重跑、失败回滚、白名单注册、Cookie Session 解析、非白名单拒绝、外键级联与唯一约束；测试配置使用 `fileParallelism: false` 防止共享临时库 DDL 死锁，完成后容器和镜像已清理。
- 2026-08-11 已完成 Cookie Session → TrustedAuthContext → ChatQuotaBoundary → `/api/chat` Route Handler 工厂切片；2026-08-12 默认导出的 `POST` 已进一步接入显式配置门控的持久 gate。`better-auth-context` 只转发服务端 Cookie 头，`chat-auth-quota` 只使用服务端桶键与原始 `clientRequestId`；429/503 均在知识库和模型加载前短路。
- 2026-08-12 已完成账号历史 PostgreSQL adapter：新增 `history_conversations` 与 `history_turns` 表及 `0006_history.sql`，实现严格行/JSON 映射、账号隔离、重命名、追加、删除、事务回滚和同会话 advisory lock 并发追加；focused history adapter 5/5、`@wild-force/history` 类型检查和数据库结构守门通过。一次性 localhost `pgvector/pgvector:pg16` 集成测试 8/8 通过，覆盖会话 CRUD、账号隔离、重复轮次拒绝、回滚无残留、同会话并发追加和用户删除级联；容器和镜像已清理。该 adapter 仍未接入正式云数据库或跨设备历史，配置门控 Route 与页面写入边界已在独立切片接线。
- 2026-08-12 已完成持久反馈 PostgreSQL adapter：新增 `feedback_submissions`、`feedback_audits` 表及 `0007_feedback.sql`，实现严格反馈/来源 JSON 映射、账号隔离、反馈 ID advisory lock、反馈与提交审计原子事务、重复提交拒绝和用户删除级联；focused adapter 4/4、`@wild-force/feedback` 类型检查和数据库结构守门通过。一次性 localhost `pgvector/pgvector:pg16` 集成测试总计 9/9 通过，新增覆盖反馈创建/读取、账号隔离、审计原子回滚、重复反馈和级联清理；容器和镜像已清理。该 adapter 仍未接入正式 Cookie、Route Handler、云数据库、审核后台或真实上传。
- 2026-08-11 已完成 provider-neutral PostgreSQL 持久配额 adapter：`auth_quota_buckets` 与 `auth_quota_idempotency_keys` 分表存储，事务内通过 advisory lock 串行化同一桶，幂等键与桶写入共同提交或回滚；focused 单测 4/4 与 auth 类型检查通过。一次性 localhost `pgvector/pgvector:pg16` 集成测试 7/7 通过，覆盖六份 migration、幂等窗口、窗口恢复、身份错配、回滚无残留和并发最后一个名额；容器和镜像已删除。2026-08-12 默认 `/api/chat` 已在显式完整配置下启用该数据库 gate；云数据库和生产分布式防刷保持 No-Go。
- 2026-08-12 已完成配置门控的 Better Auth Route Runtime：`/api/auth/[...all]` 在 Node.js 动态 Route 中映射 GET/POST/PATCH/PUT/DELETE，只有 `DATABASE_URL`、`AUTH_SECRET`、`AUTH_BASE_URL` 均有效时才懒创建 PostgreSQL Drizzle + Better Auth；白名单按规范化 identifier 使用参数化 SQL 查询，缺失/占位配置或 handler/数据库异常统一返回非缓存 `503 AUTH_UNAVAILABLE`。focused 认证/runtime 测试 11/11 与 Web 类型检查通过；没有自动迁移、真实邮件/短信、云数据库或生产 Cookie；登录 UI 仅完成同源邮箱密码渐进接线，真实 OTP/手机号仍未接入。
- 同一认证工厂在未注入 OTP sender 时不注册邮箱验证码插件；当前本地 Route 不会返回误导性的“验证码已发送”成功，真实邮箱/短信仍需独立授权和适配器。
- `apps/web/src/features/formal-shell/auth-client.ts` 与 `LoginExperience` 已完成同源渐进接线：邮箱密码调用 `/api/auth/sign-in/email` 或白名单注册端点；只有明确 `503 AUTH_UNAVAILABLE` 才进入标注的本地演示，凭证/白名单/服务错误停留登录页并恢复焦点；手机号与验证码在认证运行时可用时明确提示尚未接入。focused 客户端 8/8、登录相关 Playwright 16/16 通过；未接入真实 OTP、云数据库和生产 Cookie。
- 账号聊天退出已接入同源 `/api/auth/sign-out`：成功或明确 `AUTH_UNAVAILABLE` 才清理本地账号演示并返回登录页，其他服务/网络错误停留聊天页并显示安全错误；退出客户端 focused 8/8、退出相关 Playwright 5/5 运行用例通过；一次性 localhost Route 集成验证注册、Cookie Session、退出和空 Session 共 10/10 通过。
- 登录客户端回退边界已补充负例回归：`403 + AUTH_UNAVAILABLE` 注册响应与 `401 + AUTH_UNAVAILABLE` 退出响应均不会触发演示回退；`auth-client.test.ts` focused 8/8 通过。
- 账号历史运行时已完成：`GET /api/history` 与 POST/PATCH/DELETE 写入路由只接受服务端 Better Auth Cookie Session，活动账号 Session 才能调用账号范围的 PostgreSQL 历史服务；无 Session 返回 `401 AUTH_REQUIRED`，缺失配置、认证解析或存储失败返回非缓存 `503 HISTORY_UNAVAILABLE`。URL `identity`、请求体账号和自报 Header 均不参与授权；聊天 UI 已通过严格同源客户端消费读写 API。
- 该只读切片 focused 合同/runtime/handler 15/15 通过，工作区类型检查与生产构建通过，构建清单包含动态 `ƒ /api/history`；真实本地生产服务器在无认证数据库配置时，即使请求携带 `identity=account` 和伪造账号 Header 也返回非缓存 `503 HISTORY_UNAVAILABLE`，未升级为账号。
- 2026-08-11 账号历史只读组合数据库验证已通过：一次性 localhost `pgvector/pgvector:pg16` 中 `corepack pnpm test:database:integration` 共 2 个文件、11/11 用例通过；新增用例覆盖白名单注册、Better Auth Cookie Session、同一 ready runtime 创建账号范围 PostgreSQL 历史、Cookie 读取、伪造 URL/Header 身份无效，以及无 Cookie 返回 `401 AUTH_REQUIRED`。测试后已删除精确命名的临时容器和本次下载镜像，未创建卷或云资源。
- 2026-08-12 账号历史页面读写决策已实现：账号入口先请求同源 `/api/history`，严格 `200` 进入云端可写模式并显示保存状态、重命名和删除；首个回答成功后创建并追加，后续回答只追加，失败保留回答并可重试，只有精确 `503 HISTORY_UNAVAILABLE` 启动本地演示；`401 AUTH_REQUIRED` 清理账号视图并返回登录，其他状态、网络错误、非法 JSON 或合同错误只显示安全重试。游客不请求该接口；新建对话不创建空记录，读写代际与 AbortController 阻止迟到结果覆盖新对话。
- 已对 25 个权威来源链接执行一次受控可用性检查：8 个 `available`、16 个 `access-blocked`、1 个 `unavailable`（HTTP 302）。可用性结果只用于安排人工复核，不会改变来源审核状态，也不会触发发布；输入清单见 `docs/qa/2026-08-07-authority-core-availability-input.json`。
- 已修正训练量证据链：ACSM 2009 关系改为 `qualifies`，明确其只限定渐进调整/负荷和频率，不单独支撑“训练量与肌肥大呈剂量反应”；该主张仍由 Schoenfeld 2017 综述关系支持。
- `knowledge:update-plan --as-of 2026-08-07` 显示来源暂无超过 180 天的更新项，13 条结论均已审核且已进入当前 authority-core 快照（待发布数为 0），并提示 `movement-learning` 主题暂缺；该缺口不改变当前 authority-core 的 25 来源发布门槛。
- 通过 NCBI 官方 E-utilities/PubMed 页面复核了 16 条 PubMed 元数据：标题、期刊和年份最终全部一致；记录见 `docs/qa/2026-08-07-pubmed-metadata-check.md`，不改变候选状态。
- `docs/superpowers/specs/2026-08-07-authority-core-publication-design.md` 已固化核心发布剖面；`packages/knowledge/src/publication-profile.ts`、`validateAuthorityCoreBundle` 和 profile-aware 原子发布已通过合成完整夹具验收。快照 manifest 必须记录 `publicationProfile`，发布失败会清理已落地的新版本目录；默认 `full` 发布门槛保持不变，核心投影不含 creator/action-demo。
- 创作者公开分享链接入口已增加严格合同；只接受 creatorId、HTTP(S) publicShareUrl、providedAt 和 providedBy，未知字段、危险协议、重复链接或不存在的创作者都会被缺口命令拒绝。
- 已将用户提供的第六条“约练背 vlog”抖音公开文案写入凯圣王候选补充包；当前共 6 条候选作品，仍不进入 authority-core 或正式聊天引用。
- `knowledge:review` 现会同时生成创作者身份与作品逐条审核队列；已生成 [2026-08-10-douyin-creator-review-queue.md](docs/qa/2026-08-10-douyin-creator-review-queue.md)，列出凯圣王 6 条候选作品、身份/商业分离警告和逐作品审核动作。该队列只供人工审核，不改变 candidate 状态、不发布媒体。
- Task 6 子进程集成测试覆盖非法输入不写入、跨包证据、符号链接越界、候选/发布计数、失败/成功发布、审核报告、两名创作者缺口、401/403/429、登录中间页和超时不重试。
- `POST /api/knowledge/search` 已实现严格 JSON、无缓存、只读活动快照检索；非法请求返回 400，未发布返回 503，快照损坏返回 500，错误响应不泄露内部路径或 Zod 细节。`APP_ENV=test` 只读取合成测试快照，`development/demo/production` 读取 `content/knowledge/published`。
- `/knowledge` 已实现低噪音检索工作区、主题/动作筛选、三类确定性结果、适用范围、证据强度、中文合同标签、来源展开、博主观点和动作演示的安全原链接；初始不自动搜索、不持久化、不访问外部站点。
- 知识页的新请求会取消旧请求，卸载会取消活动请求，过期结果不能覆盖当前状态；空输入就地报错并恢复焦点。
- 知识路由会从 `apps/web` 向上定位真实工作区根目录；Next.js 输出追踪只为知识路由纳入工作区标记和当前环境对应的已发布快照，避免部署产物遗漏仓库外数据。
- 知识页已在 1440×1000、1024×1000、720×500、390×844 完成匹配、来源、证据不足、医疗边界、无外部自动请求、无持久化、无溢出和无浏览器错误验收；视觉截图保存在 `artifacts/screenshots/knowledge-page/`。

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
corepack pnpm verify:structure
corepack pnpm verify:prototype
corepack pnpm verify
git diff --check
```

最近一次完整 `corepack pnpm verify`（2026-08-24）观察到：格式边界、ESLint、工作区类型检查、生产接入 readiness 守门、数据库结构、两次生产构建、正式工程结构、UI 边界与原型守门均通过；单元测试 394/394、集成测试 193/193、E2E 115 项通过且 85 项按视口条件跳过（共 200 项，0 失败）。浏览器矩阵覆盖 1440px、1024px、720px 矮视口和 390px 移动端，包括登录、自由问答、多轮、回答版本、反馈、账号历史、侧栏/抽屉、狼头降级与知识检索。显式数据库容器套件不属于本次聚合命令，生产云接入仍保持 No-Go。

2026-08-12 认证 Route Runtime 聚合复验已通过：focused 认证/runtime 11/11；完整 `verify` 的 297/297 单元、144/144 集成、85 个 E2E 与 39 个视口条件跳过均通过；生产构建将 `/api/auth/[...all]` 标记为动态 Route。一次性 localhost pgvector 中数据库集成 9/9 通过，随后删除精确命名的临时容器和本次下载镜像。该证据只证明本地配置门控的认证 API 边界；真实邮件/短信、云数据库、生产 Cookie 和正式部署仍为 No-Go，登录 UI 仅完成本地渐进接线。

2026-08-13 登录 UI 渐进认证切片聚合复验已通过：认证客户端 8/8、登录相关 Playwright 16/16；完整 `corepack pnpm verify` 通过，单元测试 305/305、集成测试 144/144、E2E 94/94 通过且 42 项按视口条件跳过（共 136 项）。浏览器覆盖明确 `AUTH_UNAVAILABLE` 演示回退、401 凭证失败停留登录页、手机号真实认证未接入且不调用邮箱端点；真实邮箱/短信、云数据库、生产 Cookie 和部署仍为 No-Go。

最近一次聚合复验还修正了演示历史导出夹具的时间依赖：删除时间现在基于实际会话更新时间递进一分钟，避免系统时钟晚于固定测试时间时触发仓储的单调时间保护；该修正不放宽生产历史校验。

`tests/e2e/formal-shell.spec.ts` 已迁移到自由问答合同，覆盖任意健身问题、已审核来源、模型补充、医疗安全边界、游客不持久化、页面内多轮追问、回答版本元数据、页面内反馈用途/原因校验、账号历史 ZIP 导出、游客导出隔离、下载失败公告、四档视口、安全媒体外链卡和本地限额边界；旧固定演示流不再阻塞聚合门槛。本轮混合检索评测 11/11、集成测试 144/144、类型检查和 lint 通过。新增本地推理生命周期集成测试 10/10、媒体 reducer/流式协议测试、feedback/history service boundary 测试和 server quota repository/service 测试，覆盖能力降级、严格事件、过期代际、协议失败、Worker 清理、媒体去重、事件顺序、账号隔离、游客拒绝、配额并发和事务冲突。

2026-08-11 持久配额 PostgreSQL adapter 聚合复验已通过：`packages/auth/src/postgres-quota-repository.test.ts` 4/4、`@wild-force/auth` 类型检查通过；一次性 `pgvector/pgvector:pg16` localhost 容器中 `corepack pnpm test:database:integration` 7/7 通过，新增覆盖幂等键只计一次、窗口到期恢复、身份错配、事务回滚无桶/无幂等键残留和同桶并发最后名额恰好一允许一阻断。容器和镜像已删除；2026-08-12 正式应用已通过共享 runtime 导入 adapter，并为默认 `/api/chat` 增加显式配置 gate；云数据库、生产 Cookie 和公开生产防刷继续 No-Go。

2026-08-11 演示限额、可信认证上下文、聊天配额边界及此前反馈/历史服务、页面边界 builder、正式 fake session runtime、完成回答追加、反馈演示接线和账号历史导出后的聚合门槛已通过：单元测试 273/273、集成测试 144/144、E2E 85 项通过且 39 项按视口条件跳过（共 124 项），类型、lint、格式、构建、数据库结构、生产 No-Go、项目合同和原型守门均通过。可信认证上下文 focused 测试 5/5、聊天配额边界 focused 测试 3/3、认证/配额 gate 4/4、路由集成 6/6，演示限额切片的 focused 集成测试 4/4、桌面 Playwright 2/2、移动账号 Playwright 1/1 也包含在上述证据中。并发 8 worker 曾触发 `ERR_INSUFFICIENT_RESOURCES` 和导航超时；同用例单 worker 复现通过后，Playwright 守门固定为 2 worker，断言与重试次数未放宽。正式应用仍未接入真实认证、数据库或上传。

## 仍未完成

- 真实 Embedding 服务和云 PostgreSQL/pgvector 运行时仍未接入；当前已完成关系 schema/migration（批准的 `vector(1536)`，本地迁移已验证）、provider-neutral 知识库 store、claim 分段、缺失向量回填适配器、混合排序接口，以及正式 `/api/chat` 的配置门控 `VectorRetriever` 注入口与故障关键词回退。新增 `knowledge:index-local --version YYYY-MM-DD.N` 只允许 localhost 测试库，幂等投影 authority-core 快照和 claim segments；正式应用仍以 JSON 快照为事实源，默认配置仍是关键词检索，不能宣称已经启用真实语义检索。
- 百炼已完成一次开发环境流式预检；真实凭证、生产配额/故障监控和发布级稳定性仍未完成；
- 云数据库运行时与公开生产防刷；同源 Better Auth Route、账号历史读写 API、默认 `/api/chat` 认证/持久配额 gate、登录/退出 UI 渐进接线和页面端读写决策已完成配置门控验证，但真实邮箱/短信、跨设备历史同步、生产 Cookie 配置和正式云环境 UI 验收仍未完成。
- 两名抖音创作者各 20 条候选/10 条审核通过作品仍属于后续 creator-supplement 门槛；真实生产模型、动态创作者媒体补充和账号服务仍未完成；已审核 authority-core 的动态引用与模型编排已在正式 `/api/chat` 切片中完成。
- 云数据库、生产 Cookie 下的反馈实测、审核工作流和跨设备同步；配置门控的 `POST /api/feedback`、Cookie Session 授权、账号范围幂等判断、PostgreSQL feedback adapter 与页面持久/演示/游客三模式接线已经实现，但不等同于审核后台或生产发布。
- 正式 Cookie/云数据库/跨设备账号历史同步和数据治理实现；当前已完成配置门控历史读写 API、页面端严格读写/回退决策、本地 PostgreSQL history adapter、provider-neutral 内存历史服务、页面轮次边界、正式 fake session runtime 和本地导出格式，但不等同于正式跨设备账号历史；
- 生产域名、中国大陆 ICP 备案路径、正式部署和运行监控。

## 仍需人工确认

- 原生浏览器精确 200% 缩放，而不是 720×500 等效 CSS 视口；
- 至少一台真实触屏手机上的抽屉手势、软键盘、刘海安全区和输入区体验；
- 腾讯云北京 PostgreSQL 实例开通、版本/扩展权限、连接白名单、备份恢复演练和实际成本上限；
- 百炼 Workspace、API Key、生产配额、隐私保存期限与数据处理协议评估；
- 真实迁移窗口、回滚演练、运行监控和生产告警；
- 医学/康复高风险内容逐条人工审核，以及抖音创作者补充内容的身份、专业背景和作品审核；
- 真实邮箱/短信认证、白名单注册、账号数据治理和部署备案。

## 下一批准门槛

1. 下一实施切片必须复用当前锁文件、模块依赖方向、Design Token 和聚合 `verify` 门槛；
2. authority-core 后续版本新增或修改来源、官方内容、结论和证据关系时，仍必须先由真实审核人逐项决定；未批准记录不得进入新快照，测试夹具不得冒充真实语料或正式快照；
3. 配置门控的本地认证 Route 与登录 UI 同源渐进接线已完成 focused 验证；真实手机号/OTP、云数据库、生产 Cookie、模型和数据治理仍须分别获得接入授权与回滚证据；
4. 正式对接外部服务前，再次核验当前 API、价格、配额、地域、隐私和故障边界并获得凭证/费用授权；
5. 域名、ICP 备案、生产资源、回滚和健康信号齐备前，正式发布与公网展示保持 No-Go。

当前数据库下一动作已登记在 `docs/superpowers/plans/2026-08-08-wild-force-knowledge-provider-verification.md`，决策记录见 `docs/qa/2026-08-10-production-access-readiness.md`：知识迁移/投影、Better Auth schema、官方 Drizzle 适配器和 localhost 5/5 集成测试均已完成；正式云实例与应用运行时接入仍需产品负责人单独批准真实账号权限、价格/配额、隐私边界、备份恢复和迁移窗口。认证策略、Better Auth 工厂与数据库适配器设计已固化在 `docs/superpowers/plans/2026-08-11-wild-force-better-auth-adapter.md` 与 `docs/superpowers/specs/2026-08-11-wild-force-auth-database-design.md`。生产接入的无网络 No-Go 机械验证已纳入 `verify`。

当前正式聊天已接入自由问答前端、页面内多轮上下文与 `/api/chat` 流式合同；因无百炼模型凭证，非测试环境仍向用户显示明确不可用状态。authority-core 正式快照、profile-aware 只读 API、独立用户搜索页面和真实权威语料已完成。账号反馈已接入配置门控的同源 Route、Cookie Session、共享 PostgreSQL runtime 和事务审计；云数据库、生产 Cookie 实测与审核后台仍未完成。

2026-08-12 账号反馈上传 Route 纵向切片已实现：严格 `POST /api/feedback` 在鉴权前拒绝无效请求，只从 Better Auth Cookie Session 建立账号 actor，反馈与 `submitted` 审计沿用同一事务；首次提交返回 201，同账号同载荷重试返回 200，账号或载荷冲突返回 409，所有响应 `no-store`。正式账号 UI 明示上传问答、来源和版本，游客仅页面内存，演示账号仅本地内存。聚焦测试 9/9、Web 类型检查、lint、项目合同守门和 `git diff --check` 已通过；独立审查代理因外部 503 未运行，主代理审查修复了手动重试 ID 复用与 ISO 偏移时间比较。未重跑数据库容器、完整 E2E 或聚合 `verify`，因为本切片未修改 schema/adapter SQL，生产仍为 No-Go。

账号反馈后续增量验收：桌面持久模式 Playwright 单用例 1/1 通过，观察到上传范围告知、503 后表单保留、同一完整载荷手动重试和成功公告。真实 Cookie Session + PostgreSQL 组合用例已加入现有 `better-auth-postgres.test.ts`，但 Docker Hub OAuth token 端点连续两次 EOF，镜像未下载、容器未创建；本机没有可复用 PostgreSQL/psql。该安全/持久化门禁保持待执行，不改用内存替代，也不据此声称数据库整链路已验证。新增测试后的 lint 与 `git diff --check` 已通过。

当前下一动作：用本地确定性 Embedding 替身跑通 `knowledge_embeddings` 的真实 pgvector SQL 集成，再把已验证的 provider 注入正式聊天运行时；接入真实 Embedding 或云数据库前仍须单独确认凭证、费用和数据处理边界。回答版本页面与 localhost PostgreSQL 并发门禁已在 2026-08-13 完成。真实邮箱/短信、云数据库、生产 Cookie、公开生产防刷、审核后台、跨设备同步和正式部署继续保持 No-Go。

2026-08-16 本地 MVP 知识索引切片已完成：`buildAuthorityCoreClaimSegments` 为活动 authority-core 快照稳定生成一条 claim segment，`projectAuthorityCoreClaimSegments` 使用事务和唯一键幂等写入 `knowledge_segments`，`backfillKnowledgeEmbeddings` 只向注入的 provider 请求缺失向量并以 1536 维/cosine 合同写入 `knowledge_embeddings`；新增 `knowledge:index-local` 受控命令。`APP_ENV=demo` 现在读取真实 authority-core 快照、使用离线 fake model 并跳过认证/配额，适合无凭证本地 MVP；development/production 边界不变。中文自然问句检索已补充二/三字片段匹配。相关聚焦测试 8/8、聊天路由 16/16、检索评测 11/11、全工作区 typecheck、lint、构建和 `git diff --check` 已通过；真实 Docker/pgvector 组合测试尚未在本轮运行，真实 Embedding、云连接和正式运行时接线仍为 No-Go。

2026-08-12 回答多版本后端基础已实现但尚未交付 UI：严格合同已将逻辑 turn 与 1–10 个 `AnswerVersion` 分离，新增 `0008_history_answer_versions.sql`、标准化版本/两分钟预留表、选择外键与旧列镜像；provider-neutral history service、内存仓储、PostgreSQL adapter、Cookie Session 版本追加/选择 Route、聊天预留先于配额/模型的顺序和账号客户端已接通。聚焦证据为 contracts 9/9、history 单元 21/21、history boundary 4/4、history Route 17/17、chat Route 14/14、account client/write 17/17，contracts/history/db/web 类型检查、`db:check`（9 migrations）与 `git diff --check` 通过。页面状态机、版本切换/重新生成控件、浏览器流和真实 PostgreSQL 回填/并发仍未完成，因此该功能保持 in-progress / No-Go。

Better Auth 适配器切片已完成 memory 与 localhost PostgreSQL/Drizzle 合同验证；默认 `/api/chat` 已接入配置门控的可信上下文与持久配额边界，不读取 URL `identity`，只创建短期签名游客配额 Cookie，且不创建云端资源。

2026-08-13 答案版本切片已完成本地代码、浏览器和真实 localhost PostgreSQL 自动化闭环，但不代表云端或生产服务已交付：`createLiveChatResponse` 在异步流无 `done` 事件的安静 EOF 时释放版本预留；历史服务在 repository 前使用 `answerVersionWriteSchema` 严格校验版本内容和创建时间；账号重新生成由 `/api/chat` 原子 finalize 后，页面不会再通过初始 turn endpoint 重复写入。桌面 Playwright 1/1 自动化验证同一用户问题、生成中旧版可读、完成自动选择 `2 / 2`、正文和来源前后切换、选中旧版后追问使用旧版上下文，以及第 10 版禁用。真实 PostgreSQL 套件 `corepack pnpm test:database:integration` 本轮 2 个测试文件、12/12 通过，覆盖 0008 migration/backfill、旧列镜像、预留幂等、过期清理、事务回滚保留预留和最后名额并发；测试容器、匿名卷与本次下载镜像已按精确名称删除。contracts/history/db/web typecheck、lint、`db:check`、项目契约守门和 `git diff --check` 均通过。正式云运行、生产认证和部署继续 No-Go。
2026-08-13 受控知识更新计划修复了主题 ID 漂移：报告此前错误查找不存在的 `movement-learning`，现与知识合同统一使用 `exercise-learning`。`node scripts/knowledge-update-plan.mjs --as-of 2026-08-13` 输出 `missingTopicCount=0`、`automaticPublication=false`；候选 authority-core 校验无错误，更新计划集成测试 2/2 通过。该命令仍只生成待复核清单，不会自动写候选或发布快照。
2026-08-13 健身回答评测已扩展到 11/11：新增“新手学习深蹲是否必须力竭”的动作学习用例，并直接加载活动 `authority-core / 2026-08-07.1` 断言创作者候选、动作演示和非权威内容未进入正式回答上下文。既有训练频率、训练量、蛋白质、睡眠恢复、矛盾观点、证据不足、疼痛、用药和伪造引用边界继续通过；lint、全工作区 typecheck、项目合同守门和 `git diff --check` 通过。
2026-08-13 新增只读 `knowledge:creator-queue` 审核队列命令：当前 6 条凯圣王/谭成义三分化作品全部结构化输出标题、博主、原链接、摘要、风险、商业标记、展示资格、阻塞原因和五项人工检查。实测 `candidateWorkCount=6`、`eligibleWorkCount=0`、`blockedWorkCount=6`；阻塞项包括创作者尚未准入、主题范围未核验、商业分离不明确、作品未发布和缺少动作演示映射。命令不修改候选、不自动发布，未知参数失败闭合；聚焦测试 2/2、lint、全工作区 typecheck 和 `git diff --check` 通过。
2026-08-13 六条创作者作品已增加独立的 `creator-review-mappings.json` 审核草稿：分别映射训练频率/训练量/渐进、卧推与热身、RM/RPE/组间休息、划船/垂直拉、深蹲/髋铰链/分腿动作和背部训练经验，并为每条记录固定“只能作补充、不能替代权威回答或个体处方”的用途文案。所有映射仍为 `draftStatus=unreviewed`，审核队列会验证每条候选都有映射，但不会把草稿转换成 `actionDemos` 或正式媒体卡；聚焦测试 2/2、lint、全工作区 typecheck 和 `git diff --check` 通过。
2026-08-13 新增本地 `knowledge:creator-review` 人工决定入口：仅接受已存在的创作者作品、`approve|restrict|reject`、具名非自动化审核人、ISO 时间和至少 10 字理由；决定按稳定 ID 追加到 `reviews.jsonl`，拒绝重复决定和时间倒退。命令明确返回 `publicationChanged=false`、`answerMediaEnabled=false`，不会修改候选作品或自动发布。临时仓库夹具验证单条 restrict 追加、候选文件不变、重复拒绝、自动化 actor 拒绝和未知作品拒绝，聚焦测试 2/2、lint、全工作区 typecheck 和 `git diff --check` 通过。
2026-08-13 创作者审核队列现会显示每条作品最新的人工 `approve|restrict|reject` 决定：reject 永久阻断，restrict 作为“受限制使用”决定可继续接受其余发布门槛，限制理由始终保留；新增只读 `knowledge:creator-publish-check`，逐条汇总创作者准入、主题范围、商业分离、作品状态、人工决定和动作演示映射门槛，不写候选、不发布快照。当前六条作品均为 `not-ready`（0/6 可发布），主要仍缺人工决定、创作者准入和 action demo；队列/发布检查聚焦测试 5/5、全工作区 typecheck 与 `git diff --check` 通过。
2026-08-13 新增显式 `knowledge:creator-action-demo-draft` 入口：只接收严格 `ActionDemo` JSON，并要求引用已有普通风险、非商业、可访问的创作者作品，URL/作者一致，最新人工决定为 approve/restrict，核验时间不早于决定时间，动作位于该作品预设映射范围。命令只写独立 `candidate` bundle，拒绝 published、未决定、reject、范围错配和同 ID 内容冲突；完全相同输入可幂等重放，且始终返回 `publicationChanged=false`、`answerMediaEnabled=false`。聚焦测试 3/3 通过；当前真实六条作品没有被自动生成草稿或发布。
2026-08-13 已按产品确认新增独立 `CreatorSupplement` 非动作创作者补充链路，用于训练计划、RM/RPE、组间休息和经验分享等资料。严格合同已进入候选包、不可变快照 manifest、full/authority-core 投影、主题检索和 `reference-media` 回答投影；authority-core 始终排除创作者补充，医疗/证据不足结果没有媒体。新增 `knowledge:creator-supplement-draft`，只接受已有 approve/restrict 人工决定、作者/作品/URL 一致、普通风险非商业作品、预设主题范围和 candidate 状态，支持原子写入、完全重放与冲突拒绝，不自动发布。合成 full 快照验证非动作补充按主题进入检索与回答卡，聚焦单元测试 130/130、集成测试 22/22 通过；当前真实六条视频仍未被自动审核或发布。

2026-08-16 本地 MVP 启动切片已完成：新增根目录 `corepack pnpm dev:mvp`，跨平台启动 Next.js 本地服务器并强制 `APP_ENV=demo`、关键词检索和离线 fake model；它读取真实 `authority-core / 2026-08-07.1`，不连接模型、数据库或其他外部服务。`WILD_FORCE_MVP_PORT` 可覆盖默认端口 3000，并使用独立 `.next-mvp` 构建目录避免与旧开发进程互锁；development/production 的认证和模型门控不变。已实际验证 health、NDJSON 聊天流和浏览器入口/游客问答；lint、typecheck、format、production build 与聊天/检索聚焦集成测试（21/21）通过。
2026-08-14 正式聊天运行时混合检索注入口已完成：新增 server-only `knowledge-retrieval-runtime`，默认/非法/缺失提供者均诚实使用 keyword，只有显式 `hybrid` 且注入 `VectorRetriever` 时启用混合排序；提供者失败回退同一活动快照的关键词结果，Abort 不被吞掉，医疗问题在提供者调用前短路。诊断不含问题正文、回答或原始错误。聚焦混合单测 5/5、运行时集成 5/5、聊天/检索相关集成 31/31 通过；聚合 `corepack pnpm verify` 最终通过，包含单元 366/366、集成 181/181、E2E 106 通过且 78 条按视口条件跳过，以及格式、lint、类型、数据库结构、生产 No-Go、生产构建、项目结构与原型合同守门。聚合门同时修复了两个陈旧验收夹具：formal session 旧单答案结构，以及浏览器历史 mock 未模拟 Route 的答案版本投影；未放宽生产合同或浏览器断言。真实 Embedding、pgvector 查询 adapter、云资源和生产凭证仍为 No-Go。

2026-08-16 聊天多轮布局回归已修复：`.body`/`.workspace` 增加 Grid 最小高度和溢出边界，来源卡片改为分行布局，回答区在多轮内容增长后保持在内部滚动容器；新增滚动跟随逻辑，默认跟随最新回答但保留用户主动上翻的位置。新增桌面回归用例，桌面与移动正式聊天 E2E 本轮 62/62 通过（26 条按项目条件跳过），相关 lint、typecheck、format 和 `git diff --check` 通过。
2026-08-16 聊天行为回归已修复：追问检索会携带上一轮问题，但本地 fake model 不再把纯社交输入（如“你好”）当作健身问题复用第一条知识上下文；命中社交输入时直接返回简短问候，不发出无关权威引用。新增 fake model 单元回归和桌面多轮浏览器断言，单元 376/376、集成 182/182、桌面 E2E 1/1、lint、typecheck、format 与 `git diff --check` 均通过。真实模型接入、医学动作评估、云数据库和生产部署仍不因该本地修复而改变 No-Go 状态。

## 当前风险

- 参考源码与狼头图片已获产品负责人确认可用于正式产品；正式外壳只使用 `apps/web/public/brand` 的批准副本，不把原型目录作为运行时依赖；
- 聊天反馈已区分游客页面内存、账号演示内存和配置门控持久上传；持久 Route 已完成聚焦合同验证，但尚无真实云数据库、生产 Cookie、审核后台与浏览器整链路证据。账号聊天 UI 已消费配置门控的历史读写 API，云端保存边界已通过浏览器验证；保留的 `/api/chat/demo` 使用两条固化演示来源，正式 `/api/chat` 则只读取活动 authority-core 快照，以上能力都不能被当成生产服务；
- 知识库已有真实 `authority-core / 2026-08-07.1` 活动快照；测试中的合成完整包和夹具只用于证明工程能力，不能冒充该真实快照或新增已审核来源；
- 原生 200% 缩放、真实手机软键盘和触屏体验尚缺人工设备证据；
- 中国大陆公开部署所需域名和 ICP 备案尚未完成；腾讯云 pgvector 与百炼 Embedding 的官方能力参数及 1536 维选型已完成文档核验，但账号权限、实际价格/配额、服务协议数据处理边界、凭证、备份恢复演练和江西网络实测仍未完成接入前验证。

更新条件：视觉基线、正式页面迁移、技术栈、账号数据规则、服务商或正式工程实施状态发生变化时同步更新。
