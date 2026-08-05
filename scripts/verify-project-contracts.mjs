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
  demoAnswer: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-05-wild-force-demo-answer-stream-design.md',
  ),
};

for (const file of Object.values(files)) await access(file);

const [
  prd,
  design,
  architecture,
  status,
  boundaries,
  stack,
  formalShell,
  demoAnswer,
] = await Promise.all([
  readFile(files.prd, 'utf8'),
  readFile(files.design, 'utf8'),
  readFile(files.architecture, 'utf8'),
  readFile(files.status, 'utf8'),
  readFile(files.boundaries, 'utf8'),
  readFile(files.stack, 'utf8'),
  readFile(files.formalShell, 'utf8'),
  readFile(files.demoAnswer, 'utf8'),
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

function assertNoFalseDemoDeliveryClaims(documentName, contents) {
  const positiveClaimLines = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter(
      (line) =>
        !/(?:不代表|不得|不能|不包含|不支持|不接入|未实现|尚未|仍未|不存在|非目标|No-Go|remain absent|does not|no real)/i.test(
          line,
        ),
    )
    .join('\n');

  for (const forbiddenPositiveClaim of [
    /(?:真实)?知识库.{0,16}(?:已接入|已经接入|已实现|已经实现|可用)/,
    /(?:任意问题|任意问答|任意问题回答).{0,16}(?:支持|已实现|已经实现|可用)/,
    /(?:真实)?模型(?:调用|编排|服务)?.{0,16}(?:已接入|已经接入|已实现|已经实现|调用成功)/,
    /反馈.{0,16}(?:已持久化|已经持久化|已上传|已经上传|持久化完成)/,
    /发布.{0,12}(?:就绪|已完成|已经完成|已上线)/,
    /(?:已部署|已经部署|部署完成|已上线)/,
    /real (?:knowledge|model).{0,24}(?:implemented|connected|available)/i,
    /arbitrary question.{0,24}(?:supported|implemented|available)/i,
    /feedback.{0,24}(?:persisted|uploaded)/i,
    /(?:release-ready|deployed)/i,
  ]) {
    assert.doesNotMatch(
      positiveClaimLines,
      forbiddenPositiveClaim,
      `${documentName} 错误地把本地演示描述为真实服务能力`,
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
  '- `apps/web/src/app/(portal)`: server route group for `/` and `/login`; its layout owns one persistent `PortalShell`.',
  '- `apps/web/src/app/chat/page.tsx`: server normalization of the untrusted identity query.',
  '- `apps/web/src/app/api/chat/demo/route.ts`: same-origin Node.js deterministic NDJSON demonstration; it never calls a model, knowledge store, database, source site or external provider.',
  'The `identity` query is demonstration presentation state, not authentication or authorization. Missing, array or invalid values normalize to `guest` on the server boundary.',
  '`@wild-force/contracts/demo-chat` is the only on-wire source for the strict request, error, answer-block, source and event contracts. `POST /api/chat/demo` accepts JSON only, returns `400` for malformed requests, `422` for well-formed unsupported questions and otherwise streams non-cacheable `application/x-ndjson; charset=utf-8`. The five event variants are `answer-start`, `answer-block`, `answer-sources`, `answer-complete` and `answer-error`; success contains block indexes `0 / 1 / 2`, then exactly two sources, then completion. The controlled failure contains start, block `0` and error only.',
  '`LoginExperience` keeps identifiers and secrets in React memory only; the formal shell, answer demonstration and knowledge page do not write Cookie, Local Storage, Session Storage, IndexedDB or Cache Storage. The only automatic answer request is same-origin `/api/chat/demo`; the knowledge page calls same-origin `/api/knowledge/search` only after explicit submission. Source and creator sites open only after an explicit user click with safe new-tab attributes.',
  '- `packages/knowledge`: framework-neutral candidate loading, graph/publication validation, immutable snapshot publication, fingerprint verification and deterministic search. It imports only the contracts package and Node.js standard library.',
  '- `scripts/knowledge-*.mjs`: local development-only import, validation, review-report, publication, availability and creator-deficit commands. They enforce fixed arguments and repository-contained real paths; they are not public Route Handlers.',
  '- `KnowledgeSearch`: React-memory-only query, filters, cancellation generation and strict same-origin response parsing; it never searches automatically or writes browser persistence.',
  '- `KnowledgeResult`: text-only rendering of the three search outcomes, localized contract labels, auditable source disclosure and user-triggered safe external links.',
  'The route resolves the monorepo root by walking upward to `pnpm-workspace.yaml`, so filtered `pnpm` starts from `apps/web` and repository-root integration tests select the same content roots. Next.js output tracing is rooted at the monorepo and narrowly includes that marker plus the production snapshot directory, or the synthetic fixture only when `APP_ENV=test`.',
]);
assert.match(
  architecture,
  /Formal runtime code may not import `prototypes\/`\./,
  'ARCHITECTURE 必须禁止正式运行时导入 prototypes/',
);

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
  '- 当前版本：A 版视觉方向、狼头连续镜头、统一入口和完整聊天原型已经批准，并于 2026-08-01 确认为正式工程视觉基线；2026-08-05 批准的正式页面外壳和唯一批准问题的本地普通回答演示现已实现；2026-08-06 独立低噪音知识检索页已实现。以上页面均通过 1440×1000、1024×1000、720×500、390×844 Chromium 验收。知识页当前只使用明确标注的合成测试快照完成工程验收，真实权威语料、正式活动快照、聊天知识接入和模型服务仍未实现。后续只做局部优化，不推翻整体风格和页面结构。静态原型历史证据继续保留；原生 200% 浏览器缩放和真实触屏设备仍需人工验证。',
  '- 正式工程必须复用本文的 Design Token、页面层级和响应式规则；未经新的设计批准，不得以框架默认组件或通用 AI 模板替换当前视觉基线。',
  '- `静态演示依据 · 尚未接入知识库`：当前唯一普通回答演示的强制标签，明确其内容和来源记录是本地固定演示数据；',
  '- 阿野回答使用 `AYE / DEMO RESPONSE` 标题和 `静态演示依据 · 尚未接入知识库` 标签；',
  '- 当前页面的自动化结果来自 `APP_ENV=test` 下的合成快照，仅证明界面、合同和读取路径可用，不构成真实健身证据或正式发布内容。',
]);
assert.doesNotMatch(design, /仍等待[^。\n]*产品负责人视觉确认/, 'DESIGN 仍声称等待视觉确认');
assert.doesNotMatch(
  design,
  /不启动正式 Next\.js\/TypeScript 工程/,
  'DESIGN 仍把已建立的正式工程列为非目标',
);
assert.doesNotMatch(
  design,
  /普通问答仍是下一独立切片/,
  'DESIGN 仍把已实现的本地普通回答演示列为下一切片',
);

assertHasLines('PROJECT_STATUS', status, [
  '正式工程已实现：`/` 品牌入口、`/login` 本地模拟登录、`/chat?identity=guest|account` 聊天外壳、`/knowledge` 低噪音知识检索页、`POST /api/chat/demo` 本地确定性 NDJSON 演示流和保留的 `/api/health` 健康接口。',
  '一个普通回答演示流已实现并通过回归验证。',
  '本地知识合同、发布门槛、不可变快照、确定性检索库、受控命令、只读知识搜索 API 和独立知识检索页已经实现；真实权威资料与两名博主作品尚未达到门槛，也没有正式活动快照。API 与页面当前只通过明确标注的合成测试快照验收。这不代表真实知识语料已经填充，也不代表真实认证、数据库持久化、聊天知识接入、模型编排、任意问题回答、持久反馈、发布就绪或部署已经实现。',
  '- 产品负责人已于 2026-08-05 确认参考源码与狼头图片可以用于正式产品。',
  '- 正式工程边界已批准：管理员默认不能查看聊天正文；日志、删除、导出、地域、限额、成本、性能、可用性和 No-Go 门槛均有可观察契约。',
  '- `/chat` 在服务端把缺失、数组或非法身份降级为游客；账户历史明确标注为演示。唯一支持问题 `新手一周练几次力量训练合适？` 会生成 3 个渐进回答块、2 条静态来源和完成事件，其他问题只显示精确范围提示且不创建回答。',
  '- `knowledge:import / validate / review / publish / availability / deficit` 六个受控命令已实现：固定参数、真实路径限制、候选包跨文件合并、审核 JSONL 追加、原子候选写入、失败发布保留活动指针，以及 30 秒单次 URL 检查并在登录、验证码、401/403/429 时停止。',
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
assertHasLines('本地普通回答演示设计', demoAnswer, [
  '> 新手一周练几次力量训练合适？',
  '> 静态演示依据 · 尚未接入知识库',
  '- The aggregate gate is `corepack pnpm verify`; it includes formatting, lint, type checks, unit and integration tests, the no-database boundary, build, Playwright, structure and retained prototype checks.',
  'The allowed delivery claim is: one ordinary-answer demonstration stream is implemented and regression-verified. Real authentication, persistent history, knowledge retrieval, model orchestration, arbitrary question answering, release readiness and deployment remain absent.',
]);
for (const [documentName, contents] of [
  ['ARCHITECTURE', architecture],
  ['DESIGN', design],
  ['PROJECT_STATUS', status],
]) {
  assertNoFalseDemoDeliveryClaims(documentName, contents);
}
assert.match(
  status,
  /已完成第 6 步“建立轻量架构与可验证工程地基”/,
  'PROJECT_STATUS 必须记录工程地基的已验证状态',
);
const requiredStatusDisclaimer =
  '本地知识合同、发布门槛、不可变快照、确定性检索库、受控命令、只读知识搜索 API 和独立知识检索页已经实现；真实权威资料与两名博主作品尚未达到门槛，也没有正式活动快照。API 与页面当前只通过明确标注的合成测试快照验收。这不代表真实知识语料已经填充，也不代表真实认证、数据库持久化、聊天知识接入、模型编排、任意问题回答、持久反馈、发布就绪或部署已经实现。';
const statusClaims = status
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter((line) => line !== requiredStatusDisclaimer)
  .join('\n');
for (const forbiddenPositiveClaim of [
  /(?:真实认证|数据库(?:持久化)?|(?:真实|聊天|Web)知识(?:库|检索|接入)|任意问题回答|问答服务|模型(?:编排)?).{0,12}(?:已实现|已经实现|已接入|已经接入|接入完成|已上线|已经上线)/,
  /(?:发布|部署).{0,12}(?:就绪|已完成|已经完成|完成|已部署|已经部署|已上线|已经上线)/,
]) {
  assert.doesNotMatch(
    statusClaims,
    forbiddenPositiveClaim,
    'PROJECT_STATUS 错误声称未实现服务、发布就绪或部署已完成',
  );
}
assert.doesNotMatch(status, /等待产品视觉确认/, 'PROJECT_STATUS 仍声称等待视觉确认');
assert.doesNotMatch(status, /真实 Agent 已(?:经)?实现/, 'PROJECT_STATUS 错误声称真实 Agent 已实现');
assert.doesNotMatch(
  status,
  /问答服务将在下一切片接入/,
  'PROJECT_STATUS 仍把已实现的本地演示流列为下一切片',
);
assert.doesNotMatch(
  status,
  /回答、反馈与来源服务尚不存在/,
  'PROJECT_STATUS 仍声称本地回答、来源和反馈演示不存在',
);

console.log('✓ PRD 已链接并摘要正式工程边界');
console.log('✓ DESIGN 已记录正式工程视觉基线');
console.log('✓ ARCHITECTURE 已记录当前切片边界');
console.log('✓ 精确运行时与框架版本合同齐全');
console.log('✓ PROJECT_STATUS 已进入可验证工程地基阶段');
console.log('✓ 正式工程关键边界数值和 No-Go 契约齐全');
console.log('✓ 正式页面外壳迁移范围与非目标契约齐全');
console.log('✓ 正式页面外壳实现状态与非目标契约齐全');
console.log('✓ 本地普通回答演示与真实服务能力边界齐全');
console.log('✓ 本地普通回答演示的架构、设计与项目状态已同步');
console.log('✓ 本地知识工程能力与真实语料发布边界齐全');
console.log('✓ 独立知识检索页与合成测试快照边界齐全');
