# 野性力量回答多版本设计

## 文档职责与批准状态

本文定义 F10“重新生成回答”的产品语义、历史合同、数据库演进、配额、并发、授权和验证边界。

- 产品负责人已批准方案 B：同一用户问题保留多个回答版本，可以切换查看。
- 产品负责人已批准：继续追问使用用户当前正在查看的回答版本作为上下文。
- 产品负责人已批准：每个问题最多保留 10 个回答版本；达到上限后禁止继续生成，不自动删除旧版本。
- 基础隐私实现采用游客方案 A：游客每题 10 版由当前页面执行，服务端继续使用既有每小时 10 次总配额，不新增游客问题级追踪记录。
- 本设计不创建云资源、不接入生产环境、不改变知识来源或模型供应商。

## 用户行为

1. 完整回答显示“重新生成”入口。
2. 用户主动重新生成时保留原问题，不创建新的用户消息；每次主动重新生成创建新的 `clientRequestId`，并按既有配额规则计一次新回答。
3. 重新生成期间继续显示当前已选版本，并显示低噪音生成状态；版本切换和再次重新生成暂时禁用。
4. 新版本完整成功后保存并自动选中；失败或停止时保留原选择，不创建回答版本。
5. 有多个版本时显示紧凑的上一版、`当前序号 / 总数`、下一版控制。切换后回答、来源、参考媒体、版本元数据和反馈目标一起切换。
6. 用户从当前选中版本继续追问时，发送该版本的回答文本作为最近历史上下文。
7. 达到 10 个版本后禁用“重新生成”，显示“已保留 10 个版本”；已有版本仍可切换和反馈。
8. 游客版本只存在当前 React 页面内存；登录演示版本只存在明确标注的演示内存；严格云端模式持久化全部版本和当前选择。

## 方案选择

### 方案 A：标准化回答版本表（采用）

`history_turns` 只表示一次逻辑用户提问，新增 `history_answer_versions` 保存每个回答版本。版本有独立 ID、顺序、内容、来源、结果和模型/知识版本。

优点：问题与回答版本语义清楚；可用数据库约束 10 版本上限、连续序号和所有权；并发追加、幂等、反馈定位和后续审计可独立验证。

### 方案 B：版本数组 JSONB（拒绝）

迁移较短，但数据库难以约束版本 ID、数量、并发追加和单版本损坏，更新整个数组也会放大写冲突。

### 方案 C：每次重新生成追加新 turn（拒绝）

改动较少，但会把一次用户提问伪装成多轮提问，污染 100 轮上限、上下文和 UI，违反 F10。

## 领域与传输合同

### `AnswerVersion`

```ts
type AnswerVersion = {
  answerVersionId: string;       // 使用服务端流返回的 answerId，单会话内稳定
  ordinal: number;               // 同一 turn 内 0–9，数据库锁内分配
  answer: string;                // 1–12000 字符
  citations: LiveChatCitation[]; // 最多 8 条
  outcome: AnswerOutcome;
  metadata?: LiveAnswerMetadata;
  createdAt: string;             // 服务端 UTC 时间
};
```

### `ConversationTurn`

```ts
type ConversationTurn = {
  turnId: string;
  question: string;
  answerVersions: AnswerVersion[];       // 1–10，按 ordinal 升序
  selectedAnswerVersionId: string;       // 必须引用 answerVersions 内记录
  createdAt: string;
};
```

会话仍最多 100 个逻辑 turn；回答版本不占用 turn 数量。读取时任何重复 ID、重复/越界 ordinal、空版本数组、超过 10 个版本或悬空选择都使该会话失败闭合，不返回部分历史。

### HTTP 接口

保留现有会话接口，并扩展以下资源操作：

```text
POST  /api/history/{conversationId}/turns
POST  /api/history/{conversationId}/turns/{turnId}/versions
PATCH /api/history/{conversationId}/turns/{turnId}/selection
```

- 初始 `turns POST` 提交 `{ turnId, question, answerVersion }`，服务端写入逻辑 turn 和版本 0，并将其选中。
- `versions POST` 提交不含时间和 ordinal 的严格 `answerVersion` 业务字段；服务端在同会话事务锁内分配下一个 ordinal。
- `selection PATCH` 只提交 `{ answerVersionId }`；只有该 turn 已存在的版本可被选中。
- 成功响应继续返回严格 `ConversationRecord`，所有响应 `Cache-Control: no-store`。

稳定错误沿用历史错误合同，并新增：

| HTTP | 错误码 | 含义 |
| --- | --- | --- |
| 409 | `HISTORY_VERSION_LIMIT` | 该问题已有 10 个回答版本 |
| 409 | `HISTORY_CONFLICT` | 幂等 ID 对应不同内容、版本顺序或选择状态冲突 |
| 404 | `HISTORY_NOT_FOUND` | 会话、turn 或版本不存在、已删除或不属于当前账号 |

## 数据库演进

### 目标表 `history_answer_versions`

| 列 | 类型与约束 |
| --- | --- |
| `conversation_id` | `text`，外键到历史会话，级联删除 |
| `turn_id` | `text`，与 conversation 组成外键到逻辑 turn，级联删除 |
| `answer_version_id` | `text`，会话内稳定 ID |
| `ordinal` | `integer`，0–9，同一 turn 唯一 |
| `answer` | `text`，去除首尾空白后 1–12000 字符 |
| `citations` | `jsonb` 非空数组，读取时严格校验 |
| `outcome` | 四种已批准回答结果之一 |
| `metadata` | 可空 `jsonb`，存在时严格校验 |
| `created_at` | `timestamptz`，服务端 UTC 时间 |

主键为 `(conversation_id, turn_id, answer_version_id)`；唯一约束为 `(conversation_id, turn_id, ordinal)`。`history_turns` 新增 `selected_answer_version_id`，并通过复合外键引用同一 conversation/turn 下的版本。

### 名额预留表 `history_answer_version_reservations`

| 列 | 类型与约束 |
| --- | --- |
| `conversation_id` / `turn_id` | 复合外键到逻辑 turn，级联删除 |
| `client_request_id` | `text`，同一生成尝试的幂等键 |
| `account_id` | `text`，外键到账号并用于所有权复核 |
| `reserved_at` | `timestamptz`，服务端 UTC 时间 |
| `expires_at` | `timestamptz`，固定为预留时刻后 2 分钟 |

主键为 `(conversation_id, turn_id, client_request_id)`。2 分钟 TTL 覆盖现有 45 秒模型超时、知识检索、网络抖动和持久化提交；它不是用户数据保留期。正常失败、停止或完成会立即删除预留，TTL 只回收进程崩溃、连接丢失或清理请求失败留下的名额。

### 安全迁移顺序

1. **Expand**：创建版本表；给 `history_turns` 增加可空选择列，不删除现有 `answer/citations/outcome/metadata`。
2. **Backfill**：每个现有 turn 以原 `turn_id` 作为版本 ID、ordinal 0 写入版本表；设置选中 ID。回填在 migration 事务中执行，按主键幂等，任何无法分类的历史行使 migration 回滚。预留表只保存切片上线后的临时状态，不回填。
3. **Enforce**：确认每个 turn 恰好拥有版本 0 且选择不悬空后，将选择列设为非空并建立复合外键。
4. **Compatible write**：新 adapter 以版本表为事实源；每次选择或新增成功后，把当前选中版本镜像到旧回答列，使旧应用版本仍可读取。
5. **Contract later**：删除旧回答列必须在真实数据计数、语义抽样、应用回滚和恢复演练通过后另行批准，不属于本切片。

当前仓库和 localhost 测试数据库数据量小，可以使用单事务回填；正式数据库接入前必须重新测量行数、锁时长和迁移窗口。未知正式数据量时不声称该 migration 可直接用于生产。

## 授权、配额、幂等与并发

### 授权矩阵

| 操作 | 允许者 | 服务端范围 | 拒绝行为 |
| --- | --- | --- | --- |
| 追加版本 | 活动账号且拥有会话 | Cookie Session → accountId → conversation/turn | 缺 Session 401；跨账号统一 404 |
| 切换选中版本 | 同上 | 版本必须属于同一 conversation/turn | 跨账号或跨 turn 统一 404 |
| 游客页面切换/生成 | 当前页面用户 | React 内存 | 不调用历史 API |

URL、请求体 `accountId`、自报 Header 和前端隐藏状态都不授予权限。日志不记录问题、回答、来源或 Cookie。

### 配额

- 主动重新生成使用新的 `clientRequestId`，因此消耗一个新额度。
- 失败或停止后对同一生成尝试的恢复重试复用原 `clientRequestId`，不重复扣额度。
- 达到版本上限时客户端禁用入口；服务端也必须在模型调用前拒绝新增意图，不能只依靠 UI。
- 云端主动重新生成先调用预留服务。服务在同一会话 advisory transaction lock 内删除该 turn 的过期预留，计算 `正式版本数 + 活动预留数`；小于 10 才写入以 `clientRequestId` 标识的两分钟预留并允许进入配额/知识/模型链路。
- 相同账号、conversation、turn 和 `clientRequestId` 的活动预留重放返回原预留，不重复占位；同一 ID 对应其他资源或账号返回不泄露所有者的冲突/未找到错误。
- 预留成功后才消费聊天额度。若额度已经耗尽，服务立即释放刚建立的预留并返回现有额度错误；释放失败依靠两分钟 TTL 回收，同时记录不含正文的技术错误。
- 在预留服务和 chat gate 接通前，云端重新生成保持 No-Go，不能先调用付费模型再发现上限。

### 游客边界

- 游客没有云端 turn，当前页面在每个逻辑问题达到 10 版后禁用重新生成。
- 服务端不保存游客 conversation/turn/版本计数，不为严格执行每题上限新增匿名画像或清理责任。
- 游客即使刷新页面也仍受服务器生成的短期签名 Cookie 所对应的每小时 10 次总配额约束；刷新可能重置页面内“同一问题”的版本视图，但不会绕过小时成本上限。
- 该取舍优先保持 PRD 的游客正文不持久化和不建立匿名画像边界。若未来公开服务需要跨刷新严格执行每题上限，必须重新批准匿名数据字段、TTL、删除和隐私告知，不能在本切片暗增持久化。

### 幂等与并发

- 版本追加以 `(conversationId, turnId, answerVersionId)` 去重；相同业务内容重放成功，不同内容返回 `HISTORY_CONFLICT`。
- 名额预留以 `(conversationId, turnId, clientRequestId)` 去重；同一会话 advisory transaction lock 串行化预留、版本追加和选择更新。
- 两个并发重新生成都在上限前完成时获得不同连续 ordinal；竞争最后一个名额时只允许一个写入，另一个返回 `HISTORY_VERSION_LIMIT`。
- 版本成功持久化必须在同一事务中验证对应活动预留、追加版本、自动选中新版本、镜像旧列并删除预留。任何一步失败全部回滚，预留保持到手动重试或 TTL。
- 生成请求取消会终止未完成的模型流并尽力释放预留；完整版本一旦事务提交，不因浏览器取消而删除。
- 选择请求采用最后一个已提交请求为准；浏览器用 generation fence 防止迟到响应覆盖用户更新后的选择。

## 页面状态与数据流

```text
当前选中版本
  -> 点击重新生成
  -> 新 clientRequestId + 原子预留版本名额
  -> 配额检查；失败则释放预留
  -> 保留当前版本，流式生成候选版本
  -> 完整成功
  -> 游客/演示：追加到内存
  -> 云端：POST versions（幂等）
  -> 自动选中新版本
  -> 后续追问读取当前 selected version
```

- `use-live-answer` 需要把逻辑 turn 与回答版本分离；历史上下文从每个 turn 的当前选中版本生成。
- 重新生成不会把当前 turn 推入 `turns`，也不会添加用户问题。
- 新问题提交时才把当前逻辑 turn 加入已完成 turns。
- 版本切换控件只在 `answerVersions.length > 1` 时显示；使用固定尺寸，避免回答布局跳动。
- 反馈载荷使用当前选中版本的 `answerVersionId`、正文、来源和元数据。
- 完整成功但云端版本保存失败时，新回答标记“尚未保存”，保留在页面并提供使用相同 ID 的手动重试；不得伪装成已保存版本。

## 验收矩阵

### 必须验证

- 合同：1–10 版本、唯一 ID/ordinal、选择引用、严格未知字段、历史 100 turn 上限独立于版本数。
- 状态机：首次回答、重新生成成功/失败/停止、版本切换、切换后追问、达到 10 个版本、反馈目标随版本变化。
- 配额：主动重新生成新 ID 计一次；失败恢复同 ID 不重复；服务端版本上限在模型调用前短路。
- 游客隐私：游客版本切换和每题上限只在页面内；无历史写请求、无问题级版本记录；小时总配额仍由签名 Cookie 服务端执行。
- 预留：活动/过期清理、两分钟 TTL、相同请求重放、跨账号拒绝、配额失败释放、停止释放、崩溃后自动回收。
- 服务与 repository：初始版本、追加、选择、相同重放、冲突重放、跨账号、跨 turn、删除级联。
- 并发：最后名额只产生一个有效预留和一次模型准入；连续 ordinal；提交事务回滚无半个版本、悬空选择或误删预留。
- migration：旧 turn 全部成为版本 0；行数、答案语义、选中 ID和旧列镜像一致；失败整体回滚；重复应用由 migration journal 跳过。
- 浏览器：不新增用户消息、生成中旧版本仍可读、成功自动选新版本、旧版可切换、当前版本追问、10 版本禁用、失败保存可重试。
- 安全：Cookie Session 授权、跨账号 404、游客零历史写请求、响应 no-store、日志/错误不泄露正文或数据库详情。

### 增量验证策略

本切片运行新增合同/状态机/service/repository/Route 测试、Web/history/db 类型检查、`db:check`、单个桌面 Playwright 流程、项目合同守门和 `git diff --check`。只有 schema/adapter 变更要求一次 localhost PostgreSQL migration/并发组合测试；不重复无关知识库评测、完整多视口 E2E 或全量 `verify`。若 Docker Hub 仍不可用，数据库风险门保持未验证/No-Go，不改用内存测试替代。

## 非目标与发布状态

- 不实现删除单个回答版本、编辑回答、比较 diff、收藏版本或分享版本。
- 不接入手机号/OTP、云数据库、生产 Cookie、审核后台、生产监控或部署。
- 完成代码与聚焦检查只证明本地实现；migration 与真实 PostgreSQL 并发测试缺失时不能称为 merge-ready 或 release-ready。
