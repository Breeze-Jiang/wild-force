# 野性力量 / Wild Force

健身知识 Agent 阿野：优先使用已审核知识库回答，并明确区分证据不足、模型补充和医疗安全边界。

## 本地启动

要求：Node.js `24.15.0`、Corepack、Docker Desktop。

```cmd
corepack enable
corepack pnpm install --frozen-lockfile
corepack pnpm setup:local
corepack pnpm dev:local
```

首次运行会：

- 在 `127.0.0.1:55432` 启动 PostgreSQL/pgvector；
- 创建 `apps/web/.env.local`（不会覆盖已有文件）；
- 应用项目迁移并创建受限运行账号；
- 不需要云数据库或模型密钥即可打开界面和离线知识检索。

打开 `http://localhost:3000/`。没有模型密钥时，页面仍可运行，但真实问答会明确显示“回答模型尚未配置”。

## 模型配置

本地开发时可直接在聊天页点击“添加自定义模型”，填写 OpenAI Chat Completions 兼容接口。网页配置立即生效，只保存在当前 Node 进程内存中，服务重启、主动删除或 8 小时后失效；API Key 不会写入数据库、环境文件或浏览器存储。

也可以复制 `apps/web/.env.example` 到 `apps/web/.env.local`，长期配置阿里云百炼、OpenAI 或其他兼容 `/v1/chat/completions` 的服务。环境文件中的密钥不要提交 GitHub。

网页配置只面向本地个人运行：公网接口必须使用 HTTPS；Ollama、LM Studio 等回环地址可使用 HTTP 并留空 API Key。该入口在生产环境关闭，不是生产密钥托管方案。

## 知识库

知识资料按 `导入 -> 校验 -> 审核 -> 发布 -> 索引` 流程处理。官方资料和科学文献进入 authority-core；抖音博主内容只进入独立待审核补充队列，审核通过前不会作为权威依据。

```cmd
corepack pnpm knowledge:validate
corepack pnpm knowledge:update-plan --as-of 2026-08-23
corepack pnpm verify:local
```

## 安全边界

- 游客对话不保存；登录用户历史保存到本机 PostgreSQL。
- 本地 Docker 只绑定回环地址；云 RDS 使用独立配置且强制 TLS。
- 健身建议不替代医疗诊断；疼痛、伤病、疾病或用药问题应咨询正规医疗机构。
