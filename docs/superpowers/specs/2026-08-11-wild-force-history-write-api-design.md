# 野性力量账号历史写入 API 设计

## 文档职责与状态

本文回答一个问题：已经完成 Cookie Session → 账号历史只读 API 的基础上，如何以最小、可回滚的服务端切片接入账号历史创建、追加、重命名和软删除。

- 状态：已批准方案 A 的实现设计，等待进入文件级实施计划。
- 复用：`@wild-force/history` 现有 service/repository 合同、PostgreSQL adapter、Better Auth Cookie Session 和 `account-history-runtime.ts`。
- 不创建云资源、不改变数据库 schema、不接入真实生产 Cookie、邮件/短信或正式 `/api/chat` gate。
- 页面端本切片继续保持既有决策：严格云端历史为只读；页面写入客户端另立下一切片。

## 目标与非目标

### 目标

账号 Session 成功后，可信服务端可以接受四类历史写入，并返回稳定、严格、可重试的结果：

1. 创建一个空的活动会话；
2. 向活动会话追加一个完整问答轮次；
3. 修改活动会话标题；
4. 将会话软删除，使其立即不再被正常历史列表和读取接口访问。

### 非目标

- 不在本切片把聊天页面从只读模式切换为云端可写；
- 不实现历史会话选择后的完整旧消息回显；
- 不实现物理清除任务、7 天主库清除、30 天备份清除、导出下载 API 或审核后台；
- 不接受 URL `identity`、请求体 `accountId`、自报 Header，或由客户端代码解析后自报的 Cookie 值作为授权依据；浏览器只负责发送同源 Cookie，解析与授权只发生在服务端 Better Auth 边界；
- 不新增依赖、迁移、队列、云数据库、邮件/短信或生产部署。

## 方案选择

### 方案 A：资源型写入 API（采用）

```text
POST   /api/history
POST   /api/history/{conversationId}/turns
PATCH  /api/history/{conversationId}
DELETE /api/history/{conversationId}
```

优点是与现有 `GET /api/history` 对齐、每个操作有单一职责、错误和幂等语义可分别测试；服务端只需扩展已有 history runtime。页面写入接线可以在下一切片复用这些稳定接口。

### 方案 B：单一 mutation command

所有操作通过 `POST /api/history/mutations` 的 discriminated union 进入。文件较少，但错误、权限和幂等规则集中在一个大 Handler，后续页面和监控难以按资源操作区分。

### 方案 C：只实现追加

最快看到问答保存，但创建、重命名、删除仍需另一套合同，且无法覆盖 PRD 的会话管理验收，后续会返工。

## 授权与信任边界

| 操作 | 允许者 | 授权来源 | 拒绝行为 |
| --- | --- | --- | --- |
| 创建 | 活动账号 | Better Auth Cookie Session → `HistoryActor.account` | 无 Session：`401 AUTH_REQUIRED` |
| 追加 | 会话所属活动账号 | 服务端解析的 `accountId` + history service 所有权检查 | 不存在、已删除或跨账号：`404 HISTORY_NOT_FOUND` |
| 重命名 | 会话所属活动账号 | 同上 | `404 HISTORY_NOT_FOUND` |
| 删除 | 会话所属活动账号 | 同上 | 重复删除仍返回成功，避免泄露资源存在性 |

任何数据库、Session reader 或服务异常统一返回 `503 HISTORY_UNAVAILABLE`，不透传 SQL、Cookie、连接串或 provider 文本。写入失败绝不回退到本地演示。

## HTTP 合同

### 请求

请求体必须是 `application/json`，未知字段拒绝。服务端生成所有生命周期时间，客户端只提交业务内容。

```ts
// POST /api/history
{
  conversationId: string; // 已有 identifier 合同，作为创建幂等键
  title: string;          // 1–200 字符，去除首尾空白
}

// POST /api/history/{conversationId}/turns
{
  turn: {
    turnId: string;
    question: string;
    answer: string;
    citations: LiveChatCitation[];
    outcome: AnswerOutcome;
    metadata?: LiveAnswerMetadata;
  }
}

// PATCH /api/history/{conversationId}
{ title: string }

// DELETE /api/history/{conversationId}
// 无请求体
```

追加请求不接受 `createdAt`，由服务端在同一事务中生成轮次和会话更新时间；这样不会信任客户端时钟，也不会因重试时间变化而破坏历史顺序。

### 成功响应

- 创建：首次创建 `201`，同一账号相同 `conversationId` 和相同标题重放返回 `200` 及现有记录；
- 追加：新轮次 `200` 及更新后的会话记录；相同 `turnId` 和相同业务内容重放返回 `200` 及原记录；
- 重命名：`200` 及更新后的会话记录；相同标题重复提交保持成功；
- 删除：首次和重复删除均返回 `204`，响应不包含会话正文。

### 稳定错误

扩展现有 `historyApiErrorSchema`，允许以下错误码：

| HTTP | 错误码 | 含义 |
| --- | --- | --- |
| 400 | `HISTORY_INVALID_REQUEST` | Content-Type、JSON 或字段合同无效 |
| 401 | `AUTH_REQUIRED` | 没有活动账号 Session |
| 404 | `HISTORY_NOT_FOUND` | 不存在、已删除或不属于当前账号 |
| 409 | `HISTORY_CONFLICT` | 相同幂等 ID 对应不同内容，或资源状态冲突 |
| 503 | `HISTORY_UNAVAILABLE` | 配置、Session reader、数据库或事务不可用 |

错误体始终为 `{ error, message }`，`message` 是面向用户的短文案，不包含内部原因。

## 幂等、并发与失败语义

- 创建以 `conversationId` 去重；只有当前账号内相同标题才视为成功重放，其他 ID 碰撞统一返回不含所有者信息的 `409 HISTORY_CONFLICT`。
- 追加以 `conversationId + turnId` 去重；完全相同的业务内容是成功重放，不同内容是 `409 HISTORY_CONFLICT`。
- PostgreSQL adapter 现有同会话 advisory lock 继续串行化追加、重命名和删除；不新增锁协议。
- 业务写入先经过服务端 Session 和 history service；API 不直接调用 repository。
- 事务失败、连接断开或提交结果未知时返回 `503`；客户端可使用相同 `conversationId`/`turnId` 重试，不产生重复轮次。
- 删除采用现有软删除；删除确认后立即从列表和正常读取中消失，物理清除由后续数据治理切片负责。
- 写请求取消只影响客户端等待，不撤销已经提交的数据库事务；重试依靠幂等标识恢复。

## 模块与数据流

```text
Request
  -> route method/path validation
  -> account-history-runtime
  -> Better Auth Cookie Session
  -> HistoryActor(accountId, sessionId)
  -> history service (contract + ownership)
  -> existing PostgreSQL/in-memory repository transaction
  -> strict response schema
```

- `account-history-runtime.ts` 增加四个项目自有 Handler，统一 Session 解析、错误映射、`Cache-Control: no-store` 和请求合同解析；
- `apps/web/src/app/api/history/route.ts` 保留 `GET` 并增加创建 `POST`；
- 新增动态 Route 文件承载 `PATCH`、`DELETE` 和 turns `POST`，避免把 conversationId 作为请求体身份；
- `AuthRuntime.historyService` 继续复用现有完整 service，disabled runtime 在任何写入前返回 `503`；
- 浏览器 `account-history-client.ts` 本切片只保留读取合同，不在本切片暗接写入。

## 验收与质量门

### 必须通过的聚焦检查

- 合同单测：请求未知字段、过长文本、非法引用、错误码和成功响应均严格校验；
- Runtime 单测：无 Cookie、伪造 URL/Header、跨账号、已删除会话、重复 create/append、冲突内容、Session/数据库异常和 no-store；
- Route 集成：GET 行为不回归，四个写方法都只从服务端 Cookie 获得账号；
- 既有 PostgreSQL adapter 测试继续作为底层事务证据；本切片不修改 adapter/schema 时不重复 Docker-backed 数据库套件；
- `node scripts/verify-project-contracts.mjs` 与 `git diff --check` 必须通过。

### Go / No-Go

本切片的 Go 只表示：本地配置门控的写入 API 合同、账号隔离、幂等和事务失败语义已被证明。云数据库、生产 Cookie、跨设备页面同步、物理删除、生产限流、真实模型和公网部署继续 No-Go。
