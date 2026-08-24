# 野性力量登录 UI 认证运行时设计

## 状态与边界

- 状态：已实现并通过 focused 客户端/浏览器验收的本地渐进接线；当前默认演示登录仍保持可用。
- 目标：当同源 `/api/auth/[...all]` 配置可用时，让登录页通过 Better Auth Cookie Session 完成邮箱密码登录/白名单注册；配置缺失时继续使用现有本地演示，不把 `503 AUTH_UNAVAILABLE` 伪装成真实成功。
- 手机号真实登录、邮箱/手机验证码发送、云端历史、生产 Cookie、正式 `/api/chat` 认证配额 gate 和真实邮箱/短信仍不在本切片。

## 行为策略

```text
登录页提交
  -> 客户端校验
  -> 仅邮箱 + 密码尝试 /api/auth/sign-in/email 或 /sign-up/email
  -> 2xx -> /chat?identity=account（Cookie 由同源响应保存）
  -> 503 AUTH_UNAVAILABLE -> 明确显示“本地认证未配置”，继续本地演示登录
  -> 4xx/其他 -> 显示服务端错误，不降级为演示成功
手机号或验证码
  -> 先探测认证运行时
  -> 运行时可用 -> 明确显示“真实认证方式尚未接入”，不伪装成成功
  -> 运行时明确不可用 -> 保留现有本地演示路径
  -> 探测网络/服务错误 -> 停留登录页，不回退演示
```

- 同源请求使用 `credentials: 'same-origin'`，不把 Cookie、密码或验证码写入浏览器持久化存储。
- 客户端只读取稳定错误类别和安全消息，不展示 SQL、连接串、Better Auth 内部堆栈或密钥。
- 本地演示 fallback 只在服务端明确返回 `AUTH_UNAVAILABLE` 时发生；白名单拒绝、密码错误和数据库运行时错误不得 fallback。
- 页面仍保留邮箱/手机号、密码/验证码视觉选项，未接入的手机号和验证码路径必须就地说明边界。

## 验收标准

1. `POST /api/auth/sign-in/email` 成功时，浏览器保持同源 Cookie，并跳转账号聊天；不读取 URL 参数作为授权依据。
2. `POST /api/auth/sign-up/email` 被服务端白名单拒绝时，页面显示“该账号尚未获得内测资格，请联系管理员”，不进入聊天。
3. 认证 Route 缺少配置返回 `503 AUTH_UNAVAILABLE` 时，演示邮箱密码/验证码流程仍可进入现有本地聊天，但页面明确标记为本地演示。
4. 真实 Route 返回其他 4xx/5xx 时，页面停留在登录页并显示可理解错误，不创建演示会话。
5. 手机号或验证码提交不会调用未接入的真实端点，不会显示成功，不会创建 Cookie 或演示账号。
6. 失败、切换方式和卸载时不残留请求状态；密码和验证码不进入 Local Storage、Session Storage、IndexedDB、Cache Storage 或日志。
7. 账号聊天点击退出时先调用同源 `/api/auth/sign-out`；成功才清理页面账号状态并返回登录页，真实退出失败时停留聊天页并显示安全错误，只有明确 `503 AUTH_UNAVAILABLE` 才允许本地演示退出回退。

## 已观察证据

- 浏览器认证客户端 focused 测试 7/7 通过。
- 登录相关 Playwright 场景 16/16 通过，覆盖演示回退、认证 4xx 停留、手机号未接入和游客/白名单既有路径。
- 退出认证客户端 focused 测试 8/8 通过；账号退出失败 Playwright 场景通过；localhost Route 集成测试覆盖 Cookie Session 退出后的空 Session。

## 非目标

- 不实现真实短信/邮件发送、手机号 provider、验证码 provider、密码重置或账号注销。
- 不把登录 UI 接线宣称为云端历史、生产认证或公网发布。
