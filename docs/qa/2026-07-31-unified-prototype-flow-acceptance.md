# 野性力量统一原型流程验收记录

## 范围

- 统一入口：`/prototypes/login-a/`
- 登录演示：落地页 → 登录门 → `?identity=account#welcome`
- 游客演示：落地页 → 登录门 → `?identity=guest#welcome`
- 身份边界：刷新恢复、非法值降级游客、退出或登录入口返回 `login-a/#login`
- 回归范围：桌面/移动聊天七状态、侧边栏、移动抽屉、生成与重试、来源、反馈、会话、低动效和页面错误

## 自动验收

2026-07-31 在当前工作树实际观察到：

```text
node --check prototypes/login-a/app.js                    退出 0
node scripts/verify-login-prototypes.mjs                 退出 0
node --check prototypes/chat-a/app.js                    退出 0
node scripts/verify-chat-prototype.mjs                   退出 0
node --check scripts/verify-chat-browser.mjs             退出 0
node scripts/verify-chat-browser.mjs                     退出 0
```

真实 Chromium 验收观察到：

- 1440×1000 和 390×844 均从 A 版落地页点击 `OPEN` 进入登录门；
- 两个视口均完成登录演示和游客演示，进入聊天后 URL、页面身份和历史可见性一致；
- 登录和游客身份刷新后保持一致；
- 登录退出和游客选择登录均返回 `login-a/#login`；
- `identity=unexpected` 降级为游客并隐藏历史；
- 原有七个聊天状态、272px ↔ 72px 侧栏、移动抽屉焦点循环、生成停止、失败重试、来源、反馈和会话删除继续通过；
- 验收会话未报告页面错误，页面级横向溢出检查通过。

## 独立审查

只读独立审查发现退出登录在导航前没有先隐藏当前登录态回答。实现已调整为先切回 `#welcome`、再切换游客状态、最后返回登录门；对应静态契约已加入，修复后完整静态和 Chromium 回归再次退出 0。B 版登录、原生精确 200% 缩放和真实触屏不属于本次自动跨页验收范围，继续保留为明确边界。

## 本次实现边界

- `identity` 查询参数只是本地展示枚举，不是认证令牌；
- 页面不发送认证、聊天或历史网络请求；
- 页面不使用浏览器持久化保存身份、凭证或聊天内容；
- 固定问答、演示来源、反馈和会话仍属于静态原型数据。

## 人工边界

- 原生浏览器精确 200% 缩放仍需人工验证；
- 真实触屏手机、软键盘和安全区仍需人工验证；
- 参考源码和狼图的生产授权仍未确认；
- 当前身份、历史、来源和回答均为本地演示，不能作为正式认证或真实 Agent 能力发布。
