import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile, stat } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
const root = process.cwd();
const session = `wild-force-chat-qa-${process.pid}`;
const browserCommand =
  process.platform === 'win32'
    ? path.join(
        process.env.APPDATA,
        'npm',
        'node_modules',
        'agent-browser',
        'bin',
        'agent-browser-win32-x64.exe',
      )
    : 'agent-browser';
const results = [];

function record(message) {
  results.push(message);
  console.log(`✓ ${message}`);
}

const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
]);

const server = http.createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
    let filePath = path.resolve(root, `.${pathname}`);
    if (!filePath.toLowerCase().startsWith(root.toLowerCase())) {
      response.writeHead(403).end('Forbidden');
      return;
    }

    const fileStats = await stat(filePath);
    if (fileStats.isDirectory()) filePath = path.join(filePath, 'index.html');
    const body = await readFile(filePath);
    response.writeHead(200, {
      'cache-control': 'no-store',
      'content-type': mimeTypes.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream',
    });
    response.end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
});

async function browser(...args) {
  return new Promise((resolve, reject) => {
    const child = spawn(browserCommand, ['--session', session, ...args], {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      child.stdout.destroy();
      child.stderr.destroy();
      if (code === 0) {
        resolve(stdout.trim());
        return;
      }
      reject(new Error(stderr.trim() || stdout.trim() || `agent-browser exited ${code ?? signal}`));
    });
  });
}

async function browserAssert(expression, message) {
  const script = `(() => { if (!(${expression})) throw new Error(${JSON.stringify(message)}); return true; })()`;
  await browser('eval', script);
}

async function openState(baseUrl, state, width, height) {
  await browser('open', `${baseUrl}/prototypes/chat-a/?identity=account#${state}`);
  await browser('set', 'viewport', String(width), String(height));
  await browser('reload');
  await browserAssert(`location.hash === '#${state}'`, `${state} 路由未恢复`);
  await browserAssert('document.body.scrollWidth === innerWidth', `${state} 出现页面级横向溢出`);
  await browserAssert(
    "Math.ceil(document.querySelector('.composer-wrap').getBoundingClientRect().bottom) <= innerHeight",
    `${state} 输入区超出视口`,
  );
}

async function openLoginFromLanding(baseUrl, width, height) {
  await browser('open', `${baseUrl}/prototypes/login-a/?static=1`);
  await browser('set', 'viewport', String(width), String(height));
  await browser('reload');
  await browser(
    'eval',
    `(async () => {
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const frame = document.querySelector('#reference-stage');
        const entry = frame?.contentDocument?.querySelector('#header-talk');
        if (entry) {
          entry.click();
          return true;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error('统一入口在 5 秒内没有出现 OPEN');
    })()`,
  );
  await browserAssert("location.pathname.endsWith('/prototypes/login-a/')", 'OPEN 离开了 A 版入口');
  await browserAssert("location.hash === '#login'", 'OPEN 没有进入登录门');
  await browserAssert("document.body.dataset.view === 'login'", '登录门没有成为当前视图');
}

async function assertChatIdentity(mode) {
  const guest = mode === 'guest';
  await browserAssert("location.pathname.endsWith('/prototypes/chat-a/')", `${mode} 没有进入聊天页`);
  await browserAssert(
    `new URLSearchParams(location.search).get('identity') === ${JSON.stringify(mode)}`,
    `${mode} 身份参数错误`,
  );
  await browserAssert("location.hash === '#welcome'", `${mode} 没有进入欢迎状态`);
  await browserAssert(
    `document.querySelector('[data-chat-shell]').dataset.identityMode === ${JSON.stringify(mode)}`,
    `${mode} 页面身份未同步`,
  );
  await browserAssert(
    `document.querySelector('[data-history]').hidden === ${guest}`,
    `${mode} 历史可见性错误`,
  );
  await browserAssert('document.body.scrollWidth === innerWidth', `${mode} 出现页面级横向溢出`);
}

async function runUnifiedFlow(baseUrl, mode, width, height) {
  await openLoginFromLanding(baseUrl, width, height);
  if (mode === 'account') {
    await browser('fill', '[data-role=identity]', 'demo@wildforce.local');
    await browser('fill', '[data-role=secret]', '246810');
    await browser('click', '[data-role=submit]');
    await browser('wait', '2600');
  } else {
    await browser('click', '[data-action=skip]');
    await browser('wait', '1900');
  }

  await assertChatIdentity(mode);
  await browser('reload');
  await assertChatIdentity(mode);

  await browser('click', '[data-account-toggle]');
  await browser('click', mode === 'account' ? '[data-logout-demo]' : '[data-identity-mode=account]');
  await browser('wait', '100');
  await browserAssert("location.pathname.endsWith('/prototypes/login-a/')", `${mode} 没有返回登录页`);
  await browserAssert("location.hash === '#login'", `${mode} 返回后没有定位登录门`);
}

async function run() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.equal(typeof address, 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    console.log('• 验证统一落地、登录和聊天流程…');
    for (const [width, height] of [
      [1440, 1000],
      [390, 844],
    ]) {
      await runUnifiedFlow(baseUrl, 'account', width, height);
      await runUnifiedFlow(baseUrl, 'guest', width, height);
    }

    await browser('open', `${baseUrl}/prototypes/chat-a/?identity=unexpected#welcome`);
    await browserAssert(
      "document.querySelector('[data-chat-shell]').dataset.identityMode === 'guest'",
      '非法身份没有降级为游客',
    );
    await browserAssert("document.querySelector('[data-history]').hidden", '非法身份降级后仍显示历史');
    record('统一流程：桌面/移动登录、游客、刷新、退出和非法身份降级通过');

    console.log('• 验证桌面 7 个页面状态…');
    for (const state of ['welcome', 'answer', 'generating', 'failure', 'conflict', 'safety', 'model']) {
      await openState(baseUrl, state, 1440, 1000);
    }
    record('1440×1000：7 个 URL 状态恢复、输入区和横向布局通过');

    await openState(baseUrl, 'answer', 1024, 1000);
    await browser('click', '[data-sidebar-toggle]');
    await browserAssert(
      "Math.ceil(document.querySelector('[data-sidebar]').getBoundingClientRect().width) === 72",
      '桌面侧栏未收起到 72px',
    );
    await browserAssert(
      "getComputedStyle(document.querySelector('[data-sidebar-open]')).display !== 'none'",
      '桌面收起后缺少独立展开入口',
    );
    await browser('click', '[data-sidebar-open]');
    await browserAssert(
      "Math.ceil(document.querySelector('[data-sidebar]').getBoundingClientRect().width) === 272",
      '桌面侧栏未恢复到 272px',
    );
    record('1024×1000：272px ↔ 72px 侧栏往返通过');

    await openState(baseUrl, 'answer', 720, 500);
    await browserAssert('document.body.scrollHeight === innerHeight', '720×500 页面高度溢出');
    await browserAssert("document.querySelector('[data-sidebar]').inert", '窄视口关闭抽屉未退出焦点顺序');
    record('720×500：短视口、输入区和关闭抽屉通过');

    for (const state of ['welcome', 'answer', 'generating', 'failure', 'conflict', 'safety', 'model']) {
      await openState(baseUrl, state, 390, 844);
      await browserAssert("document.querySelector('[data-sidebar]').inert", `${state} 初始抽屉未关闭`);
    }
    record('390×844：7 个状态无横向溢出且抽屉初始关闭');

    await openState(baseUrl, 'welcome', 390, 844);
    await browser('click', '[data-mobile-sidebar-toggle]');
    await browserAssert("document.activeElement.matches('[data-sidebar-toggle]')", '打开抽屉后焦点未进入关闭按钮');
    await browser('focus', '[data-state-target=failure]');
    await browser('press', 'Tab');
    await browserAssert("document.activeElement.matches('.brand')", '抽屉末端 Tab 未回到首项');
    await browser('press', 'Shift+Tab');
    await browserAssert(
      "document.activeElement.matches('[data-state-target=failure]')",
      '抽屉首项 Shift+Tab 未回到末项',
    );
    await browser('press', 'Escape');
    await browserAssert(
      "document.activeElement.matches('[data-mobile-sidebar-toggle]')",
      'Escape 关闭抽屉后未恢复入口焦点',
    );
    await browser('click', '[data-mobile-sidebar-toggle]');
    await browser('click', '[data-sidebar-backdrop]');
    await browserAssert(
      "document.activeElement.matches('[data-mobile-sidebar-toggle]')",
      '遮罩关闭抽屉后未恢复入口焦点',
    );
    record('移动抽屉：焦点循环、Escape、遮罩和焦点恢复通过');

    await openState(baseUrl, 'generating', 1440, 1000);
    await browser('click', '[data-stop-generation]');
    await browserAssert("document.querySelector('[data-stop-generation]').disabled", '停止生成后按钮仍可用');
    await browserAssert(
      "document.querySelector('[data-generation-status]').textContent.includes('生成已停止')",
      '停止生成后缺少状态说明',
    );
    await openState(baseUrl, 'failure', 1440, 1000);
    await browser('click', '[data-retry-generation]');
    await browserAssert("location.hash === '#generating'", '失败重试未回到生成状态');
    await browserAssert("document.activeElement.id === 'generating-title'", '失败重试后标题未接收焦点');
    record('生成流程：停止、保留状态与失败重试通过');

    await openState(baseUrl, 'answer', 1440, 1000);
    await browser('scrollintoview', '[data-source-toggle]');
    await browser('click', '[data-source-toggle]');
    await browserAssert(
      "document.querySelectorAll('[data-source-list] article').length === 2 && !document.querySelector('[data-source-list]').hidden",
      '来源详情未展开为 2 条演示来源',
    );
    await browser('scrollintoview', '[data-open-feedback]');
    await browser('click', '[data-open-feedback]');
    await browser('click', '[data-feedback-dialog] button[type=submit]');
    await browserAssert(
      "document.querySelector('[data-feedback-error]').textContent.includes('至少选择一个')",
      '反馈空提交未显示原因校验',
    );
    await browser('check', 'input[value=weak-evidence]');
    await browser('click', '[data-feedback-dialog] button[type=submit]');
    await browserAssert("document.activeElement.matches('[data-open-feedback]')", '反馈提交后未恢复入口焦点');
    record('来源与反馈：展开、空校验、提交和焦点恢复通过');

    await openState(baseUrl, 'answer', 1440, 1000);
    await browser('click', '[data-session-menu-toggle]');
    await browser('press', 'Escape');
    await browserAssert(
      "document.activeElement.matches('[data-session-menu-toggle]')",
      'Escape 关闭会话菜单后未恢复焦点',
    );
    await browser('click', '[data-session-menu-toggle]');
    await browser('click', '[data-session-delete]');
    await browser('click', '[data-delete-cancel]');
    await browser('wait', '50');
    await browserAssert(
      "document.activeElement.matches('[data-session-menu-toggle]') && !document.querySelector('[data-session-entry]').hidden",
      '取消删除未保留会话或恢复焦点',
    );
    await browser('click', '[data-session-menu-toggle]');
    await browser('click', '[data-session-delete]');
    await browser('click', '[data-delete-confirm]');
    await browser('wait', '50');
    await browserAssert(
      "document.querySelector('[data-session-entry]').hidden && location.hash === '#welcome'",
      '确认删除未隐藏会话或返回欢迎页',
    );
    await browserAssert("document.activeElement.matches('[data-new-chat]')", '删除成功后未落到安全焦点');
    record('会话管理：菜单 Escape、删除取消和确认通过');

    await openState(baseUrl, 'welcome', 390, 844);
    await browser('click', '[data-account-toggle]');
    await browser('click', '[data-identity-mode=guest]');
    await browser('click', '[data-mobile-sidebar-toggle]');
    await browserAssert("document.querySelector('[data-history]').hidden", '游客模式仍显示历史');
    await browserAssert(
      "getComputedStyle(document.querySelector('[data-new-chat]')).display !== 'none'",
      '游客模式无法新建对话',
    );
    record('身份演示：游客隐藏历史但保留新建对话通过');

    await browser('set', 'media', 'light', 'reduced-motion');
    await browser('open', `${baseUrl}/prototypes/chat-a/?identity=account#generating`);
    await browserAssert("matchMedia('(prefers-reduced-motion: reduce)').matches", '低动效媒体条件未启用');
    await browserAssert(
      "parseFloat(getComputedStyle(document.querySelector('.generation-track i')).animationDuration) < 0.001",
      '低动效下生成动画未缩短',
    );
    const pageErrors = await browser('errors');
    assert.equal(pageErrors, '', `浏览器报告页面错误：${pageErrors}`);
    record('低动效与页面错误检查通过');
  } finally {
    try {
      await browser('close');
    } catch {
      // Browser cleanup must not hide the primary assertion failure.
    }
    await new Promise((resolve) => server.close(resolve));
  }
}

try {
  await run();
  console.log('✓ 完整聊天原型浏览器验收通过');
} catch (error) {
  console.error(`✗ 完整聊天原型浏览器验收失败：${error.message}`);
  process.exitCode = 1;
}
