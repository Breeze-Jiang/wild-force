# 野性力量会话级自定义模型配置设计

日期：2026-08-23

## 目标

允许本地运行野性力量的用户在网页中配置一个 OpenAI Chat Completions 兼容模型，并立即在聊天页选择使用。配置只在当前服务进程和当前浏览器会话中有效，不写入数据库、环境文件或浏览器持久化存储。

## 范围

- 新增 `/settings/models` 模型配置页。
- 支持填写模型名称、Chat Completions 接口地址、模型标识和可选 API Key。
- 支持保存、编辑、删除和测试连接。
- 配置成功后返回聊天页，自定义模型立即出现在现有模型选择器中。
- 当前只支持一个会话级自定义模型；百炼、OpenAI 和服务端环境变量模型继续保留。

不包含：数据库持久化、跨设备同步、管理员共享配置、多个自定义模型、生产密钥托管或付费服务接入。

## 用户流程

1. 用户在聊天输入区点击“添加自定义模型”。
2. 页面进入 `/settings/models`，显示现有会话配置或空表单。
3. 用户填写配置，可先执行“测试连接”。测试前页面明确说明测试可能产生一次很小的模型调用。
4. 用户点击“保存并使用”。服务端验证并把配置存入进程内存，响应设置不包含密钥的 `HttpOnly` 会话 Cookie。
5. 页面返回聊天页并刷新模型目录；新模型成为可选择项。
6. 用户可返回配置页编辑或删除。删除后模型立即从目录中消失，聊天页回退到第一个可用服务端模型。
7. 服务重启、配置到期或 Cookie 失效后，会话模型消失，用户需要重新配置。

## 页面设计

配置页沿用聊天页的白色实验画布、煤黑文字、发丝边框和熔岩橙状态色，不使用狼头或持续 WebGL。

页面包含：

- 标题和简短安全说明；
- 模型名称输入框；
- 接口地址输入框；
- 模型标识输入框；
- API Key 密码输入框，支持显示/隐藏；
- “测试连接”“保存并使用”“删除配置”“返回聊天”操作；
- 测试中、保存中、成功、验证失败、连接失败和超时状态。

API Key 不回显。编辑已有配置时只显示“已配置密钥”状态；只有用户输入新值时才替换旧值。

## 架构与数据流

新增项目自有 `SessionModelRegistry`，负责进程内配置生命周期。Route Handler 不直接持有全局 Map，而通过该接口读取、写入和删除配置，便于测试与后续替换。

会话记录结构包含：

```ts
{
  sessionId: string;
  label: string;
  baseUrl: string;
  model: string;
  apiKey: string | null;
  createdAt: number;
  expiresAt: number;
}
```

服务端生成至少 128-bit 随机会话 ID，并设置 `HttpOnly`、`SameSite=Strict`、`Path=/` Cookie。生产 HTTPS 环境增加 `Secure`。默认有效期为 8 小时；注册表读取时清理过期记录。

接口：

- `GET /api/models/session`：返回当前会话的安全元数据，不返回 API Key。
- `PUT /api/models/session`：校验并创建或更新当前会话配置。
- `DELETE /api/models/session`：删除当前会话配置并清除 Cookie。
- `POST /api/models/session/test`：使用提交的临时配置发起最小测试，不保存配置。
- `GET /api/models`：在现有服务端模型目录后附加当前会话模型的安全元数据。

聊天请求继续只提交 `modelId`。当选择会话模型时，聊天 Route 根据请求 Cookie 从注册表解析完整配置，并交给现有 `OpenAICompatibleModelClient`。浏览器永远不会从模型目录或聊天响应获得 API Key。

## 地址与请求安全

- 公网模型接口必须使用 HTTPS。
- 仅 `localhost`、`127.0.0.1` 和 `::1` 允许 HTTP，以兼容 Ollama、LM Studio 等本地服务。
- URL 不允许包含用户名、密码、片段或非 HTTP(S) 协议。
- API Key 可为空；为空时模型客户端不发送 `Authorization` Header。
- 请求超时沿用模型客户端边界；测试连接使用更短超时并允许用户取消。
- Route 响应设置 `Cache-Control: no-store`，错误信息不得包含 API Key、完整请求 Header 或上游响应正文。
- 会话配置仅用于当前 Cookie 对应的请求，不能通过浏览器提交其他会话 ID 读取。

## 错误处理

- 字段缺失或格式非法：返回 `400 MODEL_CONFIG_INVALID` 并标记对应表单字段。
- 接口地址不符合安全规则：返回 `400 MODEL_ENDPOINT_REJECTED`。
- 测试连接失败或上游拒绝：返回 `502 MODEL_TEST_FAILED`，只展示归一化提示。
- 测试超时：返回 `504 MODEL_TEST_TIMEOUT`。
- 会话配置不存在或已过期：聊天请求返回 `503 MODEL_UNAVAILABLE`，模型目录不再展示该模型。
- 服务端环境模型不受会话配置失败影响。

## 测试与验收

自动检查覆盖：

- URL 协议、loopback HTTP、凭证 URL 和非法协议校验；
- 注册表创建、更新、删除、过期和不同会话隔离；
- API Key 不出现在 GET 响应、Cookie、日志和错误消息；
- 空 API Key 调用时不发送 Authorization；
- 模型目录合并会话模型且未知模型拒绝；
- Chat Route 能用会话模型流式回答；
- 测试连接成功、失败、超时和取消；
- 配置页字段校验、保存后跳转、删除后回退和键盘可用性。

浏览器验收：

1. 在配置页填写本地或 HTTPS 兼容模型并保存，无需重启即可出现在聊天模型列表。
2. 刷新页面后配置仍在 8 小时会话期内有效。
3. 重启 Next.js 服务后配置消失。
4. DevTools 的 Local Storage、Session Storage、IndexedDB、模型目录响应和 Cookie 值中均没有 API Key。
5. 删除配置后模型立即消失，已有百炼或 OpenAI 环境模型仍可使用。
6. 桌面与 390px 移动端无横向溢出，错误提示不遮挡表单操作。

## 发布边界

该能力面向本地开发和 GitHub 拉取后的个人运行。它不是生产密钥管理方案。公开部署前必须单独设计登录授权、加密持久化、服务端密钥轮换、审计和 SSRF 防护，不得直接把本会话注册表作为多用户生产实现。
