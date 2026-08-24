# 野性力量 shadcn/ui 组件采用设计规格

日期：2026-08-23

## 目标

在不改变野性力量现有品牌视觉和业务行为的前提下，引入 shadcn/ui 的成熟交互与无障碍基础，逐步替换登录页、聊天页、模型配置页和知识检索页中重复的手写交互组件。

## 已批准的视觉边界

- 保留骨白画布、煤黑文字、发丝线、熔岩橙焦点色、椭圆按钮和低噪音聊天布局。
- 不采用 shadcn/ui 默认的紫色主题、厚重阴影、大面积圆角卡片或默认营销型布局。
- shadcn/ui 组件通过项目主题变量和局部 `className` 适配现有 `DESIGN.md` 令牌。
- 不修改原始落地页源码、狼头 Canvas/WebGL、落地页过渡和品牌入口结构。

## 组件范围

第一批建立项目自有的 shadcn 风格组件目录 `apps/web/src/components/ui/`：

- `button.tsx`
- `input.tsx`
- `textarea.tsx`
- `select.tsx`
- `checkbox.tsx`
- `dialog.tsx`
- `alert-dialog.tsx`
- `sheet.tsx`
- `badge.tsx`
- `skeleton.tsx`
- `tooltip.tsx`
- `utils.ts`（类名合并工具）

组件采用 Radix primitives 与 CVA；组件代码归项目所有，避免运行时依赖外部组件源码或远程服务。

## 页面迁移顺序

### 1. 模型配置页

替换模型名称、接口地址、模型标识、API Key、显示/隐藏、测试、保存、删除和返回按钮。

验收：保存、测试、删除、API Key 不回显和跳转行为不变；字段错误仍能关联到对应控件；390px 无横向溢出。

### 2. 登录页

替换邮箱/手机号和密码/验证码输入、登录/注册主按钮、模式切换按钮、演示码按钮，以及联系管理员 Dialog。

验收：邮箱/手机号、密码/验证码、白名单注册、游客入口和认证失败焦点恢复行为不变；Escape 关闭 Dialog，关闭后焦点回到触发按钮；狼头与落地页效果不变。

### 3. 知识检索页

替换搜索输入、主题 Select、动作 Select、检索按钮、建议问题按钮和加载 Skeleton。

验收：空输入校验、请求取消、结果状态、错误状态和筛选值不变；加载状态可被屏幕阅读器理解；390px 无溢出。

### 4. 聊天页

替换输入区、发送/停止按钮、模型 Select、状态 Badge、来源和回答操作按钮、反馈 Dialog、删除确认 AlertDialog。

验收：自由提问、停止、重试、模型切换、复制、点赞/点踩、反馈校验、历史删除确认和焦点恢复行为不变；回答正文和低噪音信息层级不被组件装饰覆盖。

### 5. 移动会话抽屉

使用 Sheet 替换当前手写移动模态抽屉和对应焦点陷阱；桌面展开/收起保留现有 272px / 72px 布局。

验收：移动端遮罩、Escape、关闭按钮、触屏打开和关闭后焦点恢复不变；桌面侧栏收起/展开往返不变。

## 交互与无障碍要求

- Button、Input、Textarea、Select、Checkbox 必须保留原有 label、`aria-describedby`、`aria-invalid`、`aria-live` 语义。
- Dialog、AlertDialog、Sheet 使用 Radix 的焦点管理，禁止重复实现全局键盘监听和焦点陷阱。
- 所有状态必须同时通过文字表达，不能只依赖颜色。
- 禁止把 API Key 写入组件状态以外的浏览器持久化介质；密码框切换只影响当前渲染。
- `prefers-reduced-motion` 下关闭非必要动画，组件仍保持可操作。

## 依赖与技术约束

- 使用当前锁定的 React 19、Next.js 16、TypeScript 6 和 pnpm 工作区。
- 新增依赖只允许 Radix primitives、CVA、clsx/tailwind-merge 中实际需要的包；不引入完整 UI 框架或 CSS 重置。
- 不使用 Tailwind 重写现有页面；组件样式使用 CSS Modules 或项目现有全局变量适配。
- 不从 `prototypes/` 导入运行时代码。

## 测试与验收

- 为 `cn`、Button variant、Select/Checkbox/Dialog/Sheet 基础状态增加组件测试或 DOM 合同测试。
- 运行既有单元、集成、E2E、格式、lint、typecheck、build 和项目契约检查。
- 浏览器验收覆盖 1440px 桌面、390px 移动端、键盘 Tab、Enter、Escape、焦点恢复和 reduced-motion。
- 组件迁移期间允许新旧实现短暂共存，但每个页面完成迁移后必须删除对应的不可达手写交互代码和重复样式。

## 非目标

- 不重做落地页、登录页或聊天页的整体视觉设计。
- 不改变认证、历史、知识库、模型配置、聊天 API 和状态机。
- 不在本切片中新增上传、图片识别、支付、管理员后台或生产部署能力。
