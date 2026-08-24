# 野性力量账号反馈上传接口设计

## 目标

把现有已验证的反馈合同、反馈事务服务和 Better Auth Cookie Session 串成一个最小纵向切片。登录且连接正式账号历史的用户可主动确认用途后上传当前回答反馈；游客和本地演示账号不进入持久化边界。

## 接口

- `POST /api/feedback`
- 请求体严格使用 `FeedbackSubmission`，拒绝未知字段。
- 账号身份只从服务端 Better Auth Cookie Session 解析，不读取请求体、URL 或自报 Header 中的账号字段。
- 新反馈返回 `201 { feedbackId, status: "submitted" }`。
- 同一账号以相同 `feedbackId` 重试完全相同的载荷，返回 `200 { feedbackId, status: "already-submitted" }`。
- 相同 `feedbackId` 对应其他账号或不同载荷，返回 `409 FEEDBACK_CONFLICT`。
- 非 JSON 或无效载荷返回 `400 FEEDBACK_INVALID_REQUEST`，未登录返回 `401 AUTH_REQUIRED`，配置或存储故障返回 `503 FEEDBACK_UNAVAILABLE`。
- 所有响应使用 `Cache-Control: no-store`。

## 隐私与失败边界

- 只有 `purposeAcknowledged: true` 才通过合同校验；提交会包含该轮问题、回答、来源、模型版本和知识版本。
- 服务端日志不得记录请求正文、Cookie 或反馈内容。
- 写入反馈和 `submitted` 审计沿用现有同一事务服务。
- 客户端使用同源 Cookie，不自动生成新 ID 重试；失败后保留对话框内容供用户手动重试。
- 本切片不新增 migration、管理后台、统计、云资源或生产部署。

