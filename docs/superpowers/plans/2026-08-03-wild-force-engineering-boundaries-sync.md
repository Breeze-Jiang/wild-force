# 野性力量工程边界同步 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将已批准的正式工程边界同步到根文档并建立可执行的一致性门槛，使项目明确结束第 4 步并进入第 5 步“锁定可验证技术栈”。

**Architecture:** `docs/superpowers/specs/2026-08-01-wild-force-engineering-boundaries-design.md` 继续作为完整非功能边界来源；`PRD.md`、`DESIGN.md` 和 `PROJECT_STATUS.md` 只记录各自消费者必须看到的摘要和链接。新增一个 Node.js 静态契约脚本，机械阻止视觉确认状态、阶段状态和关键边界数值发生漂移。

**Tech Stack:** Markdown、原生 Node.js ESM、`node:assert/strict`、`node:fs/promises`。

## Global Constraints

- 当前统一静态原型已经被确认作为正式工程视觉基线；后续只做局部优化，不推翻整体风格和页面结构。
- 管理员默认不能查看用户聊天正文；只有用户主动提交反馈时才允许授权人员查看对应问答。
- 普通技术日志保留 30 天，账号安全和权限审计日志保留 180 天。
- 删除或注销后立即停止正常访问；主数据库 7 天、备份 30 天内清除。
- 导出 ZIP 同时包含 Markdown 和 JSON。
- 游客每小时最多 10 次问答，登录用户每天最多 50 次问答。
- 月度总运行成本控制在 500–1500 元。
- 1 秒内显示检索状态，目标 5 秒内开始输出，普通问题目标 30 秒内完成。
- 内测月度可用性目标 99.5%，严重故障目标 4 小时内恢复，数据恢复点目标 24 小时。
- 持久数据、技术日志和模型处理优先使用中国大陆服务；未经批准和告知不把问答发送境外。
- 本计划不选择具体框架、数据库、模型、短信、邮件或部署服务商，不创建付费资源或生产凭证。
- 工作树已有与根文档重叠的未提交改动；未经用户另行授权，不暂存或提交这些文件。
- 依据仓库 `AGENTS.md`，子代理只用于只读探索或独立核验；文档修改、脚本修改和最终验证由主代理完成。

---

### Task 1: 建立跨文档一致性失败门槛

**Files:**
- Create: `scripts/verify-project-contracts.mjs`
- Test: `scripts/verify-project-contracts.mjs`

**Interfaces:**
- Consumes: `PRD.md`、`DESIGN.md`、`PROJECT_STATUS.md` 和正式工程边界设计文档的 UTF-8 文本。
- Produces: 退出码 0 表示关键边界和项目阶段一致；任一断言失败时以非零退出码和可修复中文信息停止。

- [x] **Step 1: 创建完整一致性检查脚本**

创建 `scripts/verify-project-contracts.mjs`：

```js
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const files = {
  prd: path.join(root, 'PRD.md'),
  design: path.join(root, 'DESIGN.md'),
  status: path.join(root, 'PROJECT_STATUS.md'),
  boundaries: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-01-wild-force-engineering-boundaries-design.md',
  ),
};

for (const file of Object.values(files)) await access(file);

const [prd, design, status, boundaries] = await Promise.all([
  readFile(files.prd, 'utf8'),
  readFile(files.design, 'utf8'),
  readFile(files.status, 'utf8'),
  readFile(files.boundaries, 'utf8'),
]);

for (const contract of [
  '管理员默认不能查看用户聊天正文',
  '普通技术日志保留 30 天',
  '账号安全和权限审计日志保留 180 天',
  '7 天内从主数据库清除',
  '30 天内从备份清除',
  'Markdown 和便于迁移的 JSON',
  '游客每小时最多 10 次问答',
  '登录用户每天最多 50 次问答',
  '500–1500 元',
  '5 秒内开始输出回答',
  '99.5%',
  '4 小时内恢复',
  '数据恢复点目标为最近 24 小时',
  '**No-Go**',
]) {
  assert.ok(boundaries.includes(contract), `正式工程边界缺少批准契约：${contract}`);
}

const boundaryFilename = '2026-08-01-wild-force-engineering-boundaries-design.md';
assert.ok(prd.includes(boundaryFilename), 'PRD 没有链接正式工程边界来源');
assert.ok(prd.includes('管理员默认不能查看用户聊天正文'), 'PRD 缺少管理员正文访问边界');
assert.ok(prd.includes('Markdown 和 JSON'), 'PRD 缺少聊天历史导出格式');
assert.ok(prd.includes('500–1500 元'), 'PRD 缺少内测成本边界');

assert.ok(design.includes('正式工程视觉基线'), 'DESIGN 没有记录视觉基线已批准');
assert.doesNotMatch(design, /仍等待[^。\n]*产品负责人视觉确认/, 'DESIGN 仍声称等待视觉确认');

assert.ok(status.includes('正式工程边界已批准'), 'PROJECT_STATUS 没有记录第 4 步完成');
assert.ok(status.includes('锁定可验证技术栈'), 'PROJECT_STATUS 没有进入第 5 步');
assert.ok(status.includes('node scripts/verify-project-contracts.mjs'), 'PROJECT_STATUS 没有声明一致性门槛');
assert.doesNotMatch(status, /等待产品视觉确认/, 'PROJECT_STATUS 仍声称等待视觉确认');

console.log('✓ PRD 已链接并摘要正式工程边界');
console.log('✓ DESIGN 已记录正式工程视觉基线');
console.log('✓ PROJECT_STATUS 已进入锁定可验证技术栈阶段');
console.log('✓ 正式工程关键边界数值和 No-Go 契约齐全');
```

- [x] **Step 2: 运行语法检查**

Run: `node --check scripts/verify-project-contracts.mjs`

Expected: PASS，无输出。

- [x] **Step 3: 运行新门槛并确认当前根文档失败**

Run: `node scripts/verify-project-contracts.mjs`

Expected: FAIL，首个错误为 `PRD 没有链接正式工程边界来源`。

- [x] **Step 4: 检查新脚本的本地数据边界**

Run: `Select-String -Path scripts/verify-project-contracts.mjs -Pattern 'fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB'`

Expected: 无匹配；脚本只读取本地文档，不访问网络或持久化产品数据。

- [x] **Step 5: 检查差异，不暂存**

Run: `git diff --check -- scripts/verify-project-contracts.mjs`

Expected: PASS；脚本保持未暂存，避免与当前脏工作树产生不完整提交。

### Task 2: 同步 PRD、设计基线与项目阶段

**Files:**
- Modify: `PRD.md:3-10, 54-63, 89-97, 228-239, 241-258`
- Modify: `DESIGN.md:3-10, 12-24, 262-273`
- Modify: `PROJECT_STATUS.md:3-7, 9-35, 37-71`
- Test: `scripts/verify-project-contracts.mjs`

**Interfaces:**
- Consumes: 已批准的正式工程边界设计。
- Produces: 面向产品、设计和后续工程 Agent 的不重复摘要；完整细节仍链接专项边界文档。

- [x] **Step 1: 更新 `PRD.md` 的文档关系和发布边界**

在文档职责中加入：

```markdown
- 正式工程的安全、隐私、性能、可用性、成本和失败处理硬边界以 `docs/superpowers/specs/2026-08-01-wild-force-engineering-boundaries-design.md` 为准；本文只保留影响产品行为的摘要。
```

在“3.3 发布范围”末尾加入：

```markdown
- 视觉基线：2026-08-01 已确认当前统一静态原型作为正式工程视觉基线，后续只做局部优化；
- 数据地域：持久数据、技术日志和模型处理优先使用中国大陆服务，未经单独评估、批准和明确告知不把用户问答发送境外；
- 内测预算：服务器、数据库、对象存储、短信、邮件和模型调用合计每月 500–1500 元；
- 使用限额：游客每小时最多 10 次问答，登录用户每天最多 50 次，达到限额时必须显示恢复时间；
- 性能目标：发送后 1 秒内显示检索状态，目标 5 秒内开始输出，普通问题目标 30 秒内完成；
- 可用性目标：月度 99.5%，严重故障 4 小时内恢复，数据恢复点目标 24 小时。
```

- [x] **Step 2: 更新 `PRD.md` 的身份、导出和隐私行为**

在“4.1 身份与会话规则”加入：

```markdown
- 管理员默认不能查看用户聊天正文；只有用户主动提交反馈时，授权人员才能查看该反馈关联的问答、来源和版本信息，并留下审计记录。
- 登录用户可以导出自己的云端历史；导出产物为 ZIP，同时包含 Markdown 和 JSON，跨账号或过期下载必须失败。
```

在“8. 隐私与数据边界”补充：

```markdown
- 普通技术日志保留 30 天，账号安全和权限审计日志保留 180 天；两者均不得记录聊天正文、密码、验证码或密钥；
- 删除或注销确认后立即停止正常访问；物理清除失败时保持不可访问并自动重试、告警，仍须满足主数据库 7 天、备份 30 天的清除期限；
- 游客限额标识必须短期、隐私保护且不能用于画像；具体技术方案必须在架构批准前完成隐私评估。
```

在“9. 产品质量与内测验证”的评测清单加入：

```markdown
- 管理员无法浏览聊天正文、反馈访问经过授权和审计、日志不包含正文、历史导出隔离、限额恢复时间、费用告警和备份恢复演练。
```

- [x] **Step 3: 更新 `DESIGN.md` 的批准状态**

将文档第 8 行的当前版本改为：

```markdown
- 当前版本：A 版视觉方向、狼头连续镜头、统一入口和完整聊天原型已经批准，并于 2026-08-01 确认为正式工程视觉基线；后续只做局部优化，不推翻整体风格和页面结构。静态原型已完成 1440×1000、1024×1000、720×500、390×844、跨页身份、键盘和低动效 Chromium 验收；原生 200% 浏览器缩放和真实触屏设备仍需人工验证。
```

在核心设计方向加入：

```markdown
- 正式工程必须复用本文的 Design Token、页面层级和响应式规则；未经新的设计批准，不得以框架默认组件或通用 AI 模板替换当前视觉基线。
```

- [x] **Step 4: 更新 `PROJECT_STATUS.md` 的当前阶段和门槛**

将“当前阶段”改为：

```markdown
项目已完成开发前第 4 步“明确项目边界和非功能需求”，当前进入第 5 步“锁定可验证技术栈”。统一静态原型已被确认为正式工程视觉基线；安全、隐私、性能、可用性、成本、限额、删除、导出和失败处理边界已批准并记录在 `docs/superpowers/specs/2026-08-01-wild-force-engineering-boundaries-design.md`。

这不代表正式 Next.js 工程、真实认证、数据库、知识库、搜索或模型已经实现，也不代表项目可以发布或部署。
```

在“已完成”加入：

```markdown
- 正式工程边界已批准：管理员默认不能查看聊天正文；日志、删除、导出、地域、限额、成本、性能、可用性和 No-Go 门槛均有可观察契约。
```

在“已验证质量门槛”加入：

```text
node scripts/verify-project-contracts.mjs
```

从“仍需人工确认”删除产品负责人视觉最终确认，保留原生 200%、真实触屏和素材授权。在“下一批准门槛”改为：

```markdown
1. 精确 Node.js、Next.js、React、TypeScript 和包管理器版本；
2. API 运行方式、数据库、对象存储和中国大陆部署目标；
3. 中国大陆模型、短信、邮件和密码服务的已验证 API、价格、地域和故障边界；
4. 游客限额计数键、登录用户每日窗口、重复请求计数、费用熔断和导出产物期限；
5. 聊天、认证、知识库、检索、模型编排、引用追踪、删除和备份恢复的轻量架构。
```

- [x] **Step 5: 运行一致性门槛并修复所有失败**

Run: `node scripts/verify-project-contracts.mjs`

Expected: PASS，输出四条 `✓`，分别确认 PRD、DESIGN、PROJECT_STATUS 和关键边界契约。

### Task 3: 完成回归、独立核验和阶段交接

**Files:**
- Modify: `docs/superpowers/plans/2026-08-03-wild-force-engineering-boundaries-sync.md`
- Verify: `PRD.md`
- Verify: `DESIGN.md`
- Verify: `PROJECT_STATUS.md`
- Verify: `scripts/verify-project-contracts.mjs`

**Interfaces:**
- Consumes: Task 2 同步后的根文档和 Task 1 的一致性脚本。
- Produces: 第 4 步完成、第 5 步可开始的可观察证据；不产生技术栈选择或生产资源。

- [x] **Step 1: 运行文档与既有原型回归**

Run: `node --check scripts/verify-project-contracts.mjs`

Expected: PASS。

Run: `node scripts/verify-project-contracts.mjs`

Expected: PASS。

Run: `node scripts/verify-login-prototypes.mjs`

Expected: PASS。

Run: `node scripts/verify-chat-prototype.mjs`

Expected: PASS。

Run: `git diff --check`

Expected: PASS；行尾转换警告不等于失败。

- [x] **Step 2: 检查过时阶段文案和占位项**

Run: `$forbidden = @('等待产品视觉确认', ('T' + 'BD'), ('T' + 'ODO'), [char]0xfffd); Select-String -Path PRD.md,DESIGN.md,PROJECT_STATUS.md -Pattern $forbidden`

Expected: 无匹配。

- [x] **Step 3: 请求只读独立核验**

派发一个默认只读子代理，要求按以下范围返回 `file:line`：

```text
核对 PRD、DESIGN、PROJECT_STATUS 与正式工程边界设计是否一致；
检查管理员正文访问、日志期限、删除期限、导出格式、地域、限额、预算、性能、可用性和 No-Go；
检查项目状态是否诚实停在“锁定技术栈”，没有声称正式能力已经实现；
检查 verify-project-contracts.mjs 是否真实覆盖关键漂移，而不是仅检查文件存在。
```

主代理只沿返回的 `file:line` 抽查关键结论，并亲自重跑最终门槛。

- [x] **Step 4: 修复 Critical 和 Important 审查问题**

若审查发现 Critical 或 Important 问题，先为可机械验证的问题增加失败断言，再修改对应根文档或脚本并重跑 Task 3 Step 1。Minor 问题只在能直接提升本切片准确性且不扩张范围时修复。

- [x] **Step 5: 同步计划状态并报告交付级别**

将本计划所有已完成复选框改为 `[x]`，再运行：

Run: `git status --short`

Expected: 清楚列出本切片新增的计划、验证脚本和根文档修改，以及任务开始前已有的其他脏改动。未经用户另行授权不暂存或提交。

最终只能报告：正式工程边界已同步，第 4 步完成，项目可以开始第 5 步技术栈选择。不能称为正式工程已搭建、真实 Agent 已实现、发布就绪或已部署。
