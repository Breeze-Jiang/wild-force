# 账号反馈上传纵向切片计划

1. `verified` 补充严格 HTTP 响应合同和失败测试。
2. `verified` 实现 Cookie Session 授权、事务提交与重复提交判定。
3. `verified` 实现同源客户端并区分持久、演示、游客三种反馈模式。
4. `verified` 聚焦测试 9/9、Web 类型检查、lint、合同守门和 diff 检查通过。
5. `verified` 已同步架构与项目状态；云数据库、生产 Cookie、审核后台和部署保持 No-Go。

## 后续增量证据

- `verified` 桌面持久反馈浏览器验收：严格账号历史 `200` 进入持久模式，页面明示上传范围；首次 `503` 保留对话框和内容，手动重试复用完全相同载荷并成功。单用例 Playwright 1/1 通过。
- `in-progress` 真实 Cookie Session + PostgreSQL 组合用例已加入 `tests/database/better-auth-postgres.test.ts`，覆盖白名单注册、Cookie 授权、反馈与审计读回、伪造 URL/Header 身份无效和 UTC/偏移时间幂等重试。
- `blocked` 上述数据库用例尚未执行：`docker.io` OAuth token 端点连续两次返回 EOF，本机无可复用 PostgreSQL/psql，且确认没有测试容器或镜像残留。保持原 `pgvector/pgvector:pg16` 一次性 localhost 方案，不以内存测试替代。
