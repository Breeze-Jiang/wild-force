# 野性力量正式聊天认证与持久配额接入设计

## 状态与目标

- 状态：已批准采用方案 A，待实现与验证。
- 目标：仅当正式运行配置完整且 `CHAT_AUTH_QUOTA_ENABLED=true` 时，让默认 `POST /api/chat` 使用服务端 Better Auth Cookie Session 与 PostgreSQL 持久配额 gate。
- 游客仍可使用当前本地演示路径；正式 gate 不读取 URL `identity`、请求体账号字段或客户端自报 Header。

## 配置边界

启用正式 gate 必须同时满足：

```text
DATABASE_URL
AUTH_SECRET
AUTH_BASE_URL
CHAT_AUTH_QUOTA_ENABLED=true
```

任一配置缺失、占位或数据库不可用时，服务端返回非缓存 `503 AUTH_UNAVAILABLE`，不加载知识库、不调用模型、不创建部分配额记录。

`APP_ENV=test` 保留显式无 gate 的自动化 seam，继续使用注入的 fake model；该例外只存在测试环境，不能用于 development 或 production。

## 游客匿名配额标识

- 服务端首次收到无有效游客标识的请求时生成 128 bit 随机 ID，并使用 `AUTH_SECRET` 做 HMAC-SHA-256 签名；数据库只保存 `guest:` 前缀加随机 ID，不保存 IP、User-Agent 或请求正文。
- Cookie 名为 `wf_guest_quota`，属性固定为 `HttpOnly; SameSite=Lax; Path=/api/chat; Max-Age=3600`；`APP_ENV=production` 时必须额外使用 `Secure`。
- 只接受格式、签名和长度均有效的 Cookie；伪造值被替换为新的服务端标识，不作为已有桶键。
- 新签发 Cookie 必须同时附加在成功、429 和下游 503 响应；认证/配置在生成标识前失败时不签发。
- Cookie 不用于登录、画像、分析或跨服务关联。用户删除 Cookie 可重置游客额度，这是 Cookie-only 方案的已知剩余风险；公开生产防刷仍保持 No-Go，后续需单独批准 CDN/设备风险策略。

## 请求数据流

```text
POST /api/chat
  -> 解析严格 LiveChatRequest
  -> TrustedAuthContext（仅 Cookie Session）
  -> ChatAuthQuotaGate（服务端 bucketId + clientRequestId）
  -> published knowledge snapshot
  -> model adapter
  -> NDJSON answer stream
```

配额规则保持已批准合同：游客每小时 10 次，账号每天 50 次；同一 `clientRequestId` 在窗口内只计一次。配额检查失败时不访问知识库或模型。

## 失败语义

- 缺失/无效 Cookie：按可信上下文规则映射为游客，不接受客户端账号声明。
- 配额耗尽：返回 `429 QUOTA_EXCEEDED` 和准确 `Retry-After` / 恢复时间。
- 认证、配额存储、事务或配置故障：返回 `503 AUTH_UNAVAILABLE`，不泄露内部错误。
- 请求取消或模型失败：沿用现有 `/api/chat` 流式合同，不重复扣减相同幂等键。
- gate 通过后才允许加载知识库和模型；gate 阻止时必须可观察地短路。

## 非目标

- 不创建云数据库、生产 Cookie、邮件/短信服务或部署资源。
- 不改变 `/api/chat` NDJSON 事件合同、知识来源标签或前端演示配额。
- 不实现管理员配额调整、费用告警、跨设备 UI 或生产审计报表。

## 验收

1. 配置完整时，默认 `/api/chat` 使用注入的 auth/quota gate。
2. 配额耗尽返回 429，并断言知识库/模型未被调用。
3. gate 依赖故障返回 503，且不产生下游调用或部分记录。
4. 缺失配置保持明确 503，不静默启用演示或连接数据库。
5. 同一 `clientRequestId` 重试只计一次；并发最后名额一允许一阻断。
6. 现有游客、账号页面、历史写入、停止/重试和移动端 E2E 不回归。
