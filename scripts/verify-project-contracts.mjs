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
  demoQuotaPlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-demo-quota.md',
  ),
  serverQuotaPlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-server-quota-contract.md',
  ),
  trustedContextPlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-trusted-auth-context.md',
  ),
  chatQuotaBoundaryPlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-chat-quota-boundary.md',
  ),
  betterAuthPlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-better-auth-adapter.md',
  ),
  authDatabaseDesign: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-11-wild-force-auth-database-design.md',
  ),
  quotaDatabaseDesign: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-11-wild-force-quota-database-design.md',
  ),
  quotaDatabasePlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-quota-database-adapter.md',
  ),
  historyDatabaseDesign: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-12-wild-force-history-database-design.md',
  ),
  historyDatabasePlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-12-wild-force-history-database-adapter.md',
  ),
  feedbackDatabaseDesign: path.join(
    root,
    'docs',
    'superpowers',
    'specs',
    '2026-08-12-wild-force-feedback-database-design.md',
  ),
  feedbackDatabasePlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-12-wild-force-feedback-database-adapter.md',
  ),
  authPackage: path.join(root, 'packages', 'auth', 'package.json'),
  historyPackage: path.join(root, 'packages', 'history', 'package.json'),
  historyContract: path.join(root, 'packages', 'contracts', 'src', 'history.ts'),
  feedbackPackage: path.join(root, 'packages', 'feedback', 'package.json'),
  chatRoute: path.join(
    root,
    'apps',
    'web',
    'src',
    'app',
    'api',
    'chat',
    'route.ts',
  ),
  loginExperience: path.join(
    root,
    'apps',
    'web',
    'src',
    'features',
    'formal-shell',
    'login-experience.tsx',
  ),
  authClient: path.join(
    root,
    'apps',
    'web',
    'src',
    'features',
    'formal-shell',
    'auth-client.ts',
  ),
  historyUiPlan: path.join(
    root,
    'docs',
    'superpowers',
    'plans',
    '2026-08-11-wild-force-history-ui-read-decision.md',
  ),
  accountHistoryClient: path.join(
    root,
    'apps',
    'web',
    'src',
    'features',
    'formal-shell',
    'account-history-client.ts',
  ),
  historyViewPolicy: path.join(
    root,
    'apps',
    'web',
    'src',
    'features',
    'formal-shell',
    'history-view-policy.ts',
  ),
  chatWelcome: path.join(
    root,
    'apps',
    'web',
    'src',
    'features',
    'formal-shell',
    'chat-welcome.tsx',
  ),
  chatSidebar: path.join(
    root,
    'apps',
    'web',
    'src',
    'features',
    'formal-shell',
    'chat-sidebar.tsx',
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
  demoQuotaPlan,
  serverQuotaPlan,
  trustedContextPlan,
  chatQuotaBoundaryPlan,
  betterAuthPlan,
  authDatabaseDesign,
  quotaDatabaseDesign,
  quotaDatabasePlan,
  historyDatabaseDesign,
  historyDatabasePlan,
  feedbackDatabaseDesign,
  feedbackDatabasePlan,
  authPackage,
  historyPackage,
  feedbackPackage,
  chatRoute,
  loginExperience,
  authClient,
] = await Promise.all([
  readFile(files.prd, 'utf8'),
  readFile(files.design, 'utf8'),
  readFile(files.architecture, 'utf8'),
  readFile(files.status, 'utf8'),
  readFile(files.boundaries, 'utf8'),
  readFile(files.stack, 'utf8'),
  readFile(files.formalShell, 'utf8'),
  readFile(files.demoAnswer, 'utf8'),
  readFile(files.demoQuotaPlan, 'utf8'),
  readFile(files.serverQuotaPlan, 'utf8'),
  readFile(files.trustedContextPlan, 'utf8'),
  readFile(files.chatQuotaBoundaryPlan, 'utf8'),
  readFile(files.betterAuthPlan, 'utf8'),
  readFile(files.authDatabaseDesign, 'utf8'),
  readFile(files.quotaDatabaseDesign, 'utf8'),
  readFile(files.quotaDatabasePlan, 'utf8'),
  readFile(files.historyDatabaseDesign, 'utf8'),
  readFile(files.historyDatabasePlan, 'utf8'),
  readFile(files.feedbackDatabaseDesign, 'utf8'),
  readFile(files.feedbackDatabasePlan, 'utf8'),
  readFile(files.authPackage, 'utf8'),
  readFile(files.historyPackage, 'utf8'),
  readFile(files.feedbackPackage, 'utf8'),
  readFile(files.chatRoute, 'utf8'),
  readFile(files.loginExperience, 'utf8'),
  readFile(files.authClient, 'utf8'),
]);

const authRuntimeSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'lib', 'auth-runtime.ts'),
  'utf8',
);
const authRouteSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'app', 'api', 'auth', '[...all]', 'route.ts'),
  'utf8',
);
const guestQuotaCookieSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'lib', 'guest-quota-cookie.ts'),
  'utf8',
);
const historyRouteSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'app', 'api', 'history', 'route.ts'),
  'utf8',
);
const historyResourceRouteSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'app', 'api', 'history', '[conversationId]', 'route.ts'),
  'utf8',
);
const historyTurnsRouteSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'app', 'api', 'history', '[conversationId]', 'turns', 'route.ts'),
  'utf8',
);
const historyContractSource = await readFile(files.historyContract, 'utf8');
const accountHistoryRuntimeSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'lib', 'account-history-runtime.ts'),
  'utf8',
);
const historyUiPlan = await readFile(files.historyUiPlan, 'utf8');
const accountHistoryClientSource = await readFile(files.accountHistoryClient, 'utf8');
const historyViewPolicySource = await readFile(files.historyViewPolicy, 'utf8');
const chatWelcomeSource = await readFile(files.chatWelcome, 'utf8');
const chatSidebarSource = await readFile(files.chatSidebar, 'utf8');
const feedbackRouteSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'app', 'api', 'feedback', 'route.ts'),
  'utf8',
);
const accountFeedbackRuntimeSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'lib', 'account-feedback-runtime.ts'),
  'utf8',
);
const accountFeedbackClientSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'features', 'formal-shell', 'account-feedback-client.ts'),
  'utf8',
);
const liveAnswerActionsSource = await readFile(
  path.join(root, 'apps', 'web', 'src', 'features', 'formal-shell', 'live-answer-actions.tsx'),
  'utf8',
);
const webPackageManifest = JSON.parse(
  await readFile(path.join(root, 'apps', 'web', 'package.json'), 'utf8'),
);
const webEnvExample = await readFile(
  path.join(root, 'apps', 'web', '.env.example'),
  'utf8',
);
const rootPackageManifest = JSON.parse(
  await readFile(path.join(root, 'package.json'), 'utf8'),
);
const localChatPreflightSource = await readFile(
  path.join(root, 'scripts', 'chat-preflight-local.mjs'),
  'utf8',
);
const localChatPreflightLibrarySource = await readFile(
  path.join(root, 'scripts', 'chat-preflight-local-lib.mjs'),
  'utf8',
);
const cloudMigrationLibrarySource = await readFile(
  path.join(root, 'scripts', 'cloud-migration-lib.mjs'),
  'utf8',
);
const cloudMigrationCliSource = await readFile(
  path.join(root, 'scripts', 'cloud-migrate.mjs'),
  'utf8',
);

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

const NEGATION_MARKERS =
  /(?:不代表|不得|不能|不包含|不支持|不接入|未实现|尚未|仍未|不存在|非目标|不等同于|当前仅完成|只作为|仅完成|仍停留在页面内存|No-Go|remain absent|does not|no real)/i;

function assertNoFalseDemoDeliveryClaims(documentName, contents) {
  const lines = contents
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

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
    for (const line of lines) {
      const match = line.match(forbiddenPositiveClaim);
      if (match && !NEGATION_MARKERS.test(match[0])) {
        assert.fail(`${documentName} 错误地把本地演示描述为真实服务能力`);
      }
    }
  }
}

assert.doesNotThrow(() =>
  assertNoFalseDemoDeliveryClaims(
    '否定语义回归夹具',
    '反馈提交合同当前仅完成校验，不等同于已上传或持久化。',
  ),
);
assert.throws(() =>
  assertNoFalseDemoDeliveryClaims('混合声明回归夹具', '反馈已上传，但持久反馈仍未完成。'),
);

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
  '`apps/web` may import `contracts`, `auth`, `db`, `history` and `ui`. No package may import `apps/web`. The browser shell imports provider-neutral auth/history services only through `formal-session-runtime.ts` and the explicitly local `demo-account-runtime.ts`; `account-history-client.ts` is the separate same-origin HTTP boundary for strict history reads and mutations. The server-only authentication and account-history Routes import the database runtime through `apps/web/src/lib/auth-runtime.ts`. Formal runtime code may not import `prototypes/`.',
  'The in-memory history creation, append, rename, delete, export and feedback operations named above apply only to the explicitly labeled `demo` mode entered after exact `503 HISTORY_UNAVAILABLE`. A strict `200` account-history response is `remote-writable`: cloud create/append/rename/delete and `POST /api/feedback` use same-origin Cookie clients and never call demo adapters. Guest feedback stays in page memory. Persistent feedback requires explicit purpose acknowledgement, uploads only the associated question, answer, sources and version metadata, and atomically writes the feedback plus `submitted` audit. A failed mutation preserves the visible answer and offers retry; `401 AUTH_REQUIRED` returns to login.',
  'The following interfaces are implemented and executable in the pinned workspace:',
  '- `apps/web/src/app/(portal)`: server route group for `/` and `/login`; its layout owns one persistent `PortalShell`.',
  '- `apps/web/src/app/chat/page.tsx`: server normalization of the untrusted identity query.',
  '- `apps/web/src/app/api/chat/demo/route.ts`: same-origin Node.js deterministic NDJSON demonstration; it never calls a model, knowledge store, database, source site or external provider.',
  '- `apps/web/src/features/formal-shell/demo-quota-runtime.ts`: client-only demonstration quota adapter. It keeps guest/account windows in module memory, delegates counting and idempotency to `evaluateQuota`, exposes reset timestamps, and clears on a hard refresh; it is not a server authorization or production rate-limit boundary.',
  '- `packages/auth/src/quota-repository.ts` / `quota-service.ts`: provider-neutral server quota contract. The repository provides defensive records and serialized optimistic transactions; the service creates 10/hour guest or 50/24-hour account windows, delegates idempotency to `evaluateQuota`, and refuses bucket identity mismatches. The configuration-gated formal chat route now consumes this service through the shared auth runtime.',
  '- `packages/auth/src/trusted-context.ts`: provider-neutral trusted authentication-context resolver. A server adapter supplies only a token digest, an opaque guest bucket key and time; active sessions become account contexts with an injected stable account bucket key, while missing/invalid/inactive sessions fail closed to guest. It never reads URL identity, request-body account fields, raw cookies or external providers.',
  '- `packages/auth/src/better-auth-context.ts`: server-only Better Auth Cookie Session adapter. It forwards only the `cookie` header to an injected `auth.api.getSession` reader, maps a consistent active session to `TrustedAuthContext`, maps a missing/forged Cookie to a guest bucket, and fails closed on provider errors or malformed session objects. It never reads URL identity, request-body account fields or raw Cookie values outside the adapter boundary.',
  '- `packages/auth/src/chat-auth-quota.ts`: provider-neutral composition of Better Auth context resolution and `consumeChatQuota`. It validates the injected Session Reader and QuotaService at construction, injects a server-owned guest-bucket resolver and clock, preserves the client request id only for idempotency, and returns `{ context, quota }` before model/knowledge loading. The default `/api/chat` uses this gate outside tests only when complete auth/database configuration and `CHAT_AUTH_QUOTA_ENABLED=true` are present; all other development/production configurations fail closed.',
  '- `apps/web/src/features/local-inference/`: default-disabled, browser-only capability and Worker lifecycle adapter. It owns strict local-inference events, generation fencing, progress, stop, protocol-error, disposal and immutable model-manifest compatibility semantics; it does not load models, read knowledge data or alter `/api/chat`.',
  'The `identity` query is demonstration presentation state, not authentication or authorization. Missing, array or invalid values normalize to `guest` on the server boundary.',
  '`@wild-force/contracts/demo-chat` is the only on-wire source for the strict request, error, answer-block, source and event contracts. `POST /api/chat/demo` accepts JSON only, returns `400` for malformed requests, `422` for well-formed unsupported questions and otherwise streams non-cacheable `application/x-ndjson; charset=utf-8`. The five event variants are `answer-start`, `answer-block`, `answer-sources`, `answer-complete` and `answer-error`; success contains block indexes `0 / 1 / 2`, then exactly two sources, then completion. The controlled failure contains start, block `0` and error only.',
  '`apps/web/src/features/formal-shell/demo-quota-runtime.ts` exports `consumeDemoQuota`, `getDemoQuotaStatus` and `resetDemoQuotaForTest`. The adapter applies the approved guest 10/hour and account 50/24-hour windows in client module memory, counts each trimmed idempotency key once, returns the reset timestamp, and labels every UI status as `本地演示限额`. Refreshing or opening a new page clears the adapter; real server-side authorization, cross-device sharing, abuse controls and audit persistence remain No-Go.',
  '`LoginExperience` keeps identifiers and secrets in React memory only. Email/password submits through `auth-client.ts` with same-origin credentials when the local Route is configured; only an explicit `503 AUTH_UNAVAILABLE` enters the in-memory fake account/session fallback. Credential/allowlist/server errors stay on `/login`, and phone/code methods never claim success when the runtime is available. Account logout calls the same-origin sign-out endpoint before clearing the local account view; a real failure stays on chat. The formal shell, answer demonstration and knowledge page do not write Local Storage, Session Storage, IndexedDB or Cache Storage; any real auth Cookie is owned by the same-origin Route response. The `identity=account` query remains untrusted presentation state and never grants production authorization. The only automatic answer request is same-origin `/api/chat`; the retained `/api/chat/demo` route remains a deterministic prototype contract. The knowledge page calls same-origin `/api/knowledge/search` only after explicit submission. Source and creator sites open only after an explicit user click with safe new-tab attributes.',
  '- `packages/knowledge`: framework-neutral candidate loading, graph/publication validation, immutable snapshot publication, fingerprint verification and deterministic search. It imports only the contracts package and Node.js standard library.',
  '- `packages/contracts`: Zod on-wire schemas and inferred TypeScript types. It includes the strict `feedbackSubmissionSchema` for explicit user-submitted feedback context, reasons, source links, model/knowledge versions and purpose acknowledgement; it does not import Next.js or application modules.',
  '`@wild-force/auth/repository` exports `AccountRepository`, `SessionRepository`, `AllowlistRepository`, `AuthRepositoryError` and `createInMemoryAuthRepositories`. Missing records return `null` for reads; malformed, duplicate, unknown-mutation and non-monotonic records fail with stable typed errors. The in-memory adapter also exposes `withTransaction`, which commits the account/session view atomically, rolls back the complete transaction on callback failure, serializes transaction callbacks and rejects a commit if an outside write changed the base revision. `@wild-force/auth/service` exports `createAuthService` and `AuthServiceError`; it only composes the provider-neutral allowlist, account and session contracts and never handles passwords, cookies, codes or external calls. It is test-only and does not make the formal `/login` real.',
  '`@wild-force/auth/quota-repository` exports `QuotaIdentity`, `QuotaBucketRecord`, `QuotaRepository`, `AuthQuotaRepositoryError` and `createInMemoryQuotaRepository`. Records retain only the current window and its idempotency keys; reads return defensive copies, and transaction callback failure or outside-write revision changes cannot commit partial state. `@wild-force/auth/quota-service` exports `QuotaService`, `QuotaStatus`, `QuotaResult`, `QuotaServiceError` and `createQuotaService`; it accepts only a trusted server-derived bucket key plus an already-resolved identity, applies guest 10/hour or account 50/24-hour policy and returns reset time. It does not read URL identity, create cookies, connect to PostgreSQL or provide production distributed rate limiting.',
  '`@wild-force/auth/trusted-context` exports `TrustedAuthContext`, `TrustedAuthContextInput`, `TrustedAuthContextResolver`, `TrustedAuthContextError` and `createTrustedAuthContextResolver`; it maps an active provider-neutral session to `{ kind: \'account\', accountId, sessionId, bucketId }` and all missing/invalid/inactive sessions to `{ kind: \'guest\', bucketId }`. The resolver validates adapter-owned bucket keys and timestamps, and remains a pre-runtime seam until Better Auth, Cookie Session and persistence are separately approved.',
  '`@wild-force/auth/better-auth-context` exports `BetterAuthSessionReader`, `BetterAuthContextInput`, `BetterAuthContextError` and `resolveBetterAuthContext`; it forwards only a sanitized Cookie header to Better Auth, maps a consistent active session to an account context with an injected bucket key, maps absent/forged Cookie to guest, and fails closed on provider errors or inconsistent responses.',
  '`@wild-force/auth/chat-auth-quota` exports `ChatAuthQuotaGateOptions`, `ChatAuthQuotaGate`, `ChatAuthQuotaGateError` and `createChatAuthQuotaGate`; the factory rejects malformed Session Reader or QuotaService dependencies before serving requests, then the gate resolves the Better Auth context, calls `consumeChatQuota` exactly once with the original `clientRequestId`, and returns the trusted context plus quota result before model/knowledge dependencies are loaded.',
  '- `scripts/knowledge-*.mjs`: local development-only import, validation, review-report, publication, availability, creator-deficit and localhost projection commands. Creator-supplement commands now separate latest human decisions, read-only publication checks and explicit `ActionDemo` candidate intake: an action-demo draft must match an available ordinary-risk non-commercial creator work, its latest approve/restrict decision, reviewed movement mapping, original URL and strict stored contract; intake is idempotent, cannot accept published state and never changes the active snapshot. The review report emits separate creator-identity and creator-work queues with per-record warnings and manual decision checklists. All commands enforce fixed arguments and repository-contained real paths; `knowledge:project-local` additionally allows only the dedicated localhost test database and never exposes credentials; these scripts are not public Route Handlers.',
  '- `KnowledgeSearch`: React-memory-only query, filters, cancellation generation and strict same-origin response parsing; it never searches automatically or writes browser persistence.',
  '- `KnowledgeResult`: text-only rendering of the three search outcomes, localized contract labels, auditable source disclosure and user-triggered safe external links.',
  'The route resolves the monorepo root by walking upward to `pnpm-workspace.yaml`, so filtered `pnpm` starts from `apps/web` and repository-root integration tests select the same content roots. Next.js output tracing is rooted at the monorepo and narrowly includes that marker plus the production snapshot directory, or the synthetic fixture only when `APP_ENV=test`; `APP_ENV=demo` remains on the real published snapshot.',
]);
assert.match(
  architecture,
  /Formal runtime code may not import `prototypes\/`\./,
  'ARCHITECTURE 必须禁止正式运行时导入 prototypes/',
);
assert.match(
  architecture,
  /The relational knowledge and Better Auth schemas plus eight Drizzle migrations now exist as reviewed implementation artifacts:/,
  'ARCHITECTURE 必须记录 schema/migration 与运行时连接的边界',
);
assert.match(
  architecture,
  /The formal application still does not import the migration driver, but the configuration-gated authentication Route can now read Better Auth and allowlist state through the Drizzle runtime/,
  'ARCHITECTURE 必须记录迁移执行器的幂等与失败边界',
);
assert.match(
  architecture,
  /eight migrations \(`0000_last_sumo\.sql` through `0007_feedback\.sql`\)/,
  'ARCHITECTURE 必须记录历史迁移与本地验证边界',
);
assert.match(
  architecture,
  /packages\/auth\/src\/postgres-quota-repository\.ts/,
  'ARCHITECTURE 必须记录 PostgreSQL quota adapter 边界',
);
assert.match(
  architecture,
  /packages\/history\/src\/postgres-repository\.ts/,
  'ARCHITECTURE 必须记录 PostgreSQL history adapter 边界',
);
assert.match(
  architecture,
  /packages\/feedback\/src\/postgres-repository\.ts/,
  'ARCHITECTURE 必须记录 PostgreSQL feedback adapter 边界',
);
assert.match(
  architecture,
  /reference-media[^\n]*external-original/,
  'ARCHITECTURE 必须记录安全媒体事件和外链边界',
);
assert.match(chatRoute, /export function createLiveChatPostHandler\(/, '聊天路由必须提供可注入的 Route Handler 工厂');
assert.match(chatRoute, /authQuotaGate\?: ChatAuthQuotaGate/, '聊天路由必须允许注入服务端认证/配额 gate');
assert.match(chatRoute, /AUTH_UNAVAILABLE/, '聊天路由必须定义认证服务不可用错误');
assert.match(chatRoute, /QUOTA_EXCEEDED/, '聊天路由必须定义配额耗尽错误');
assert.match(chatRoute, /export function createConfiguredLiveChatPostHandler\(/, '聊天路由必须提供配置门控工厂');
assert.match(chatRoute, /export const POST = createConfiguredLiveChatPostHandler\(\);/, '默认 POST 必须接入配置门控工厂');
assert.match(chatRoute, /CHAT_AUTH_QUOTA_ENABLED !== 'true'/, '默认聊天 gate 必须要求显式开关');
assert.match(chatRoute, /env\.APP_ENV === 'test'/, '测试环境必须保留显式无 gate seam');
assert.match(chatRoute, /resolveGuestQuotaCookie/, '配置门控聊天必须解析服务端游客 Cookie');
assert.match(chatRoute, /createChatAuthQuotaGate/, '配置门控聊天必须创建可信认证配额 gate');
assert.match(chatRoute, /quotaService: runtime\.quotaService/, '配置门控聊天必须使用共享持久配额服务');
assert.match(chatRoute, /async resolveAuthQuotaGate\(request\)/, '配置门控聊天必须延迟解析 gate');
assert.match(guestQuotaCookieSource, /createHmac\('sha256'/, '游客配额 Cookie 必须使用 HMAC-SHA-256');
assert.match(guestQuotaCookieSource, /timingSafeEqual/, '游客配额 Cookie 签名比较必须防时序泄露');
for (const attribute of ['HttpOnly', 'SameSite=Lax', 'Path=/api/chat', 'Max-Age=${MAX_AGE_SECONDS}']) {
  assert.ok(guestQuotaCookieSource.includes(attribute), `游客配额 Cookie 缺少 ${attribute}`);
}
assert.doesNotMatch(guestQuotaCookieSource, /user-agent|x-forwarded-for/i, '游客配额 Cookie 不得使用网络或设备指纹');
assert.match(authRuntimeSource, /createPostgresQuotaRepository/, '共享认证 runtime 必须创建 PostgreSQL 配额仓储');
assert.match(authRuntimeSource, /createQuotaService/, '共享认证 runtime 必须创建配额服务');
assert.match(authRuntimeSource, /quotaService: QuotaService/, '共享认证 runtime 必须暴露配额服务');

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
  '- 当前版本：A 版视觉方向、狼头连续镜头、统一入口和完整聊天原型已经批准，并于 2026-08-01 确认为正式工程视觉基线；2026-08-05 批准的正式页面外壳已经实现；2026-08-06 独立低噪音知识检索页已实现；2026-08-09 正式聊天已实现自由问答和页面内多轮追问。以上页面已在批准视口完成 Chromium 验收。知识页已接入 `authority-core / 2026-08-07.1` 正式活动快照，合成快照仅继续用于工程测试；账号聊天页已接入配置门控的云端历史可写状态与明确的本地演示回退，首个回答成功后创建会话，后续回答追加，保存失败保留回答并允许重试。真实百炼凭证、正式云数据库和跨设备同步仍未接入。后续只做局部优化，不推翻整体风格和页面结构。静态原型历史证据继续保留；原生 200% 浏览器缩放和真实触屏设备仍需人工验证。',
  '- 正式工程必须复用本文的 Design Token、页面层级和响应式规则；未经新的设计批准，不得以框架默认组件或通用 AI 模板替换当前视觉基线。',
  '- `已审核资料依据`：回答引用已发布 authority-core 快照中的来源，并在回答来源区域提供安全原链接；',
  '- `证据不足 · 阿野补充`：当前活动快照没有足够证据时允许的低风险一般信息，必须明确标注，不得伪装成已审核结论；',
  '- `阿野知识补充`：未命中明确证据标签时的低风险通用补充，仍必须说明它不是知识库结论；',
  '- `医疗安全边界`：涉及疼痛、伤病、疾病、用药或危险信号时的安全提示，不提供诊断或个体化处方；',
  '- 推荐问题只是快捷填充；正式页面接受任意非空健身问题（最多 2000 个字符），由 `/api/chat` 返回流式状态、回答、来源和完成结果。证据不足和医疗安全边界必须显示对应标签，不得用固定正文伪装成其他问题的答案。新建对话会中止活动请求、清空页面内存状态并回到此页面。',
  '- 阿野回答使用 `AYE / LIVE ANSWER` 标题，并按结果显示 `已审核资料依据`、`阿野知识补充` 或 `医疗安全边界` 标签；',
  '- 完整回答直接显示已审核来源区域；证据不足或医疗边界回答不显示伪造来源；',
  '- 端侧推理技术只作为后续可选增强：Worker、能力检测、进度、停止、释放状态和模型清单合同必须遵循 `docs/superpowers/specs/2026-08-10-wild-force-local-inference-techniques-design.md`；默认关闭，不在聊天页显示模型选择或端侧命中，不使用浏览器持久化。',
  '- 正式页面读取到严格云端历史时显示“云端历史 · 已保存”，开放重命名、删除和回答后的保存状态；云端导出仍留待后续；只有明确的历史服务未配置状态显示“本地演示历史 · 不代表云端已保存”并开放演示操作；',
  '- 账号历史读取失败时不显示旧记录或演示记录，使用低噪音文字和“重新读取历史”操作；登录失效直接返回登录门；',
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
assert.match(design, /### 5\.6 相关参考媒体卡/, 'DESIGN 必须记录相关参考媒体卡');

assertHasLines('PROJECT_STATUS', status, [
  '正式工程已实现：`/` 品牌入口、`/login` 本地模拟登录、`/chat?identity=guest|account` 聊天外壳、`/knowledge` 低噪音知识检索页、`POST /api/chat/demo` 本地确定性 NDJSON 演示流和保留的 `/api/health` 健康接口。',
  '自由问答单轮与页面内多轮追问已实现并通过回归验证；多轮只保留当前页面最近 6 个完整问答轮次，刷新或新建对话都会清空。',
  '自由问答现在不再在输入端限制为固定问题；`POST /api/chat` 已支持严格请求、NDJSON 状态/回答/引用/完成事件，并通过注入 fake model 的集成测试。百炼适配器已加入配置、SSE 解析、超时、取消和错误归一化测试；当前真实运行环境仍因缺少百炼凭证而返回明确的 503，不会把模型常识伪装成已审核答案。知识检索 API 已能读取正式 authority-core 快照。',
  '知识合同、候选校验、检索和受控命令已实现；独立 `authority-core` 发布剖面已落地首个正式快照，抖音作者候选仍保持独立补充流程，未进入核心快照。',
  '本地知识合同、发布门槛、不可变快照、确定性检索库、受控命令、只读知识搜索 API 和独立知识检索页已经实现。正式活动快照为 `authority-core / 2026-08-07.1`，包含 25 条权威来源、25 条官方内容、13 条已审核结论和 37 条证据关系；抖音补充内容不在该快照内。配置门控的本地 `/api/auth/[...all]`、账号历史读写 API 和账号反馈上传 API 已实现；登录 UI 已完成同源邮箱密码渐进接线与 `AUTH_UNAVAILABLE`-only 演示回退。账号聊天 UI 已消费历史读写 API：严格 `200` 显示云端可写记录，首答成功后创建并追加，后续只追加，保存失败可重试，仅明确 `503 HISTORY_UNAVAILABLE` 进入已标注的本地演示，`401 AUTH_REQUIRED` 返回登录，其余失败显示手动重试；手机号/验证码真实认证、云数据库、跨设备同步、真实邮箱/短信、生产 Cookie、真实模型凭证、反馈审核后台和生产部署仍未完成。',
  '- `apps/web/src/features/local-inference/` 已实现无模型生命周期地基和模型清单合同：严格能力结果、Worker 事件解析、生成代际隔离、进度/停止/协议错误/释放状态、可注入 Worker 控制器，以及 HTTPS 来源、不可变 revision、许可证、权重指纹和 Embedding 维度兼容校验；默认关闭，不创建真实 Worker、不下载模型、不写浏览器持久化，也不改变 `/api/chat`。',
  '- `packages/auth` 已建立 provider-neutral 认证策略、repository 与 service 地基：邮箱/手机号规范化与白名单拒绝原因、7 天无活动/30 天绝对时限会话判定、游客/账号限额与幂等键只计一次规则，以及 Account/Session/Allowlist 窄接口和防御性内存 fake 均有独立失败测试；内存 fake 还提供 `withTransaction` 的原子提交、完整回滚、串行事务和外部写入冲突检测；`createAuthService` 已串联白名单账号幂等创建、禁用账号拒绝 Session 和活动 Session 解析；Better Auth `1.6.25` 工厂、官方 Drizzle PostgreSQL 适配器和 `auth_allowlist` schema 已完成；本地 5/5 数据库测试验证白名单注册、Cookie Session 解析、非白名单拒绝、外键级联和迁移回滚。该适配器现已接入配置门控的同源认证 Route；登录 UI 已接入同源邮箱密码渐进流程并保留明确演示回退，手机号/验证码、生产 PostgreSQL、真实邮件/短信和生产 Cookie 仍未接入，不能视为生产登录。',
  '- 2026-08-11 已完成 Cookie Session → TrustedAuthContext → ChatQuotaBoundary → `/api/chat` Route Handler 工厂切片；2026-08-12 默认导出的 `POST` 已进一步接入显式配置门控的持久 gate。`better-auth-context` 只转发服务端 Cookie 头，`chat-auth-quota` 只使用服务端桶键与原始 `clientRequestId`；429/503 均在知识库和模型加载前短路。',
  '- 2026-08-12 已完成账号历史 PostgreSQL adapter：新增 `history_conversations` 与 `history_turns` 表及 `0006_history.sql`，实现严格行/JSON 映射、账号隔离、重命名、追加、删除、事务回滚和同会话 advisory lock 并发追加；focused history adapter 5/5、`@wild-force/history` 类型检查和数据库结构守门通过。一次性 localhost `pgvector/pgvector:pg16` 集成测试 8/8 通过，覆盖会话 CRUD、账号隔离、重复轮次拒绝、回滚无残留、同会话并发追加和用户删除级联；容器和镜像已清理。该 adapter 仍未接入正式云数据库或跨设备历史，配置门控 Route 与页面写入边界已在独立切片接线。',
  '- 2026-08-12 已完成持久反馈 PostgreSQL adapter：新增 `feedback_submissions`、`feedback_audits` 表及 `0007_feedback.sql`，实现严格反馈/来源 JSON 映射、账号隔离、反馈 ID advisory lock、反馈与提交审计原子事务、重复提交拒绝和用户删除级联；focused adapter 4/4、`@wild-force/feedback` 类型检查和数据库结构守门通过。一次性 localhost `pgvector/pgvector:pg16` 集成测试总计 9/9 通过，新增覆盖反馈创建/读取、账号隔离、审计原子回滚、重复反馈和级联清理；容器和镜像已清理。该 adapter 仍未接入正式 Cookie、Route Handler、云数据库、审核后台或真实上传。',
  '- `@wild-force/contracts/feedback` 已建立显式反馈提交合同：点赞/点踩原因、问题/回答/来源、模型与知识版本、用途确认、来源协议、字段长度和原因重复均严格校验；当前只作为上传前合同，反馈仍停留在页面内存，不创建反馈表或外部上传。',
  '- `apps/web/src/features/formal-shell/feedback-submission.ts` 已增加页面反馈载荷构建器：将实时回答引用映射为严格来源字段，在上传边界前校验用途确认、点踩原因、来源协议和版本格式；构建器不联网、不写存储，仍保持当前页面内存行为。',
  '- 演示问答限额已接入 ChatWelcome：游客 10 次/小时、账号 50 次/24 小时，同一演示请求键只计一次；达到限额时显示“本地演示限额已用尽”和恢复时间，并在发送前阻止新的 `/api/chat` 请求。限额仅存在客户端模块内存，刷新页面清空；真实服务端限流、跨设备共享和生产审计仍为 No-Go。集成测试覆盖窗口、幂等、上限、恢复和非法输入；桌面端游客第 11 次拦截、桌面/移动账号初始 50 次及失败重试不重复扣次已通过 Playwright。',
  '- `packages/auth/src/quota-repository.ts` 与 `quota-service.ts` 已补齐服务端配额合同：可信服务端桶键、guest 10 次/小时、account 50 次/24 小时、幂等键去重、窗口恢复、事务回滚/冲突和并发消费均有失败测试；该服务现由共享认证 runtime 通过 PostgreSQL adapter 提供给配置门控的 `/api/chat`，仍不能视为已完成公开生产防刷。',
  '- `packages/auth/src/trusted-context.ts` 已补齐可信认证上下文合同：仅接受服务端适配器提供的 token 摘要、游客桶键和时间；活动 session 映射为 account actor，缺失/无效/过期/撤销 session 失败闭合为 guest，非法适配器输入失败闭合。该 resolver 不读取 URL、请求体或 Cookie，也未接入正式 Route Handler。',
  '- 正式 `/api/chat` 已将回答版本元数据贯通到 `done` 事件：模型适配器提供 `modelVersion`，知识上下文提供活动快照版本；reducer 保存 `answerId` 与 metadata，完成回答低噪音显示“资料版本 · 模型版本”。',
  '- `live-answer-actions.tsx` 已接入正式完成回答：复制、点赞、点踩、五项原因、补充说明和用途确认均可操作；提交前严格校验，成功后仅页面内存记录并公告，不上传、不写浏览器存储。浏览器验收已覆盖元数据显示、用途未确认失败、点踩无原因失败、成功公告和无持久化。',
  '- `@wild-force/feedback` 已新增 provider-neutral repository/service 内存 fake：反馈记录与提交审计原子写入，审计失败、重复 ID、访客提交和事务冲突均有失败测试；正式账号演示已通过 `demo-account-runtime` 接入该服务，游客仍在页面内存中拒绝进入服务边界；没有真实上传或持久化。',
  '- `@wild-force/history` 已新增 provider-neutral 会话历史 repository/service 内存 fake：会话标题、最多 100 条问答轮次、来源/回答版本、账号隔离、重命名、追加和删除边界均有严格合同与失败测试；页面完成轮次 builder 到服务层边界集成测试通过。正式页面已通过 `formal-session-runtime` 接入 auth/history fake，登录演示会加载一个本地内存会话，游客仍不加载或保存历史。',
  '- `formal-session-runtime.ts` 已实现账号 actor 建立、会话恢复、账号范围读取、跨账号失败闭合和登出清空；`demo-account-runtime.ts` 只在客户端模块内存中提供可重复的本地演示账号与起始会话，不创建 Cookie、数据库记录或跨设备历史。',
  '- 完成回答会通过 `buildPageMemoryHistoryTurn` 追加到当前演示会话，侧栏显示问答数量；新建对话创建新的内存会话，账号可重命名并在二次确认后删除，删除后立即刷新侧栏并切换活动会话。',
  '- 已新增 `verify:production-access` 无网络 readiness 守门：非生产环境明确保持 No-Go；生产环境必须显式设置批准标记，且会拒绝 localhost/测试数据库、占位凭证和非 HTTPS 模型端点，输出不包含连接串或 API Key。',
  '数据库切片进展：已新增 `packages/db` 关系模型、Drizzle 配置、八个 SQL migration、运行时配置/预检适配器、provider-neutral `migrator`、项目自有 `pg-driver` 及 `db:check` 结构守门；第二个 migration 已固定 `knowledge_embeddings` 的 `vector(1536)`、cosine 距离和 HNSW 索引，第三个 migration 保留幂等主键修复，第四个 migration 扩展知识记录 ID 并保存审核目标顺序/原始时间文本，第六个 migration 新增独立配额桶与幂等键表。八份 migration 已在一次性本地 pgvector 容器中执行并通过实际 SQL 查询；迁移执行器通过 fake driver 验证幂等重跑、有效前缀续跑、journal 无序读取、SQL/记录写入失败回滚、校验和漂移和历史缺口拒绝，并通过显式 localhost 集成测试验证真实 `pg` 事务、失败回滚、重复执行跳过、authority-core 投影/读回和配额并发事务。正式应用仍不连接数据库或记录凭证，未创建云端资源。',
  '- 产品负责人已于 2026-08-05 确认参考源码与狼头图片可以用于正式产品。',
  '- 正式工程边界已批准：管理员默认不能查看聊天正文；日志、删除、导出、地域、限额、成本、性能、可用性和 No-Go 门槛均有可观察契约。',
  '- `/chat` 在服务端把缺失、数组或非法身份降级为游客；账户历史明确标注为演示。正式聊天通过 `/api/chat` 接受任意非空问题，并在回答中区分已审核资料依据、证据不足 · 阿野补充、阿野知识补充和医疗安全边界。',
  '- `knowledge:import / validate / review / publish / availability / deficit` 六个受控命令已实现：固定参数、真实路径限制、候选包跨文件合并、审核 JSONL 追加、原子候选写入、失败发布保留活动指针，以及 30 秒单次 URL 检查并在登录、验证码、401/403/429 时停止。',
  '2026-08-11 演示限额、可信认证上下文、聊天配额边界及此前反馈/历史服务、页面边界 builder、正式 fake session runtime、完成回答追加、反馈演示接线和账号历史导出后的聚合门槛已通过：单元测试 273/273、集成测试 144/144、E2E 85 项通过且 39 项按视口条件跳过（共 124 项），类型、lint、格式、构建、数据库结构、生产 No-Go、项目合同和原型守门均通过。可信认证上下文 focused 测试 5/5、聊天配额边界 focused 测试 3/3、认证/配额 gate 4/4、路由集成 6/6，演示限额切片的 focused 集成测试 4/4、桌面 Playwright 2/2、移动账号 Playwright 1/1 也包含在上述证据中。并发 8 worker 曾触发 `ERR_INSUFFICIENT_RESOURCES` 和导航超时；同用例单 worker 复现通过后，Playwright 守门固定为 2 worker，断言与重试次数未放宽。正式应用仍未接入真实认证、数据库或上传。',
  '- 2026-08-12 账号历史页面读写决策已实现：账号入口先请求同源 `/api/history`，严格 `200` 进入云端可写模式并显示保存状态、重命名和删除；首个回答成功后创建并追加，后续回答只追加，失败保留回答并可重试，只有精确 `503 HISTORY_UNAVAILABLE` 启动本地演示；`401 AUTH_REQUIRED` 清理账号视图并返回登录，其他状态、网络错误、非法 JSON 或合同错误只显示安全重试。游客不请求该接口；新建对话不创建空记录，读写代际与 AbortController 阻止迟到结果覆盖新对话。',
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
assertHasLines('演示问答限额计划', demoQuotaPlan, [
  '- 游客演示上限 10 次/小时，账号演示上限 50 次/24 小时；窗口恢复时间必须显示。',
  '- 同一 `clientRequestId` 只计一次；失败、停止后的重试不重复计数。',
  '- 真实认证、服务端限流、跨设备共享和生产审计仍未实现，不得宣称此切片提供生产安全保障。',
  '- [x] 桌面测试消费游客演示限额并断言第 11 次被拦截、页面无外部请求。',
  '- [x] 账号路径断言初始为 50 次，重试不改变剩余次数。',
  '- [x] 运行 focused Playwright，至少覆盖一个桌面和一个移动视口。',
]);
assertHasLines('服务端配额合同计划', serverQuotaPlan, [
  '- 游客每小时最多 10 次问答，登录用户每天最多 50 次问答；达到限额时返回准确恢复时间。',
  '- 桶键必须由可信服务端身份边界提供；本切片不把 `identity` URL 参数、Cookie 或客户端自报账号当成授权依据。',
  '- [x] **Step 4: Run focused service and repository tests**：',
  '- [x] 运行 `corepack pnpm verify`。',
]);
assertHasLines('可信认证上下文计划', trustedContextPlan, [
  '- [x] 写 resolver 合同与失败测试。',
  '- [x] 实现最小 resolver 与账号桶键注入点。',
  '- [x] 导出模块并同步 ARCHITECTURE、PROJECT_STATUS、项目合同守门。',
  '- [x] 运行 focused auth tests、类型检查、lint、合同守门和 `git diff --check`。',
  'Better Auth adapter、Cookie Session 解析、PostgreSQL 持久化、跨设备游客识别、生产限流和 `/api/chat` 接线均留待单独授权切片。',
]);
assertHasLines('聊天配额边界计划', chatQuotaBoundaryPlan, [
  '- [x] 先写失败测试，覆盖 guest/account 映射、幂等键转发和非法上下文失败闭合。',
  '- [x] 实现窄边界函数和稳定错误合同。',
  '- [x] 导出模块并同步架构、状态和合同守门。',
  '- [x] 运行 focused 测试、类型、lint、项目合同、完整 verify 和 diff 检查；本轮新增 Route Handler 工厂后需再次复跑聚合门。',
  '- [x] 在 gate 构造期校验 Better Auth Session Reader 与 QuotaService，避免把错误依赖延迟到首个真实请求。',
  '- [x] 负向验证配额存储故障统一失败闭合为 `503 AUTH_UNAVAILABLE`，且不加载知识库或模型。',
  '正式 Cookie、PostgreSQL 持久配额、跨设备限额、生产审计和默认 `/api/chat` gate 启用仍需单独授权与迁移/回滚证据。',
]);
assertHasLines('Better Auth 适配器计划', betterAuthPlan, [
  '- [x] Better Auth memory adapter 合同与负向测试。',
  '- [x] Better Auth PostgreSQL schema、0004 migration、Drizzle adapter 与 localhost 集成测试。',
  '- [x] Cookie Session → TrustedAuthContext → ChatQuotaBoundary 的 provider-neutral `/api/chat` Route Handler 工厂接线；不得读取 URL identity 或请求体账号字段。默认 `POST` 仍不启用 gate，正式认证/持久化接入继续 No-Go。',
]);
assertHasLines('账号历史页面读取计划', historyUiPlan, [
  '- [x] **Step 1: Update durable sources and structural guard**',
  '- 只有 `503 + HISTORY_UNAVAILABLE` 可以回退本地演示。',
  '- `401 + AUTH_REQUIRED` 清除受保护视图并回登录页。',
  '- 真实只读模式不得调用本地创建、追加、重命名、删除、导出或演示反馈服务。',
]);
assertHasLines('认证数据库设计', authDatabaseDesign, [
  '- Better Auth 版本固定为 `1.6.25`，使用官方 Drizzle adapter 的 PostgreSQL 模式。',
  '`auth_allowlist` 保存规范化后的邮箱或中国大陆手机号：',
  '- 本地 pgvector 集成测试可执行认证迁移、重复重跑、失败回滚，并验证 User → Session/Account 外键级联约束和白名单唯一性。',
]);
assertHasLines('持久配额数据库设计', quotaDatabaseDesign, [
  '- 状态：已批准的本地 adapter 设计；本切片只验证一次性 localhost PostgreSQL/pgvector，不连接正式云数据库、不创建云资源、不保存生产凭证。',
  '- 默认游客每小时 10 次，账号每天 50 次；同一 `clientRequestId` 在当前窗口只计一次。',
  '- 并发消费：同一桶的事务锁保证 `evaluateQuota` 只让一个请求占用最后名额，另一个读取到更新后的窗口并返回 blocked。',
]);
assertHasLines('持久配额 Adapter 计划', quotaDatabasePlan, [
  '- [x] Add two concurrent consumes at the last slot and assert exactly one allowed, one blocked.',
  '- [x] Add transaction failure probe and assert no bucket/key residue.',
  '- [x] Mark only observed tasks complete; leave cloud database, production auth, real credentials and deployment No-Go.',
]);
assertHasLines('账号历史数据库设计', historyDatabaseDesign, [
  '- 状态：已批准的本地 adapter 设计；本切片只验证一次性 localhost PostgreSQL/pgvector，不连接正式云数据库、不创建云资源、不保存生产凭证。',
  '### `history_conversations`',
  '### `history_turns`',
  '| `account_id` | `text` | 非空，外键到 `user.id`，用户删除时级联 |',
]);
assertHasLines('账号历史 Adapter 计划', historyDatabasePlan, [
  '- [x] Add `history_conversations` / `history_turns` Drizzle tables and schema tests.',
  '- [x] Add concurrent same-conversation appends and assert both turns persist with distinct ordinals.',
  '- [x] Leave real Cookie, cloud database, cross-device history and production release No-Go.',
]);
assertHasLines('持久反馈数据库设计', feedbackDatabaseDesign, [
  '- 状态：提议的本地 adapter 设计；本切片只验证一次性 localhost PostgreSQL/pgvector，不连接正式云数据库、不创建云资源、不保存生产凭证。',
  '### `feedback_submissions`',
  '### `feedback_audits`',
  '- 反馈与审计必须在同一个事务中提交；任一写入失败都不得残留另一侧记录。',
]);
assertHasLines('持久反馈 Adapter 计划', feedbackDatabasePlan, [
  '- [x] **Step 1: Write failing tests** for strict row mapping, account-scoped reads, parameterized SQL, duplicate feedback, audit failure rollback and malformed JSON.',
  '- [x] **Step 1: Add localhost cases** for feedback create/read, account isolation, duplicate rejection, audit atomic rollback and user-delete cascade.',
  '- [x] **Step 3: Mark only observed tasks complete; leave cloud database, production auth, real upload and deployment No-Go.**',
]);
const authPackageManifest = JSON.parse(authPackage);
const historyPackageManifest = JSON.parse(historyPackage);
const feedbackPackageManifest = JSON.parse(feedbackPackage);
assert.equal(
  authPackageManifest.exports?.['./postgres-quota-repository'],
  './src/postgres-quota-repository.ts',
  'auth package 必须导出 PostgreSQL quota adapter 子路径',
);
assert.equal(
  historyPackageManifest.exports?.['./postgres-repository'],
  './src/postgres-repository.ts',
  'history package 必须导出 PostgreSQL history adapter 子路径',
);
assert.equal(
  feedbackPackageManifest.exports?.['./postgres-repository'],
  './src/postgres-repository.ts',
  'feedback package 必须导出 PostgreSQL feedback adapter 子路径',
);
assert.match(
  status,
  /已完成第 6 步“建立轻量架构与可验证工程地基”/,
  'PROJECT_STATUS 必须记录工程地基的已验证状态',
);
const statusLines = status
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean);
for (const forbiddenPositiveClaim of [
  /(?:真实认证|数据库(?:持久化)?|(?:真实|聊天|Web)知识(?:库|检索|接入)|任意问题回答|问答服务|模型(?:编排)?).{0,12}(?:已实现|已经实现|已接入|已经接入|接入完成|已上线|已经上线)/,
  /(?:发布|部署).{0,12}(?:就绪|已完成|已经完成|完成|已部署|已经部署|已上线|已经上线)/,
]) {
  for (const line of statusLines) {
    const match = line.match(forbiddenPositiveClaim);
    if (match && !NEGATION_MARKERS.test(match[0])) {
      assert.fail('PROJECT_STATUS 错误声称未实现服务、发布就绪或部署已完成');
    }
  }
}
assert.doesNotMatch(status, /等待产品视觉确认/, 'PROJECT_STATUS 仍声称等待视觉确认');
assert.doesNotMatch(status, /真实 Agent 已(?:经)?实现/, 'PROJECT_STATUS 错误声称真实 Agent 已实现');
assert.match(status, /reference-media[^\n]*相关参考[^\n]*外链卡/, 'PROJECT_STATUS 必须记录媒体外链卡切片');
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
assert.match(authRuntimeSource, /parseAuthRuntimeConfig/, '认证运行时必须先执行服务端配置预检');
assert.match(authRuntimeSource, /AUTH_UNAVAILABLE/, '认证运行时必须使用稳定的 AUTH_UNAVAILABLE 错误');
assert.match(authRuntimeSource, /normalized_identifier = \$1/, '白名单查询必须参数化并使用规范化 identifier');
assert.match(authRuntimeSource, /createPostgresDrizzleRuntime/, '认证运行时必须通过项目数据库 runtime 创建连接');
assert.match(authRuntimeSource, /createWildForcePostgresBetterAuth/, '认证运行时必须复用 Better Auth PostgreSQL 适配器');
assert.match(authRuntimeSource, /createPostgresHistoryRepositories/, '认证运行时必须复用同一数据库 runtime 暴露历史仓储');
assert.match(authRuntimeSource, /historyService/, '认证运行时必须暴露窄历史服务依赖');
assert.match(authRuntimeSource, /createPostgresFeedbackRepositories/, '认证运行时必须复用同一数据库 runtime 暴露反馈仓储');
assert.match(authRuntimeSource, /feedbackService/, '认证运行时必须暴露窄反馈服务依赖');
assert.match(authClient, /credentials: 'same-origin'/, '登录客户端必须使用同源凭据策略');
assert.match(authClient, /AUTH_UNAVAILABLE/, '登录客户端必须识别稳定的认证不可用错误');
assert.match(authClient, /submitEmailPasswordAuth/, '登录客户端必须提供邮箱密码提交适配器');
assert.match(authClient, /signOutAuthSession/, '登录客户端必须提供同源退出适配器');
assert.match(authClient, /\/api\/auth\/sign-out/, '退出适配器必须调用稳定的同源退出端点');
assert.match(historyRouteSource, /export const runtime = 'nodejs'/, '账号历史 Route 必须固定 Node.js runtime');
assert.match(historyRouteSource, /export const dynamic = 'force-dynamic'/, '账号历史 Route 必须禁止缓存');
assert.match(historyRouteSource, /handleAccountHistoryList/, '账号历史 Route 必须复用项目自有只读 handler');
assert.match(historyRouteSource, /export function POST/, '账号历史集合 Route 必须暴露创建方法');
assert.match(historyRouteSource, /handleAccountHistoryCreate/, '账号历史集合 Route 必须复用项目自有创建 handler');
assert.match(historyResourceRouteSource, /export async function PATCH/, '账号历史资源 Route 必须暴露重命名方法');
assert.match(historyResourceRouteSource, /export async function DELETE/, '账号历史资源 Route 必须暴露删除方法');
assert.match(historyResourceRouteSource, /handleAccountHistoryRename/, '账号历史资源 Route 必须复用项目自有重命名 handler');
assert.match(historyResourceRouteSource, /handleAccountHistoryDelete/, '账号历史资源 Route 必须复用项目自有删除 handler');
assert.match(historyTurnsRouteSource, /export async function POST/, '账号历史轮次 Route 必须暴露追加方法');
assert.match(historyTurnsRouteSource, /handleAccountHistoryAppendTurn/, '账号历史轮次 Route 必须复用项目自有追加 handler');
assert.match(historyContractSource, /historyCreateRequestSchema/, '账号历史合同必须严格定义创建请求');
assert.match(historyContractSource, /historyAppendTurnRequestSchema/, '账号历史合同必须严格定义追加请求');
assert.match(historyContractSource, /historyRenameRequestSchema/, '账号历史合同必须严格定义重命名请求');
assert.match(historyContractSource, /HISTORY_CONFLICT/, '账号历史合同必须定义稳定幂等冲突错误');
assert.match(accountHistoryRuntimeSource, /resolveBetterAuthContext/, '账号历史 handler 必须从服务端 Cookie Session 解析身份');
assert.match(accountHistoryRuntimeSource, /AUTH_REQUIRED/, '无账号 Session 必须返回 AUTH_REQUIRED');
assert.match(accountHistoryRuntimeSource, /HISTORY_UNAVAILABLE/, '历史配置或存储失败必须返回 HISTORY_UNAVAILABLE');
assert.match(accountHistoryRuntimeSource, /request\.headers/, '账号历史 handler 必须只读取服务端请求头');
assert.doesNotMatch(accountHistoryRuntimeSource, /identity=|x-account-id|accountId.*request/, '账号历史 handler 不得读取客户端身份字段');
assert.match(accountHistoryClientSource, /historyListResponseSchema\.safeParse/, '账号历史客户端必须严格解析 200 合同');
assert.match(accountHistoryClientSource, /credentials: 'same-origin'/, '账号历史客户端必须只使用同源 Cookie');
assert.match(accountHistoryClientSource, /cache: 'no-store'/, '账号历史客户端必须禁用缓存');
assert.match(accountHistoryClientSource, /response\.status === 503/, '账号历史客户端必须精确判断 503 回退');
assert.match(accountHistoryClientSource, /parsedError\.data\.error === 'HISTORY_UNAVAILABLE'/, '账号历史客户端只能在 HISTORY_UNAVAILABLE 时回退演示');
assert.match(accountHistoryClientSource, /response\.status === 401/, '账号历史客户端必须精确判断 401');
assert.match(accountHistoryClientSource, /parsedError\.data\.error === 'AUTH_REQUIRED'/, '账号历史客户端必须单独返回登录失效');
assert.match(historyViewPolicySource, /operationGeneration === input\.currentGeneration/, '演示历史异步写必须校验读取代际');
assert.match(historyViewPolicySource, /input\.identity === 'account'/, '演示历史异步写必须校验账号身份');
assert.match(historyViewPolicySource, /input\.historyStatus === 'demo'/, '演示历史异步写必须校验当前演示模式');
assert.match(chatWelcomeSource, /if \(identity !== 'account'\)/, '游客路径必须在账号历史读取前独立处理');
assert.match(chatWelcomeSource, /readAccountHistory\(\{ signal: controller\.signal \}\)/, 'ChatWelcome 必须通过可取消的严格客户端读取历史');
assert.match(chatWelcomeSource, /result\.status === 'remote-writable'/, 'ChatWelcome 必须显式编排云端可写模式');
assert.match(chatWelcomeSource, /result\.status === 'demo-fallback'/, 'ChatWelcome 必须显式编排演示回退模式');
assert.match(chatWelcomeSource, /result\.status === 'auth-required'/, 'ChatWelcome 必须在登录失效时清除账号视图');
assert.match(chatWelcomeSource, /if \(historyView\.status !== 'demo'\) return;/, '本地历史写操作必须只允许演示模式');
assert.match(chatWelcomeSource, /canApplyDemoHistoryResult/, 'ChatWelcome 必须使用统一的演示写过期结果守门');
assert.match(chatSidebarSource, /isDemoHistory && onExportHistory/, '云端历史不得显示演示导出');
assert.match(chatSidebarSource, /data-conversation-id=\{conversation\.conversationId\}/, '云端历史项必须暴露稳定会话标识');
assert.match(chatSidebarSource, /云端历史 · 已保存/, '侧栏必须明确标记云端已保存历史');
assert.match(chatSidebarSource, /重新读取历史/, '历史读取错误必须提供手动重试');
assert.match(loginExperience, /submitEmailPasswordAuth/, '登录页必须尝试同源邮箱密码认证');
assert.match(loginExperience, /probeAuthRuntime/, '登录页必须探测未接入认证方式的运行时状态');
assert.match(loginExperience, /result\.code === 'unavailable'/, '登录页只能在明确不可用时回退演示');
assert.match(loginExperience, /当前真实认证方式尚未接入/, '登录页必须明确标记未接入认证方式');
assert.match(authRouteSource, /export const runtime = 'nodejs'/, '认证 Route 必须运行在 Node.js runtime');
assert.match(authRouteSource, /export const dynamic = 'force-dynamic'/, '认证 Route 必须禁用静态缓存');
assert.match(authRouteSource, /export function (GET|POST|PATCH|PUT|DELETE)/, '认证 Route 必须显式映射 HTTP 方法');
assert.match(feedbackRouteSource, /export const runtime = 'nodejs'/, '账号反馈 Route 必须固定 Node.js runtime');
assert.match(feedbackRouteSource, /export const dynamic = 'force-dynamic'/, '账号反馈 Route 必须禁止缓存');
assert.match(feedbackRouteSource, /handleAccountFeedbackSubmit/, '账号反馈 Route 必须复用项目自有 handler');
assert.match(accountFeedbackRuntimeSource, /resolveBetterAuthContext/, '账号反馈 handler 必须从服务端 Cookie Session 解析身份');
assert.match(accountFeedbackRuntimeSource, /feedbackSubmissionSchema\.safeParse/, '账号反馈 handler 必须严格解析请求体');
assert.match(accountFeedbackRuntimeSource, /findByIdForAccount/, '重复反馈必须按服务端账号范围读取');
assert.match(accountFeedbackRuntimeSource, /already-submitted/, '相同反馈重试必须返回稳定幂等成功');
assert.doesNotMatch(accountFeedbackRuntimeSource, /x-account-id|identity=/, '账号反馈 handler 不得读取客户端身份字段');
assert.match(accountFeedbackClientSource, /credentials: 'same-origin'/, '账号反馈客户端必须只使用同源 Cookie');
assert.match(accountFeedbackClientSource, /feedbackSubmitResponseSchema\.safeParse/, '账号反馈客户端必须严格解析成功响应');
assert.match(liveAnswerActionsSource, /'page' \| 'demo' \| 'persistent'/, '反馈 UI 必须显式区分页面、演示和持久模式');
assert.match(liveAnswerActionsSource, /关联问答、来源和版本信息将上传/, '持久反馈必须在用途确认前说明上传范围');
assert.equal(
  webPackageManifest.dependencies?.['@wild-force/db'],
  'workspace:*',
  'Web 必须显式依赖数据库 runtime workspace package',
);
for (const requiredEnv of [
  'DATABASE_URL=',
  'DATABASE_SSL_MODE=disable',
  'DATABASE_POOL_MAX=2',
  'AUTH_SECRET=',
  'AUTH_BASE_URL=http://localhost:3000',
  'CHAT_AUTH_QUOTA_ENABLED=false',
]) {
  assert.ok(webEnvExample.includes(requiredEnv), `apps/web/.env.example 缺少 ${requiredEnv}`);
}
assert.equal(
  rootPackageManifest.scripts?.['chat:preflight-local'],
  'node --env-file=apps/web/.env.local scripts/chat-preflight-local.mjs',
  '根工作区必须暴露受控本地聊天整链路预检命令',
);
assert.equal(
  rootPackageManifest.scripts?.['db:migrate:cloud:preflight'],
  'node --env-file=apps/web/.env.local scripts/cloud-migrate.mjs --preflight',
  '根工作区必须暴露不连接数据库的云迁移预检命令',
);
assert.equal(
  rootPackageManifest.scripts?.['db:migrate:cloud'],
  'node --env-file=apps/web/.env.local scripts/cloud-migrate.mjs --apply',
  '根工作区必须暴露显式确认的云迁移命令',
);
for (const migrationFile of [
  '0000_last_sumo.sql',
  '0001_salty_queen_noir.sql',
  '0002_misty_iceman.sql',
  '0003_expand_knowledge_record_ids.sql',
  '0004_auth_tables.sql',
  '0005_auth_quota.sql',
  '0006_history.sql',
  '0007_feedback.sql',
  '0008_history_answer_versions.sql',
]) {
  assert.match(cloudMigrationLibrarySource, new RegExp(migrationFile.replace('.', '\\.')),
    `云迁移必须固定加载批准迁移：${migrationFile}`);
}
assert.match(cloudMigrationLibrarySource, /DATABASE_MIGRATION_URL/, '云迁移只能读取独立维护连接变量');
assert.doesNotMatch(cloudMigrationLibrarySource, /process\.env\.DATABASE_URL/, '云迁移不得读取应用运行时连接变量');
assert.match(cloudMigrationLibrarySource, /DATABASE_SSL_MODE=require/, '云迁移必须拒绝 TLS 降级');
assert.match(cloudMigrationLibrarySource, /WILD_FORCE_CLOUD_MIGRATION_CONFIRM/, '云迁移必须要求显式确认');
assert.match(cloudMigrationLibrarySource, /CLOUD_MIGRATION_CONFIRMATION_REQUIRED/, '云迁移必须提供稳定确认错误');
assert.match(cloudMigrationLibrarySource, /has_table_privilege/, '云迁移必须验证应用账号不能读取迁移日志');
assert.match(cloudMigrationLibrarySource, /has_database_privilege/, '云迁移必须验证应用账号无数据库创建权限');
assert.doesNotMatch(cloudMigrationLibrarySource, /ALTER DEFAULT PRIVILEGES/, '云迁移不得给未来表授予宽泛默认权限');
assert.match(cloudMigrationCliSource, /toSafeCloudMigrationFailure/, '云迁移 CLI 必须归一化失败输出');
assert.doesNotMatch(cloudMigrationCliSource, /console\.error|error\.message/, '云迁移 CLI 不得输出原始错误或秘密');
assert.match(localChatPreflightLibrarySource, /databaseUrl\.hostname/, '本地聊天预检必须校验数据库主机');
assert.match(localChatPreflightLibrarySource, /wild_force_adapter_test/, '本地聊天预检必须固定专用测试数据库');
assert.match(localChatPreflightLibrarySource, /AUTH_BASE_URL_NOT_LOCAL/, '本地聊天预检必须拒绝非本地认证基址');
assert.match(localChatPreflightLibrarySource, /BAILIAN_BASE_URL_MUST_BE_HTTPS/, '本地聊天预检必须要求 HTTPS 模型端点');
assert.match(localChatPreflightLibrarySource, /dashscope\.aliyuncs\.com/, '本地聊天预检必须固定已批准的百炼主机');
assert.match(localChatPreflightLibrarySource, /liveChatEventSchema\.parse/, '本地聊天预检必须严格解析流事件');
assert.match(localChatPreflightSource, /validateLocalChatPreflightEnv\(process\.env\)[\s\S]*spawn\(/, '本地聊天预检必须在启动 Next 前完成配置校验');
assert.match(localChatPreflightSource, /stdio: 'ignore'/, '本地聊天预检不得转发可能包含秘密的服务日志');
assert.match(localChatPreflightSource, /await stopServer\(child\)/, '本地聊天预检必须清理临时 Next 进程');
assert.doesNotMatch(localChatPreflightSource, /DATABASE_URL|AUTH_SECRET|BAILIAN_API_KEY|wf_guest_quota/, 'CLI 输出边界不得直接引用秘密字段');

console.log('✓ PRD 已链接并摘要正式工程边界');
console.log('✓ DESIGN 已记录正式工程视觉基线');
console.log('✓ ARCHITECTURE 已记录当前切片边界');
console.log('✓ 精确运行时与框架版本合同齐全');
console.log('✓ PROJECT_STATUS 已进入可验证工程地基阶段');
console.log('✓ 正式工程关键边界数值和 No-Go 契约齐全');
console.log('✓ 正式页面外壳迁移范围与非目标契约齐全');
console.log('✓ 正式页面外壳实现状态与非目标契约齐全');
console.log('✓ 演示问答限额的客户端边界、幂等规则和浏览器验收契约齐全');
console.log('✓ 账号历史页面严格读取、只读回退与代际保护契约齐全');
console.log('✓ 账号反馈 Cookie Session、幂等上传与三模式隐私契约齐全');
console.log('✓ 本地普通回答演示与真实服务能力边界齐全');
console.log('✓ 本地普通回答演示的架构、设计与项目状态已同步');
console.log('✓ 本地知识工程能力与真实语料发布边界齐全');
console.log('✓ 独立知识检索页与合成测试快照边界齐全');
