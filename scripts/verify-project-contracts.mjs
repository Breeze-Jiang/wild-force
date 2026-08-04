import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const files = {
  prd: path.join(root, 'PRD.md'),
  design: path.join(root, 'DESIGN.md'),
  architecture: path.join(root, 'ARCHITECTURE.md'),
  status: path.join(root, 'PROJECT_STATUS.md'),
  boundaries: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-01-wild-force-engineering-boundaries-design.md',
  ),
  stack: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-04-wild-force-verified-tech-stack-design.md',
  ),
  formalShell: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-05-wild-force-formal-shell-migration-design.md',
  ),
};

for (const file of Object.values(files)) await access(file);

const [prd, design, architecture, status, boundaries, stack, formalShell] =
  await Promise.all([
    readFile(files.prd, 'utf8'),
    readFile(files.design, 'utf8'),
    readFile(files.architecture, 'utf8'),
    readFile(files.status, 'utf8'),
    readFile(files.boundaries, 'utf8'),
    readFile(files.stack, 'utf8'),
    readFile(files.formalShell, 'utf8'),
  ]);

function assertHasLines(documentName, contents, requiredLines) {
  const actualLines = new Set(
    contents
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean),
  );

  for (const requiredLine of requiredLines) {
    assert.ok(
      actualLines.has(requiredLine),
      `${documentName} 缺少或改写了批准契约：${requiredLine}`,
    );
  }
}

assertHasLines('正式工程边界', boundaries, [
  '- 管理员默认不能查看用户聊天正文；',
  '- 普通技术日志保留 30 天；',
  '- 账号安全和权限审计日志保留 180 天；',
  '- 对应数据必须在 7 天内从主数据库清除，在 30 天内从备份清除；',
  '- 导出产物为 ZIP，同时包含便于阅读的 Markdown 和便于迁移的 JSON；',
  '- 持久数据、技术日志和模型处理优先使用中国大陆服务；',
  '- 游客每小时最多 10 次问答；',
  '- 登录用户每天最多 50 次问答；',
  '- 服务器、数据库、对象存储、短信、邮件和模型调用的月度总成本控制在 500–1500 元；',
  '- 用户发送问题后 1 秒内显示“正在检索/核验”状态；',
  '- 正常网络条件下，目标在 5 秒内开始输出回答；',
  '- 普通问题目标在 30 秒内完成；',
  '- 内测月度可用性目标为 99.5%；',
  '- 严重故障目标在 4 小时内恢复；',
  '- 极端情况下，允许的数据恢复点目标为最近 24 小时，即最多损失最近 24 小时云端历史；',
  '出现以下任一情况时保持 **No-Go**：',
]);

assertHasLines('可验证技术栈', stack, [
  '| Node.js | `24.15.0` LTS Krypton | Node.js license | Web 与 Worker 运行时 |',
  '| pnpm | `11.20.0` | MIT | 包管理与工作区 |',
  '| Next.js | `16.2.12` | MIT | 页面、路由、Route Handler 与流式响应 |',
  '| React / React DOM | `19.2.8` | MIT | 用户界面 |',
  '| TypeScript | `6.0.3` | Apache-2.0 | 全项目静态类型 |',
  '| ESLint | `9.39.5` | MIT | 静态代码检查 |',
  '- `prototypes/` 不能被正式运行时代码导入。',
  '- 公开展示只能使用项目自有、明确授权或已替换的源码与素材；产品负责人已于 2026-08-05 确认当前参考源码和狼头图片可以用于正式产品；',
]);

assertHasLines('架构合同', architecture, [
  '`apps/web` may import `contracts` and `ui`. Neither package may import `apps/web`. Formal runtime code may not import `prototypes/`.',
  'The following interfaces are implemented and executable in the pinned workspace:',
  'Not applicable in this slice because no database, queue, account, user content, model or provider adapter is created. `db:check` mechanically verifies that this boundary remains true. Each later subsystem requires its own approved schema and failure contract before implementation.',
]);

assertHasLines('PRD', prd, [
  '- 正式工程的安全、隐私、性能、可用性、成本和失败处理硬边界以 `docs/superpowers/specs/2026-08-01-wild-force-engineering-boundaries-design.md` 为准；本文只保留影响产品行为的摘要。',
  '- 视觉基线：2026-08-01 已确认当前统一静态原型作为正式工程视觉基线，后续只做局部优化；',
  '- 数据地域：持久数据、技术日志和模型处理优先使用中国大陆服务，未经单独评估、批准和明确告知不把用户问答发送境外；',
  '- 内测预算：服务器、数据库、对象存储、短信、邮件和模型调用合计每月 500–1500 元；',
  '- 使用限额：游客每小时最多 10 次问答，登录用户每天最多 50 次，达到限额时必须显示恢复时间；',
  '- 性能目标：发送后 1 秒内显示检索状态，目标 5 秒内开始输出，普通问题目标 30 秒内完成；',
  '- 可用性目标：月度 99.5%，严重故障 4 小时内恢复，数据恢复点目标 24 小时。',
  '- 管理员默认不能查看用户聊天正文；只有用户主动提交反馈时，授权人员才能查看该反馈关联的问答、来源和版本信息，并留下审计记录。',
  '- 登录用户可以导出自己的云端历史；导出产物为 ZIP，同时包含 Markdown 和 JSON，跨账号或过期下载必须失败。',
  '- 普通技术日志保留 30 天，账号安全和权限审计日志保留 180 天；两者均不得记录聊天正文、密码、验证码或密钥；',
  '- 删除或注销确认后立即停止正常访问；物理清除失败时保持不可访问并自动重试、告警，仍须满足主数据库 7 天、备份 30 天的清除期限；',
  '- 游客限额标识必须短期、隐私保护且不能用于画像；具体技术方案必须在架构批准前完成隐私评估。',
  '- 正式工程已批准由 Better Auth 负责密码与数据库 Session，项目负责白名单、腾讯云短信/邮件适配和服务端权限；精确版本、地域和失败边界以已批准技术栈设计为准，当前本地模拟认证仍不得进入生产。',
]);
assert.match(
  prd,
  /Better Auth 负责密码与数据库 Session/,
  'PRD 必须同步已批准的认证责任边界',
);

assertHasLines('DESIGN', design, [
  '- 当前版本：A 版视觉方向、狼头连续镜头、统一入口和完整聊天原型已经批准，并于 2026-08-01 确认为正式工程视觉基线；2026-08-05 已批准按 `docs/superpowers/specs/2026-08-05-wild-force-formal-shell-migration-design.md` 迁移首个正式页面外壳。后续只做局部优化，不推翻整体风格和页面结构。静态原型已完成 1440×1000、1024×1000、720×500、390×844、跨页身份、键盘和低动效 Chromium 验收；原生 200% 浏览器缩放和真实触屏设备仍需人工验证。',
  '- 正式工程必须复用本文的 Design Token、页面层级和响应式规则；未经新的设计批准，不得以框架默认组件或通用 AI 模板替换当前视觉基线。',
]);
assert.doesNotMatch(design, /仍等待[^。\n]*产品负责人视觉确认/, 'DESIGN 仍声称等待视觉确认');
assert.doesNotMatch(
  design,
  /不启动正式 Next\.js\/TypeScript 工程/,
  'DESIGN 仍把已建立的正式工程列为非目标',
);

assertHasLines('PROJECT_STATUS', status, [
  '项目已完成第 6 步“建立轻量架构与可验证工程地基”。已批准的精确版本、单仓边界、北京正式环境、EdgeOne 模拟环境、PostgreSQL/pgvector、Better Auth、pg-boss、COS 和百炼模型选择已记录在 `docs/superpowers/specs/2026-08-04-wild-force-verified-tech-stack-design.md`；当前仓库已经用首个端到端切片证明正式工程可安装、可校验、可构建并可由真实浏览器观察。2026-08-05 已批准首个正式页面外壳迁移设计，下一步是在实施计划获批后迁移品牌入口、本地模拟登录和聊天欢迎页。',
  '这不代表完整产品页面、真实认证、数据库、知识库、搜索或模型已经实现，也不代表项目可以发布或部署。',
  '已建立 Node.js `24.15.0` / pnpm `11.20.0` 单仓、Next.js Web 外壳、Zod 健康合同、Design Token、Vitest/Playwright 和聚合质量门槛。此状态只表示工程地基已实现并通过本地回归，不表示真实认证、数据库、知识库、模型、发布或部署已完成。',
  '- 产品负责人已于 2026-08-05 确认参考源码与狼头图片可以用于正式产品。',
  '- 正式工程边界已批准：管理员默认不能查看聊天正文；日志、删除、导出、地域、限额、成本、性能、可用性和 No-Go 门槛均有可观察契约。',
  'node scripts/verify-project-contracts.mjs',
]);

assertHasLines('正式页面外壳迁移设计', formalShell, [
  '- `/` 品牌入口页；',
  '- `/login` 本地模拟登录页；',
  '- `/chat?identity=guest|account` 聊天欢迎页；',
  '- 普通问答页、固定示例答案或真实流式生成；',
  '- 真实密码、验证码发送、白名单查询或 Better Auth；',
  '- Cookie Session、浏览器持久化、数据库、云端历史或跨设备同步；',
  '- 知识库、实时检索、引用、反馈上传或模型调用；',
  '- EdgeOne、腾讯云、域名、ICP 备案或任何生产部署；',
  '- 演示验证码：`246810`；',
  '- 演示邮箱白名单：`demo@wildforce.local`；',
  '- 演示手机白名单：`13800138000`；',
  '- 非空输入提交不创建回答，显示“问答服务将在下一切片接入”；',
]);
assert.match(
  status,
  /已完成第 6 步“建立轻量架构与可验证工程地基”/,
  'PROJECT_STATUS 必须记录工程地基的已验证状态',
);
assert.doesNotMatch(status, /等待产品视觉确认/, 'PROJECT_STATUS 仍声称等待视觉确认');
assert.doesNotMatch(status, /真实 Agent 已(?:经)?实现/, 'PROJECT_STATUS 错误声称真实 Agent 已实现');
assert.doesNotMatch(status, /(?:发布就绪|已经部署|已部署)/, 'PROJECT_STATUS 错误声称项目已发布或部署');

console.log('✓ PRD 已链接并摘要正式工程边界');
console.log('✓ DESIGN 已记录正式工程视觉基线');
console.log('✓ ARCHITECTURE 已记录当前切片边界');
console.log('✓ 精确运行时与框架版本合同齐全');
console.log('✓ PROJECT_STATUS 已进入可验证工程地基阶段');
console.log('✓ 正式工程关键边界数值和 No-Go 契约齐全');
console.log('✓ 正式页面外壳迁移范围与非目标契约齐全');
