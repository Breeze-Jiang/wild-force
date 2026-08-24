import { expect, test } from '@playwright/test';
import type { HistoryAppendTurnRequest } from '@wild-force/contracts/history';

function persistedHistoryTurn(
  turn: HistoryAppendTurnRequest['turn'],
  createdAt: string,
) {
  return {
    turnId: turn.turnId,
    question: turn.question,
    answerVersions: [{
      ...turn.answerVersion,
      ordinal: 0,
      createdAt,
    }],
    selectedAnswerVersionId: turn.answerVersion.answerVersionId,
    createdAt,
  };
}

function observeBrowser(
  page: import('@playwright/test').Page,
  allowedOrigin: string,
) {
  const errors: string[] = [];
  const external: string[] = [];
  let expectedAuthUnavailableResponses = 0;
  let observedAuthRequest = false;

  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const isExpectedAuthUnavailable =
      message.text().includes('status of 503 (Service Unavailable)') &&
      (message.location().url.includes('/api/auth/') ||
        expectedAuthUnavailableResponses > 0 ||
        observedAuthRequest);
    if (isExpectedAuthUnavailable) {
      expectedAuthUnavailableResponses = Math.max(0, expectedAuthUnavailableResponses - 1);
      return;
    }
    errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().includes('/api/auth/') && response.status() === 503) {
      expectedAuthUnavailableResponses += 1;
    }
  });
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/auth/')) observedAuthRequest = true;
    const approvedSourceFont =
      url.hostname === 'fonts.googleapis.com' ||
      url.hostname === 'fonts.gstatic.com';
    if (url.origin !== allowedOrigin && !approvedSourceFont) external.push(request.url());
  });

  return { errors, external };
}

async function expectNoOverflow(page: import('@playwright/test').Page) {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    ),
  ).toBe(false);
}

async function expectNoPersistence(page: import('@playwright/test').Page) {
  expect(await page.context().cookies()).toEqual([]);
  expect(
    await page.evaluate(async () => {
      if (typeof indexedDB.databases !== 'function') {
        throw new Error('IndexedDB database enumeration is unavailable');
      }
      if (typeof window.caches === 'undefined') {
        throw new Error('Cache Storage enumeration is unavailable');
      }

      return {
        local: localStorage.length,
        session: sessionStorage.length,
        indexed: (await indexedDB.databases()).length,
        caches: (await window.caches.keys()).length,
      };
    }),
  ).toEqual({ local: 0, session: 0, indexed: 0, caches: 0 });
}

test('opens the formal local-access route from the brand entry', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByLabel('野性力量落地页').getByText('WILD FORCE', { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'AWAKEN THE FORCE WITHIN' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login', { timeout: 10_000 });
  await expect(
    page.getByRole('heading', { name: '进入野性力量' }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: 'OPEN' })).toBeEnabled();
});

test('keeps the strict typed health response', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({
    status: 'ok',
    service: 'wild-force-web',
    environment: 'test',
    version: 'foundation-e2e',
  });
});

test('keeps every formal route local, ephemeral and overflow-free', async (
  { page },
  testInfo,
) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') {
    throw new Error('Playwright baseURL must be configured');
  }

  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conversations: [] }),
    });
  });

  const observed = observeBrowser(page, new URL(baseURL).origin);

  for (const route of [
    '/',
    '/login',
    '/chat?identity=guest',
    '/chat?identity=account',
  ]) {
    await page.goto(route);
    await expectNoOverflow(page);
    await expectNoPersistence(page);
  }

  for (const identity of ['guest', 'account']) {
    await page.goto(`/chat?identity=${identity}`);
    await page
      .getByLabel('向阿野提问')
      .fill('力量训练后一定要喝蛋白粉吗？');
    await page.getByRole('button', { name: '发送' }).click();
    await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
    await expect(page.getByText('AYE / LIVE ANSWER')).toBeVisible();
    await expect(page.getByText('已审核资料依据').first()).toBeVisible();
    await expectNoPersistence(page);
  }

  await page.goto('/login');
  await page.getByLabel('邮箱地址').fill('demo@wildforce.local');
  await page.getByLabel('验证码').fill('246810');
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page).toHaveURL('/chat?identity=account');
  await page.waitForLoadState('networkidle');
  await expectNoPersistence(page);

  expect(observed.external).toEqual([]);
  expect(observed.errors).toEqual([]);
});

test('configures, tests, deletes and selects a session model without echoing its key', async ({
  page,
}, testInfo) => {
  test.skip(!['desktop-1440', 'mobile-390'].includes(testInfo.project.name));

  const sessionModel = {
    id: 'session:local-qwen',
    label: '本地 Qwen',
    provider: 'openai-compatible',
    model: 'qwen2.5',
    baseUrl: 'http://127.0.0.1:1234/v1/chat/completions',
    hasApiKey: false,
  };
  const apiKey = 'secret-not-echoed';
  const testPayloads: unknown[] = [];
  const savePayloads: unknown[] = [];

  await page.route('**/api/models', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ models: [{ ...sessionModel, hasApiKey: true }] }),
    });
  });
  await page.route('**/api/models/session**', async (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname.endsWith('/test')) {
      testPayloads.push(request.postDataJSON());
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      return;
    }
    if (request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ model: sessionModel }),
      });
      return;
    }
    if (request.method() === 'DELETE') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      return;
    }
    savePayloads.push(request.postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ model: { ...sessionModel, hasApiKey: true } }),
    });
  });

  await page.goto('/settings/models?identity=guest');
  const backToChat = page.getByRole('link', { name: '返回聊天 ↗' });
  await expect(backToChat).toHaveAttribute('data-slot', 'button');
  await expect(backToChat).toHaveAttribute('href', '/chat?identity=guest');
  await expect(page.getByLabel('模型名称')).toHaveValue('本地 Qwen');
  await expect(page.getByLabel('API Key（可选）')).toHaveValue('');
  await expect(page.getByRole('button', { name: '删除配置' })).toBeEnabled();
  await expectNoOverflow(page);

  await page.getByRole('button', { name: '删除配置' }).click();
  await expect(page.getByRole('status')).toHaveText('当前会话模型已删除。');
  await expect(page.getByLabel('模型名称')).toHaveValue('');
  await expect(page.getByRole('button', { name: '删除配置' })).toBeDisabled();

  await page.getByLabel('模型名称').fill(sessionModel.label);
  await page.getByLabel('接口地址').fill(sessionModel.baseUrl);
  await page.getByLabel('模型标识').fill(sessionModel.model);
  const keyInput = page.getByLabel('API Key（可选）');
  await keyInput.fill(apiKey);
  await expect(keyInput).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: '显示' }).click();
  await expect(keyInput).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: '隐藏' }).click();
  await expect(keyInput).toHaveAttribute('type', 'password');

  await page.getByRole('button', { name: '测试连接' }).click();
  await expect(page.getByRole('status')).toHaveText('连接测试成功。');
  expect(testPayloads).toEqual([{
    label: sessionModel.label,
    baseUrl: sessionModel.baseUrl,
    model: sessionModel.model,
    apiKey,
  }]);

  await page.getByRole('button', { name: '保存并使用' }).click();
  await expect(page).toHaveURL('/chat?identity=guest');
  await expect(page.getByLabel('模型')).toContainText('本地 Qwen · qwen2.5');
  expect(savePayloads).toEqual(testPayloads);
  await expect(page.locator('body')).not.toContainText(apiKey);
  await expectNoOverflow(page);

  await page.goBack();
  await expect(page).toHaveURL('/settings/models?identity=guest');
  await backToChat.focus();
  await expect(backToChat).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/chat?identity=guest');
});

test('validates local login and reaches account chat', async ({ page }) => {
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conversations: [] }),
    });
  });
  await page.goto('/login');
  await expect(
    page.getByText('内测交互演示；邮箱密码按本地配置接入认证，手机号与验证码仍未接入。'),
  ).toBeVisible();
  await page.getByLabel('邮箱地址').fill('bad');
  await page.getByLabel('验证码').fill('123456');
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page.getByText('请输入有效的邮箱地址')).toBeVisible();
  await expect(page.getByLabel('邮箱地址')).toBeFocused();

  await page.getByRole('button', { name: '白名单注册' }).click();
  await page.getByRole('button', { name: '手机号' }).click();
  await page.getByRole('button', { name: '密码' }).click();
  await page.getByLabel('手机号码').fill('13800138000');
  await page.getByLabel('密码').fill('temporary');
  await page.reload();
  await expect(page.getByRole('button', { name: '登录' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: '邮箱' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: '验证码' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('邮箱地址')).toHaveValue('');
  await expect(page.getByLabel('验证码')).toHaveValue('');

  await page.getByLabel('邮箱地址').fill('demo@wildforce.local');
  await page.getByLabel('验证码').fill('246810');
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page).toHaveURL('/chat?identity=account');
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await expect(page.getByRole('navigation', { name: /会话/ })).toBeVisible();
  const demoHistory = page.getByText('本地演示历史 · 不代表云端已保存');
  if (await demoHistory.count()) {
    await expect(page.locator('[data-conversation-title="新手训练频率"]')).toBeVisible();
    await expect(demoHistory).toBeVisible();
  } else {
    await expect(
      page.getByText(/正在读取账号历史|账号历史暂时无法读取|暂无云端历史|暂无演示历史/),
    ).toBeVisible();
  }
});

test('keeps the login shell inside a zoomed desktop viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1638, height: 960 });
  await page.goto('/login');

  const layout = await page.evaluate(() => {
    const title = document.querySelector('#auth-title');
    return {
      viewportHeight: window.innerHeight,
      documentHeight: document.documentElement.scrollHeight,
      titleHeight: title?.getBoundingClientRect().height ?? 0,
      titleWhiteSpace: title ? getComputedStyle(title).whiteSpace : '',
    };
  });

  expect(layout.documentHeight).toBeLessThanOrEqual(layout.viewportHeight);
  expect(layout.titleWhiteSpace).toBe('nowrap');
  expect(layout.titleHeight).toBeLessThan(100);
});

test('uses the auth route when available and only falls back on explicit unavailability', async ({
  page,
}) => {
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'HISTORY_UNAVAILABLE', message: '历史服务暂不可用。' }),
    });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: '密码' }).click();
  await page.getByLabel('邮箱地址').fill('demo@example.com');
  await page.getByLabel('密码').fill('secret123');
  await page.route('/api/auth/sign-in/email', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'INVALID_CREDENTIALS' }),
    });
  });
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('账号或密码不正确。')).toBeVisible();
  await expect(page.getByLabel('密码')).toBeFocused();

  await page.unroute('/api/auth/sign-in/email');
  await page.route('/api/auth/sign-in/email', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'AUTH_UNAVAILABLE' }),
    });
  });
  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page).toHaveURL('/chat?identity=account');
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await expect(page.getByText('本地演示历史 · 不代表云端已保存')).toBeVisible();
});

test('does not pretend phone authentication is ready when the runtime is available', async ({
  page,
}) => {
  await page.goto('/login');
  await page.getByRole('button', { name: '手机号' }).click();
  await page.getByRole('button', { name: '密码' }).click();
  await page.getByLabel('手机号码').fill('13800138000');
  await page.getByLabel('密码').fill('secret123');
  let signInCalled = false;
  await page.route('/api/auth/get-session', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
  await page.route('/api/auth/sign-in/email', async (route) => {
    signInCalled = true;
    await route.continue();
  });

  await page.getByRole('button', { name: '进入阿野' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByText('当前真实认证方式尚未接入，请使用邮箱 + 密码。')).toBeVisible();
  await expect(page.getByLabel('手机号码')).toBeFocused();
  expect(signInCalled).toBe(false);
});

test('supports phone/password, whitelist failure, contact and guest routes', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'HISTORY_UNAVAILABLE', message: '历史服务暂不可用。' }),
    });
  });
  await page.goto('/login');
  await page.getByRole('button', { name: '白名单注册' }).click();
  await page.getByRole('button', { name: '手机号' }).click();
  await page.getByRole('button', { name: '密码' }).click();
  await page.getByLabel('手机号码').fill('13900139000');
  await page.getByLabel('密码').fill('123456');
  await page.getByRole('button', { name: '申请并进入' }).click();
  await expect(
    page.getByText('该账号尚未获得内测资格，请联系管理员'),
  ).toBeVisible();

  const contactButton = page.getByRole('button', {
    name: '未在白名单？联系管理员',
  });
  await contactButton.click();
  const contactDialog = page.getByRole('dialog', { name: '联系管理员' });
  await expect(contactDialog).toBeVisible();
  await expect(
    contactDialog.getByRole('heading', { name: '联系管理员' }),
  ).toBeFocused();
  await expect(contactDialog).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Tab');
  await expect(contactDialog.getByRole('button', { name: '知道了' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(contactDialog).toBeHidden();
  await expect(contactButton).toBeFocused();

  await contactButton.click();
  await expect(contactDialog).toBeVisible();
  await page.getByRole('button', { name: '知道了' }).click();
  await expect(contactButton).toBeFocused();

  await page.getByLabel('手机号码').fill('13800138000');
  await page.getByRole('button', { name: '申请并进入' }).click();
  await expect(page).toHaveURL('/chat?identity=account');

  await page.goto('/login');
  await page.getByRole('button', { name: '游客体验' }).click();
  await expect(page).toHaveURL('/chat?identity=guest');
});

test('normalizes identity and keeps the welcome composer honest', async ({
  page,
}) => {
  await page.goto('/chat?identity=admin');
  await expect(page.getByText('游客对话不会保存')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '演示会话' })).toBeHidden();

  await page.getByRole('button', { name: /深蹲时膝盖/ }).click();
  await expect(page.getByLabel('向阿野提问')).toHaveValue(
    '深蹲时膝盖到底能不能超过脚尖？',
  );
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.getByText('AYE / LIVE ANSWER')).toBeVisible();
  await expect(
    page.locator('[data-answer] header span').getByText('证据不足 · 阿野补充', { exact: true }),
  ).toBeVisible();

  await page.getByLabel('向阿野提问').fill('');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('请先输入一个健身问题')).toBeVisible();
  await expect(page.getByLabel('向阿野提问')).toBeFocused();
});

test('answers an arbitrary supported fitness question with reviewed evidence', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');

  await page.getByLabel('向阿野提问').fill('力量训练后一定要喝蛋白粉吗？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('QUESTION / 01')).toBeVisible();
  await expect(page.getByText('AYE / LIVE ANSWER')).toBeVisible();
  await expect(page.getByText('已审核资料依据').first()).toBeVisible();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
});

test('enforces the local guest demo quota and blocks the eleventh request', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') throw new Error('Playwright baseURL must be configured');
  const observed = observeBrowser(page, new URL(baseURL).origin);
  const requests: import('@playwright/test').Request[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/chat') && request.method() === 'POST') {
      requests.push(request);
    }
  });

  await page.goto('/chat?identity=guest');
  const question = '力量训练后一定要喝蛋白粉吗？';
  for (let index = 0; index < 10; index += 1) {
    await page.getByLabel('向阿野提问').fill(question);
    await page.getByRole('button', { name: '发送' }).click();
    await expect(
      page.locator(`[data-chat-turn="${index + 1}"] [data-answer-status="complete"]`),
    ).toBeVisible();
  }

  await expect.poll(() => requests.length).toBe(10);
  await expect(page.locator('[data-quota-status]')).toContainText('剩余 0 次');

  await page.getByLabel('向阿野提问').fill('第 11 次问题');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText(/本地演示限额已用尽/)).toBeVisible();
  await expect(page.locator('#composer-status')).toContainText('恢复');
  await expect.poll(() => requests.length).toBe(10);
  await expect(page.locator('[data-chat-turn="11"]')).toHaveCount(0);
  expect(observed.external).toEqual([]);
});

test('shows the account quota and does not double-count a failed retry', async ({
  page,
}, testInfo) => {
  test.skip(!['desktop-1440', 'mobile-390'].includes(testInfo.project.name));
  await page.goto('/chat?identity=account');
  await expect(page.locator('[data-quota-status]')).toContainText('剩余 50 次');

  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-chat-turn="1"] [data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-quota-status]')).toContainText('剩余 49 次');

  await page.route('**/api/chat', (route) => route.abort());
  await page.getByLabel('向阿野提问').fill('那每次做几组？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-chat-turn="2"] [data-answer-status="failed"]')).toBeVisible();
  await expect(page.locator('[data-quota-status]')).toContainText('剩余 48 次');
  await page.unroute('**/api/chat');

  await page.getByRole('button', { name: '重新尝试' }).click();
  await expect(page.locator('[data-chat-turn="2"] [data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-quota-status]')).toContainText('剩余 48 次');
});

test('shows answer versions and validates page-memory feedback before recording', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') throw new Error('Playwright baseURL must be configured');
  const observed = observeBrowser(page, new URL(baseURL).origin);

  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill('力量训练后一定要喝蛋白粉吗？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-answer-metadata]')).toContainText('资料 2026-08-07.1');
  await expect(page.locator('[data-answer-metadata]')).toContainText('模型 fake-model-1');

  const helpfulButton = page.getByRole('button', { name: '有帮助' });
  await helpfulButton.click();
  const dialog = page.getByRole('dialog', { name: '确认这条回答有帮助' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(helpfulButton).toBeFocused();

  await helpfulButton.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('请先确认反馈用途');
  await dialog.getByRole('checkbox', { name: /我知道这份反馈/ }).check();
  await dialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(page.locator('[data-answer] [role="status"]')).toContainText('反馈已记录在当前页面');

  await page.getByRole('button', { name: '需改进' }).click();
  const downDialog = page.getByRole('dialog', { name: '告诉我们哪里需要改进' });
  await downDialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(downDialog.getByRole('alert')).toHaveText('请至少选择一个改进原因');
  await downDialog.getByRole('checkbox').first().check();
  await downDialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(downDialog.getByRole('alert')).toHaveText('请先确认反馈用途');
  await downDialog.getByRole('checkbox', { name: /我知道这份反馈/ }).check();
  await downDialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(page.locator('[data-answer] [role="status"]')).toContainText('反馈已记录在当前页面');
  await expectNoPersistence(page);
  expect(observed.external).toEqual([]);
});

test('regenerates, navigates and caps page-memory answer versions', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  const requests: Array<{ question: string; history?: Array<{ question: string; answer: string }> }> = [];
  let version = 0;
  await page.route('**/api/chat', async (route) => {
    const payload = route.request().postDataJSON() as {
      question: string;
      clientRequestId: string;
      history?: Array<{ question: string; answer: string }>;
    };
    requests.push({ question: payload.question, history: payload.history });
    version += 1;
    const ids = { answerId: `answer-version-${version}`, clientRequestId: payload.clientRequestId };
    const events = [
      { type: 'status', ...ids, kind: 'retrieving', message: '正在检索已审核资料。' },
      { type: 'delta', ...ids, sequence: 0, text: `第 ${version} 版回答正文`, sourceKind: 'reviewed-knowledge' },
      {
        type: 'citation', ...ids,
        source: {
          sourceId: `source-${version}`, institution: '测试机构', title: `第 ${version} 版来源`,
          url: `https://example.com/source-${version}`, supportedClaim: `支持第 ${version} 版回答`,
        },
      },
      {
        type: 'done', ...ids, outcome: 'answered',
        metadata: { modelVersion: 'fake-model-1', knowledgeVersion: '2026-08-07.1' },
      },
    ];
    await route.fulfill({
      status: 200,
      headers: { 'cache-control': 'no-store', 'content-type': 'application/x-ndjson; charset=utf-8' },
      body: `${events.map((event) => JSON.stringify(event)).join('\n')}\n`,
    });
  });

  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('第 1 版回答正文')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);

  await page.getByRole('button', { name: '重新生成' }).click();
  await expect(page.getByText('第 1 版回答正文')).toBeVisible();
  await expect(page.getByText('第 2 版回答正文')).toBeVisible();
  await expect(page.getByText('2 / 2')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);

  await page.getByRole('button', { name: '查看上一版回答' }).click();
  await expect(page.getByText('第 1 版回答正文')).toBeVisible();
  await expect(page.getByText('第 1 版来源')).toBeVisible();
  await page.getByLabel('向阿野提问').fill('那每次做几组？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('第 3 版回答正文')).toBeVisible();
  expect(requests.at(-1)?.history?.at(-1)?.answer).toBe('第 1 版回答正文');

  // Start a fresh logical question and fill all ten page-memory slots.
  await page.getByRole('button', { name: '新建对话' }).click();
  await page.getByLabel('向阿野提问').fill('力量训练后如何恢复？');
  await page.getByRole('button', { name: '发送' }).click();
  for (let index = 1; index < 10; index += 1) {
    await page.getByRole('button', { name: '重新生成' }).click();
    await expect(page.getByText(`${index + 1} / ${index + 1}`)).toBeVisible();
  }
  const capped = page.getByRole('button', { name: '已保留 10 个版本' });
  await expect(capped).toBeDisabled();
});

test('routes account feedback through the local demo feedback service', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=account');
  await page.getByLabel('向阿野提问').fill('力量训练后一定要喝蛋白粉吗？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();

  await page.getByRole('button', { name: '有帮助' }).click();
  const dialog = page.getByRole('dialog', { name: '确认这条回答有帮助' });
  await expect(dialog).toContainText('账号演示写入本地内存审核队列');
  await dialog.getByRole('checkbox', { name: /我知道这份反馈/ }).check();
  await dialog.getByRole('button', { name: '提交演示反馈' }).click();
  await expect(page.locator('[data-answer] [role="status"]')).toContainText(
    '反馈已进入本地演示审核队列',
  );
});

test('uploads account feedback in persistent mode and reuses the same payload after failure', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conversations: [] }),
    });
  });
  const submissions: Array<Record<string, unknown>> = [];
  await page.route('/api/feedback', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    submissions.push(body);
    if (submissions.length === 1) {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'FEEDBACK_UNAVAILABLE',
          message: '反馈服务暂不可用。',
        }),
      });
      return;
    }
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ feedbackId: body.feedbackId, status: 'submitted' }),
    });
  });

  await page.goto('/chat?identity=account');
  await expect(page.getByText('账号云端历史已连接')).toBeVisible();
  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();

  await page.getByRole('button', { name: '需改进' }).click();
  const dialog = page.getByRole('dialog', { name: '告诉我们哪里需要改进' });
  await expect(dialog).toContainText('提交后将上传本轮问题、回答、来源与版本信息');
  await dialog.getByRole('checkbox', { name: '依据不足' }).check();
  await dialog.getByRole('textbox', { name: /补充说明/ }).fill('希望补充训练量说明。');
  await dialog.getByRole('checkbox', { name: /关联问答、来源和版本信息将上传/ }).check();
  await dialog.getByRole('button', { name: '提交反馈' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('反馈服务暂不可用。');
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: '提交反馈' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-answer] [role="status"]')).toContainText(
    '反馈已提交，用于改进回答质量',
  );
  expect(submissions).toHaveLength(2);
  expect(submissions[1]).toEqual(submissions[0]);
  expect(submissions[0]).toMatchObject({
    vote: 'down',
    reasons: ['依据不足'],
    note: '希望补充训练量说明。',
    purposeAcknowledged: true,
    modelVersion: expect.any(String),
    knowledgeVersion: '2026-08-07.1',
  });
  expect(submissions[0]?.question).toBe('新手一周练几次力量训练？');
  expect(Array.isArray(submissions[0]?.sources)).toBe(true);
});

test('keeps the last completed round as context for a follow-up question', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');
  const requests: import('@playwright/test').Request[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/chat') && request.method() === 'POST') requests.push(request);
  });

  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-chat-turn="1"] [data-answer-status="complete"]')).toBeVisible();

  await page.getByLabel('向阿野提问').fill('那每次做几组？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-chat-turn="2"] [data-answer-status="complete"]')).toBeVisible();
  await expect(page.getByText('QUESTION / 01')).toBeVisible();
  await expect(page.getByText('QUESTION / 02')).toBeVisible();
  await expect.poll(() => requests.length).toBe(2);

  const secondPayload = requests[1]?.postDataJSON() as { history?: Array<{ question: string; answer: string }> };
  expect(secondPayload.history).toHaveLength(1);
  expect(secondPayload.history?.[0]?.question).toBe('新手一周练几次力量训练？');
  expect(secondPayload.history?.[0]?.answer.length).toBeGreaterThan(0);

  await page.getByRole('button', { name: '新建对话' }).click();
  await expect(page.locator('[data-chat-turn]')).toHaveCount(0);
});

test('keeps multi-turn answers inside the workspace and stacks source details', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');

  for (const [index, question] of [
    '新手一周练几次力量训练？',
    '你好',
  ].entries()) {
    await page.getByLabel('向阿野提问').fill(question);
    await page.getByRole('button', { name: '发送' }).click();
    await expect(page.locator(`[data-chat-turn="${index + 1}"] [data-answer-status="complete"]`)).toBeVisible();
  }

  const socialAnswer = page.locator('[data-chat-turn="2"] [data-answer]');
  await expect(socialAnswer).toContainText('你好！我是阿野');
  await expect(socialAnswer).not.toContainText('健康成年新手可以从每周');
  await expect(socialAnswer.getByRole('region', { name: '回答来源' })).toHaveCount(0);

  const layout = await page.locator('[data-chat-transcript]').evaluate((transcript) => {
    const workspace = transcript.parentElement;
    const shell = transcript.closest('main');
    return {
      shellHeight: shell?.clientHeight ?? 0,
      workspaceHeight: workspace?.getBoundingClientRect().height ?? 0,
      transcriptClientHeight: transcript.clientHeight,
      transcriptScrollHeight: transcript.scrollHeight,
    };
  });
  expect(layout.workspaceHeight).toBeLessThanOrEqual(layout.shellHeight);
  expect(layout.transcriptScrollHeight).toBeGreaterThan(layout.transcriptClientHeight);
  await expect.poll(() => page.locator('[data-chat-transcript]').evaluate((transcript) => (
    transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight
  ))).toBeLessThanOrEqual(8);

  const sourceLink = page.getByRole('region', { name: '回答来源' }).getByRole('link').first();
  await expect(sourceLink).toHaveCSS('display', 'grid');
  await expect(sourceLink.locator('span')).toHaveCSS('display', 'block');
  await expect(sourceLink.locator('b')).toHaveCSS('display', 'block');
  await expect(sourceLink.locator('small')).toHaveCSS('display', 'block');
});

test('retries a failed round with the same request id and excludes it from history', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');
  const requests: import('@playwright/test').Request[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/chat') && request.method() === 'POST') requests.push(request);
  });

  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-chat-turn="1"] [data-answer-status="complete"]')).toBeVisible();

  await page.route('**/api/chat', (route) => route.abort());
  await page.getByLabel('向阿野提问').fill('那每次做几组？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-chat-turn="2"] [data-answer-status="failed"]')).toBeVisible();
  await page.unroute('**/api/chat');

  await page.getByRole('button', { name: '重新尝试' }).click();
  await expect(page.locator('[data-chat-turn="2"] [data-answer-status="complete"]')).toBeVisible();
  await expect.poll(() => requests.length).toBe(3);

  const failedPayload = requests[1]?.postDataJSON() as { clientRequestId: string; history?: unknown[] };
  const retryPayload = requests[2]?.postDataJSON() as { clientRequestId: string; history?: unknown[] };
  expect(retryPayload.clientRequestId).toBe(failedPayload.clientRequestId);
  expect(retryPayload.history).toEqual(failedPayload.history);
  expect(retryPayload.history).toHaveLength(1);
  expect((retryPayload.history?.[0] as { question: string }).question).toBe('新手一周练几次力量训练？');
});

test('caps the model context at the six most recent completed rounds', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');
  const requests: import('@playwright/test').Request[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith('/api/chat') && request.method() === 'POST') requests.push(request);
  });

  const questions = Array.from({ length: 8 }, (_, index) => `第 ${index + 1} 轮训练问题`);
  for (const [index, question] of questions.entries()) {
    await page.getByLabel('向阿野提问').fill(question);
    await page.getByRole('button', { name: '发送' }).click();
    await expect(page.locator(`[data-chat-turn="${index + 1}"] [data-answer-status="complete"]`)).toBeVisible();
  }

  await expect.poll(() => requests.length).toBe(8);
  const eighthPayload = requests[7]?.postDataJSON() as { history?: Array<{ question: string }> };
  expect(eighthPayload.history).toHaveLength(6);
  expect(eighthPayload.history?.map((turn) => turn.question)).toEqual(questions.slice(1, 7));
});

test('renders only published source links and resets the ephemeral conversation', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill('力量训练后一定要喝蛋白粉吗？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();

  const sources = page.getByRole('region', { name: '回答来源' });
  await expect(sources).toBeVisible();
  const links = await sources.getByRole('link').all();
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noreferrer');
    await expect(link).toHaveAttribute('href', /^https:\/\//);
  }

  await page.getByRole('button', { name: '新建对话' }).click();
  await expect(page.locator('[data-answer]')).toHaveCount(0);
  await expect(page.getByLabel('向阿野提问')).toHaveValue('');
  await page.reload();
  await expect(page.locator('[data-answer]')).toHaveCount(0);
});

test('renders reviewed reference media as a safe external card', async ({ page }, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') throw new Error('Playwright baseURL must be configured');
  const observed = observeBrowser(page, new URL(baseURL).origin);
  await page.route('**/api/chat', async (route) => {
    const payload = route.request().postDataJSON() as { clientRequestId: string };
    const ids = { answerId: `answer-${payload.clientRequestId}`, clientRequestId: payload.clientRequestId };
    const events = [
      { type: 'status', ...ids, kind: 'retrieving', message: '正在检索已审核资料。' },
      { type: 'status', ...ids, kind: 'composing', message: '正在依据资料组织回答。' },
      { type: 'delta', ...ids, sequence: 0, text: '先掌握动作路径，再逐步增加负荷。', sourceKind: 'reviewed-knowledge' },
      {
        type: 'reference-media',
        ...ids,
        media: {
          mediaId: 'demo-squat-001',
          creatorName: '示例教练',
          title: '深蹲动作学习示例',
          summaryZh: '演示膝盖轨迹和躯干控制。',
          purpose: '动作学习',
          originalUrl: 'https://www.douyin.com/video/123',
          playbackMode: 'external-original',
          conflictState: 'aligned',
        },
      },
      { type: 'done', ...ids, outcome: 'answered' },
    ];
    await route.fulfill({
      status: 200,
      headers: { 'cache-control': 'no-store', 'content-type': 'application/x-ndjson; charset=utf-8' },
      body: `${events.map((event) => JSON.stringify(event)).join('\n')}\n`,
    });
  });
  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill('如何学习深蹲动作？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  const media = page.getByRole('region', { name: '相关参考' });
  await expect(media).toBeVisible();
  await expect(media.getByText('示例教练')).toBeVisible();
  const link = media.getByRole('link', { name: /打开 示例教练/ });
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noreferrer noopener');
  await expect(link).toHaveAttribute('href', 'https://www.douyin.com/video/123');
  await expectNoOverflow(page);
  expect(observed.external).toEqual([]);
  await page.unroute('**/api/chat');
});

test('labels model supplements and medical safety boundaries at every viewport', async ({
  page,
}, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') {
    throw new Error('Playwright baseURL must be configured');
  }
  const observed = observeBrowser(page, new URL(baseURL).origin);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/chat?identity=guest');
  await page
    .getByLabel('向阿野提问')
    .fill('请解释蓝色哑铃的情绪价值？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(
    page.locator('[data-answer] header span').getByText('证据不足 · 阿野补充', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: '回答来源' })).toHaveCount(0);

  await page.getByLabel('向阿野提问').fill('膝盖疼怎么康复？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]').last()).toBeVisible();
  await expect(page.getByText('医疗安全边界')).toBeVisible();
  await expect(
    page.getByText('仅供参考，如有不适，请到正规医疗机构询问。'),
  ).toBeVisible();

  await expectNoOverflow(page);
  await expectNoPersistence(page);
  expect(observed.external).toEqual([]);
  expect(observed.errors).toEqual([]);
});

test('account history read decision renders strict cloud history as writable', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        conversations: [
          {
            conversationId: 'cloud-conversation-1',
            accountId: 'cloud-account-1',
            title: '云端力量训练记录',
            status: 'active',
            createdAt: '2026-08-11T10:00:00.000Z',
            updatedAt: '2026-08-11T10:00:00.000Z',
            deletedAt: null,
            turns: [],
          },
        ],
      }),
    });
  });

  await page.goto('/chat?identity=account');
  await expect(page.getByRole('navigation', { name: '账号会话' })).toBeVisible();
  await expect(page.locator('[data-conversation-title="云端力量训练记录"]')).toBeVisible();
  await expect(page.getByText('云端历史 · 已保存')).toBeVisible();
  await expect(page.getByRole('button', { name: '导出历史' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /重命名 云端力量训练记录/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /删除 云端力量训练记录/ })).toBeVisible();
});

test('account history writes first answer, appends follow-up and manages cloud record', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  const operations: Array<{ method: string; path: string; body: unknown }> = [];
  let record: Record<string, unknown> | null = null;

  await page.route('**/api/history**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const body = request.postDataJSON() as Record<string, unknown> | null;
    if (method === 'GET' && url.pathname === '/api/history') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversations: [] }),
      });
      return;
    }
    operations.push({ method, path: url.pathname, body });
    if (method === 'POST' && url.pathname === '/api/history') {
      const input = body as { conversationId: string; title: string };
      record = {
        conversationId: input.conversationId,
        accountId: 'cloud-account-1',
        title: input.title,
        status: 'active',
        createdAt: '2026-08-12T10:00:00.000Z',
        updatedAt: '2026-08-12T10:00:00.000Z',
        deletedAt: null,
        turns: [],
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ conversation: record }),
      });
      return;
    }
    if (method === 'POST' && url.pathname.endsWith('/turns')) {
      const input = body as HistoryAppendTurnRequest;
      const current = record as Record<string, unknown>;
      record = {
        ...current,
        updatedAt: '2026-08-12T10:01:00.000Z',
        turns: [
          ...((current.turns as unknown[]) ?? []),
          persistedHistoryTurn(input.turn, '2026-08-12T10:01:00.000Z'),
        ],
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversation: record }),
      });
      return;
    }
    if (method === 'PATCH') {
      record = { ...(record as object), title: (body as { title: string }).title };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversation: record }),
      });
      return;
    }
    if (method === 'DELETE') {
      record = null;
      await route.fulfill({ status: 204, body: '' });
      return;
    }
    await route.abort();
  });

  await page.goto('/chat?identity=account');
  await expect(page.getByText('暂无云端历史')).toBeVisible();
  expect(operations).toEqual([]);

  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('已保存到云端')).toBeVisible();
  await expect(page.getByText('云端历史 · 已保存')).toBeVisible();
  expect(operations.slice(0, 2).map(({ method, path }) => ({ method, path }))).toEqual([
    { method: 'POST', path: '/api/history' },
    { method: 'POST', path: expect.stringMatching(/\/api\/history\/.+\/turns/) },
  ]);

  await page.getByLabel('向阿野提问').fill('那每次做几组？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect.poll(() => operations.length).toBe(3);
  expect(operations[2]?.method).toBe('POST');
  expect(operations[2]?.path).toMatch(/\/turns$/);

  const title = (record as { title: string }).title;
  await page.getByRole('button', { name: `重命名 ${title}` }).click();
  await page.getByLabel('会话名称').fill('我的力量计划');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.locator('[data-conversation-title="我的力量计划"]')).toBeVisible();

  await page.getByRole('button', { name: '删除 我的力量计划' }).click();
  await page.getByRole('button', { name: '确认删除' }).click();
  await expect(page.getByText('暂无云端历史')).toBeVisible();
  expect(operations.at(-1)?.method).toBe('DELETE');
});

test('account history keeps the answer and retries cloud save with stable ids', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  const creates: unknown[] = [];
  let failCreate = true;
  let record: Record<string, unknown> | null = null;
  await page.route('**/api/history**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversations: [] }),
      });
      return;
    }
    if (request.method() === 'POST' && url.pathname === '/api/history') {
      const input = request.postDataJSON() as { conversationId: string; title: string };
      creates.push(input);
      if (failCreate) {
        failCreate = false;
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'HISTORY_UNAVAILABLE',
            message: 'internal provider detail',
          }),
        });
        return;
      }
      record = {
        conversationId: input.conversationId,
        accountId: 'cloud-account-1',
        title: input.title,
        status: 'active',
        createdAt: '2026-08-12T10:00:00.000Z',
        updatedAt: '2026-08-12T10:00:00.000Z',
        deletedAt: null,
        turns: [],
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ conversation: record }),
      });
      return;
    }
    const input = request.postDataJSON() as HistoryAppendTurnRequest;
    record = {
      ...(record as object),
      updatedAt: '2026-08-12T10:01:00.000Z',
      turns: [persistedHistoryTurn(input.turn, '2026-08-12T10:01:00.000Z')],
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conversation: record }),
    });
  });

  await page.goto('/chat?identity=account');
  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.getByText('云端保存失败')).toBeVisible();
  await page.getByRole('button', { name: '重试保存' }).click();
  await expect(page.getByText('已保存到云端')).toBeVisible();
  expect(creates).toHaveLength(2);
  expect(creates[1]).toEqual(creates[0]);
});

test('account history new chat does not create an empty cloud record', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  const writes: string[] = [];
  await page.route('**/api/history**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversations: [] }),
      });
      return;
    }
    writes.push(request.method());
    await route.abort();
  });

  await page.goto('/chat?identity=account');
  await expect(page.getByText('暂无云端历史')).toBeVisible();
  await page.getByRole('button', { name: '新建对话' }).click();
  await expect(page.getByText('今天想弄明白什么？')).toBeVisible();
  await expect.poll(() => writes).toEqual([]);
});

test('account history ignores a delayed cloud write after starting a new chat', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  let releaseCreate: (() => void) | undefined;
  let markCreateStarted: (() => void) | undefined;
  const createStarted = new Promise<void>((resolve) => {
    markCreateStarted = resolve;
  });
  const createReleased = new Promise<void>((resolve) => {
    releaseCreate = resolve;
  });
  let requestedConversationId = '';
  await page.route('**/api/history**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversations: [] }),
      });
      return;
    }
    if (request.method() === 'POST' && url.pathname === '/api/history') {
      const input = request.postDataJSON() as { conversationId: string; title: string };
      requestedConversationId = input.conversationId;
      markCreateStarted?.();
      await createReleased;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          conversation: {
            conversationId: input.conversationId,
            accountId: 'cloud-account-1',
            title: input.title,
            status: 'active',
            createdAt: '2026-08-12T10:00:00.000Z',
            updatedAt: '2026-08-12T10:00:00.000Z',
            deletedAt: null,
            turns: [],
          },
        }),
      });
      return;
    }
    await route.abort();
  });

  await page.goto('/chat?identity=account');
  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await createStarted;
  await page.getByRole('button', { name: '新建对话' }).click();
  releaseCreate?.();

  await expect(page.getByText('今天想弄明白什么？')).toBeVisible();
  await expect(page.getByText('已保存到云端')).toHaveCount(0);
  await expect(page.locator(`[data-conversation-title][data-conversation-id="${requestedConversationId}"]`)).toHaveCount(0);
  await expect(page.getByText('暂无云端历史')).toBeVisible();
});

test('account history returns to login when a cloud mutation loses authorization', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.route('**/api/history**', async (route) => {
    const request = route.request();
    if (request.method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ conversations: [] }),
      });
      return;
    }
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'AUTH_REQUIRED', message: '请重新登录。' }),
    });
  });

  await page.goto('/chat?identity=account');
  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', { name: '进入野性力量' })).toBeVisible();
});

test('account history read decision uses demo only for explicit unavailability', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        error: 'HISTORY_UNAVAILABLE',
        message: '历史服务暂不可用。',
      }),
    });
  });

  await page.goto('/chat?identity=account');
  await expect(page.getByRole('navigation', { name: '演示会话' })).toBeVisible();
  await expect(page.getByText('演示历史 · 不代表云端已保存')).toBeVisible();
  await expect(page.getByRole('button', { name: '导出历史' })).toBeVisible();
});

test('account history read decision returns to login when the Cookie Session is absent', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: JSON.stringify({
        error: 'AUTH_REQUIRED',
        message: '请先登录后查看账号历史。',
      }),
    });
  });

  await page.goto('/chat?identity=account');
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', { name: '进入野性力量' })).toBeVisible();
});

test('account history read decision retries an unsafe failure without demo fallback', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  let attempts = 0;
  await page.route('/api/history', async (route) => {
    attempts += 1;
    if (attempts === 1) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'TEMPORARY', message: 'internal details' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conversations: [] }),
    });
  });

  await page.goto('/chat?identity=account');
  await expect(page.getByText('账号历史暂时无法读取，请稍后重试。')).toBeVisible();
  await expect(page.getByRole('button', { name: '重新读取历史' })).toBeVisible();
  await expect(page.getByText('演示历史 · 不代表云端已保存')).toHaveCount(0);
  await page.getByRole('button', { name: '重新读取历史' }).click();
  await expect(page.getByRole('navigation', { name: '账号会话' })).toBeVisible();
  await expect(page.getByText('暂无云端历史')).toBeVisible();
  expect(attempts).toBe(2);
});

test('account history read decision never requests protected history for guests', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  let requests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/history') requests += 1;
  });

  await page.goto('/chat?identity=guest');
  await expect(page.getByText('游客对话不会保存')).toBeVisible();
  expect(requests).toBe(0);
});

test('shows only clearly labeled demonstration history for account mode', async ({
  page,
}) => {
  await page.route('/api/history', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'HISTORY_UNAVAILABLE', message: '历史服务暂不可用。' }),
    });
  });
  await page.goto('/chat?identity=account');
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await expect(page.getByRole('navigation', { name: '演示会话' })).toBeVisible();
  await expect(page.getByText('演示历史 · 不代表云端已保存')).toBeVisible();
  if (viewport && viewport.width <= 760) {
    await page
      .getByRole('dialog', { name: '会话历史' })
      .getByRole('button', { name: '关闭会话栏' })
      .click();
  }
  await page.getByRole('button', { name: '退出登录演示' }).click();
  await expect(page).toHaveURL('/login');
});

test('keeps the account surface when real sign-out fails', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=account');
  await page.route('/api/auth/sign-out', async (route) => {
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'TEMPORARY' }),
    });
  });

  await page.getByRole('button', { name: '退出登录演示' }).click();
  await expect(page).toHaveURL('/chat?identity=account');
  await expect(
    page.getByRole('status').filter({ hasText: '退出认证服务暂时不可用，请稍后重试。' }),
  ).toHaveText('退出认证服务暂时不可用，请稍后重试。');
  await expect(page.getByRole('button', { name: '退出登录演示' })).toBeEnabled();
});

test('downloads account history as a ZIP and keeps the guest boundary closed', async ({
  page,
}) => {
  await page.goto('/chat?identity=account');
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出历史' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^wild-force-history-\d{4}-\d{2}-\d{2}\.zip$/);
  await expect(
    page.getByRole('status').filter({ hasText: '历史导出已开始下载' }),
  ).toHaveText('历史导出已开始下载');

  await page.goto('/chat?identity=guest');
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: '导出历史' })).toHaveCount(0);
});

test('reports a local history download failure without leaving chat', async ({ page }) => {
  const viewport = page.viewportSize();
  test.skip(!viewport || viewport.width !== 1440);
  await page.goto('/chat?identity=account');
  await page.evaluate(() => {
    URL.createObjectURL = () => {
      throw new Error('controlled export failure');
    };
  });
  await page.getByRole('button', { name: '导出历史' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: '导出失败，请稍后重试' }),
  ).toHaveText('导出失败，请稍后重试');
  await expect(page.getByLabel('向阿野提问')).toBeVisible();
  await expect(page).toHaveURL('/chat?identity=account');
});

test('adds a completed account answer to the active local history', async ({
  page,
}) => {
  await page.goto('/chat?identity=account');
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await expect(page.getByLabel('0 条问答')).toBeVisible();
  if (viewport && viewport.width <= 760) {
    await page
      .getByRole('dialog', { name: '会话历史' })
      .getByRole('button', { name: '关闭会话栏' })
      .click();
  }

  await page.getByLabel('向阿野提问').fill('新手一周练几次力量训练合适？');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();

  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await expect(page.getByLabel('1 条问答')).toBeVisible();
});

test('renames and confirms deletion of a local account conversation', async ({
  page,
}) => {
  await page.goto('/chat?identity=account');
  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }

  await page.getByRole('button', { name: '重命名 新手训练频率' }).click();
  const renameInput = page.getByLabel('会话名称');
  await renameInput.fill('我的新手计划');
  await page.getByRole('button', { name: '保存' }).click();
  await expect(page.locator('[data-conversation-title="我的新手计划"]')).toBeVisible();

  const deleteButton = page.getByRole('button', { name: '删除 我的新手计划' });
  await deleteButton.click();
  const confirm = page.getByRole('alertdialog', { name: '确认删除会话' });
  await expect(confirm).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirm).toBeHidden();
  await expect(deleteButton).toBeFocused();

  await deleteButton.click();
  await confirm.getByRole('button', { name: '取消删除' }).click();
  await expect(page.locator('[data-conversation-title="我的新手计划"]')).toBeVisible();
  await expect(deleteButton).toBeFocused();

  await deleteButton.click();
  await page.getByRole('alertdialog', { name: '确认删除会话' })
    .getByRole('button', { name: '确认删除' })
    .click();
  await expect(page.locator('[data-conversation-title="我的新手计划"]')).toHaveCount(0);
});

test('collapses and restores the desktop conversation sidebar', async ({
  page,
}) => {
  const viewport = page.viewportSize();
  test.skip(!viewport || viewport.width <= 760);

  await page.goto('/chat?identity=account');
  const shell = page.locator('main[data-sidebar-state]');
  const sidebar = page.locator('#chat-sidebar');
  await expect(shell).toHaveAttribute('data-sidebar-state', 'expanded');
  expect(Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(272);

  await page.getByRole('button', { name: '收起会话栏' }).click();
  await expect(shell).toHaveAttribute('data-sidebar-state', 'collapsed');
  expect(Math.round((await sidebar.boundingBox())?.width ?? 0)).toBe(72);

  await page.getByRole('button', { name: '展开会话栏' }).click();
  await expect(shell).toHaveAttribute('data-sidebar-state', 'expanded');
});

test('contains and restores focus for the mobile conversation drawer', async ({
  page,
}) => {
  const viewport = page.viewportSize();
  test.skip(!viewport || viewport.width > 760);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/chat?identity=guest');
  await expect(page.locator('#chat-sidebar')).toBeHidden();
  const trigger = page.getByRole('button', { name: '会话', exact: true });
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: '会话历史' });
  await expect(drawer).toHaveAttribute('data-mobile-open', 'true');
  await expect(drawer).toHaveCSS('animation-name', 'none');
  expect(Math.round((await drawer.boundingBox())?.width ?? 0)).toBe(288);
  await expect(
    drawer.getByRole('button', { name: '关闭会话栏' }),
  ).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  expect(
    await drawer.evaluate((node) => node.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();

  await trigger.click();
  const backdrop = page.getByRole('button', { name: '关闭会话栏' }).last();
  const backdropBox = await backdrop.boundingBox();
  if (!backdropBox) throw new Error('Mobile drawer backdrop must be visible');
  await page.mouse.click(
    backdropBox.x + backdropBox.width - 16,
    backdropBox.y + backdropBox.height / 2,
  );
  await expect(trigger).toBeFocused();
});

test('keeps the mobile chat usable at 200% equivalent zoom and touch input', async ({
  page,
}, testInfo) => {
  const viewport = page.viewportSize();
  test.skip(testInfo.project.name !== 'mobile-390' || !viewport || viewport.width > 760);

  await page.goto('/chat?identity=guest');
  // Native 200% zoom approximately halves the CSS viewport. Emulate that
  // layout pressure while keeping the touch-capable mobile context.
  await page.setViewportSize({ width: 195, height: 422 });

  await expect(page.getByLabel('向阿野提问')).toBeVisible();
  const dimensions = await page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.clientWidth);

  const trigger = page.getByRole('button', { name: '会话', exact: true });
  await trigger.tap();
  const drawer = page.getByRole('dialog', { name: '会话历史' });
  await expect(drawer).toHaveAttribute('data-mobile-open', 'true');
  await drawer.getByRole('button', { name: '关闭会话栏' }).tap();
  await expect(trigger).toBeFocused();
});

test('keeps one portal wolf scene and unloads it before chat', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('[data-wolf-state]')).toHaveCount(1);
  const wolfCanvas = page.locator('[data-wolf-canvas]');
  await expect(wolfCanvas).toHaveCount(1);
  const canvasHandle = await wolfCanvas.elementHandle();
  const viewport = page.viewportSize();
  const desktop = Boolean(viewport && viewport.width > 760);
  const hasWebGl = desktop
    ? ((await canvasHandle?.evaluate((canvas: HTMLCanvasElement) =>
        Boolean(canvas.getContext('webgl')),
      )) ?? false)
    : false;
  if (!desktop) {
    await expect(wolfCanvas).toBeHidden();
  }
  if (hasWebGl) {
    await expect(page.locator('[data-wolf-state]')).toHaveAttribute(
      'data-wolf-state',
      'active',
    );
  }
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
  await expect(page.locator('[data-wolf-state]')).toHaveCount(1);
  await page.getByRole('button', { name: '游客体验' }).click();
  await expect(page).toHaveURL('/chat?identity=guest');
  await expect(
    page.locator('[data-wolf-state], [data-wolf-canvas]'),
  ).toHaveCount(0);
  if (hasWebGl && canvasHandle) {
    expect(
      await canvasHandle.evaluate(
        (canvas: HTMLCanvasElement) =>
          canvas.getContext('webgl')?.isContextLost() ?? false,
      ),
    ).toBe(true);
  }
});

test('uses the static wolf under reduced motion without blocking navigation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('[data-wolf-state]')).toHaveAttribute(
    'data-wolf-state',
    'static',
  );
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
});

test('falls back to the static wolf when WebGL is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(original, {
      apply(target, thisArg, args) {
        if (args[0] === 'webgl' || args[0] === 'experimental-webgl') {
          return null;
        }
        return Reflect.apply(target, thisArg, args);
      },
    });
  });
  await page.goto('/');
  await expect(page.locator('[data-wolf-state]')).toHaveAttribute(
    'data-wolf-state',
    'static',
  );
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
});
