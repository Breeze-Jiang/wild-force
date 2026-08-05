import { expect, test } from '@playwright/test';
import { DEMO_CHAT_QUESTION } from '@wild-force/contracts/demo-chat';

function observeBrowser(
  page: import('@playwright/test').Page,
  allowedOrigin: string,
) {
  const errors: string[] = [];
  const external: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== allowedOrigin) external.push(request.url());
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
  await expect(page.getByText('WILD FORCE', { exact: true })).toBeVisible();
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
    await page.getByRole('button', { name: /深蹲时膝盖/ }).click();
    await page.getByRole('button', { name: '发送' }).click();
    await expect(
      page.getByText(
        '当前切片仅演示“新手一周练几次力量训练合适？”，不会用固定内容回答其他问题。',
      ),
    ).toBeVisible();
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

test('validates local login and reaches account chat', async ({ page }) => {
  await page.goto('/login');
  await expect(
    page.getByText('内测交互演示，不会发送短信或邮件。'),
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
});

test('supports phone/password, whitelist failure, contact and guest routes', async ({
  page,
}) => {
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
  await expect(
    page.getByText(
      '当前切片仅演示“新手一周练几次力量训练合适？”，不会用固定内容回答其他问题。',
    ),
  ).toBeVisible();
  await expect(page.locator('[data-answer]')).toHaveCount(0);

  await page.getByLabel('向阿野提问').fill('');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('请先输入一个健身问题')).toBeVisible();
  await expect(page.getByLabel('向阿野提问')).toBeFocused();
});

test('streams, stops and retries one supported question', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');

  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="generating"]')).toBeVisible();
  await expect(page.locator('[data-answer-block]')).toHaveCount(1);
  await page.getByRole('button', { name: '停止生成' }).click();
  await expect(page.locator('[data-answer-status="stopped"]')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);

  await page.getByRole('button', { name: '重新尝试' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);
  await expect(page.locator('[data-answer-block]')).toHaveCount(3);
});

test('keeps unsupported input on welcome and renders the supported answer as a reading column', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.goto('/chat?identity=guest');

  await page.getByLabel('向阿野提问').fill('我想问另一个问题');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(
    page.getByText(
      '当前切片仅演示“新手一周练几次力量训练合适？”，不会用固定内容回答其他问题。',
    ),
  ).toBeVisible();
  await expect(page.locator('[data-user-question], [data-answer]')).toHaveCount(
    0,
  );

  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('QUESTION / 01')).toBeVisible();
  await expect(page.getByText('AYE / DEMO RESPONSE')).toBeVisible();
  await expect(
    page.getByText('静态演示依据 · 尚未接入知识库'),
  ).toBeVisible();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
});

test('expands safe sources, copies and records local feedback', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as Window & { __copiedAnswer?: string }).__copiedAnswer =
            text;
        },
      },
    });
  });
  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();

  const sourceButton = page.getByRole('button', { name: '展开 2 条来源' });
  await expect(sourceButton).toHaveAttribute('aria-expanded', 'false');
  await sourceButton.click();
  const sources = page.getByRole('region', { name: '静态演示来源' });
  await expect(
    sources.getByRole('heading', { name: 'World Health Organization' }),
  ).toBeVisible();
  await expect(
    sources.getByRole('heading', {
      name: 'American College of Sports Medicine',
    }),
  ).toBeVisible();
  for (const link of await sources.getByRole('link').all()) {
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noreferrer noopener');
  }

  await page.getByRole('button', { name: '复制回答' }).click();
  await expect(page.getByText('回答已复制')).toBeVisible();
  await page.getByRole('button', { name: '需改进' }).click();
  const dialog = page.getByRole('dialog', {
    name: '告诉我们哪里需要改进',
  });
  await expect(dialog.getByRole('heading')).toBeFocused();
  await expect(dialog.getByText('本地演示，不会上传')).toBeVisible();
  await dialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(dialog.getByText('请至少选择一个原因')).toBeVisible();
  await expect(dialog.getByLabel('内容错误')).toBeFocused();
  await dialog.getByLabel('内容错误').check();
  await dialog.getByRole('button', { name: '提交本地反馈' }).click();
  await expect(page.getByText('已记录在当前页面，刷新后清空')).toBeVisible();
  await expect(page.getByRole('button', { name: '需改进' })).toBeFocused();

  await page.getByRole('button', { name: '新建对话' }).click();
  await expect(page.locator('[data-answer]')).toHaveCount(0);
  await expect(page.getByLabel('向阿野提问')).toHaveValue('');
  await page.reload();
  await expect(page.getByText('已记录在当前页面，刷新后清空')).toHaveCount(
    0,
  );
});

test('reports clipboard denial without changing the completed answer', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => Promise.reject(new Error('denied')),
      },
    });
  });
  await page.goto('/chat?identity=guest');
  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await page.getByRole('button', { name: '复制回答' }).click();
  await expect(
    page.getByText('复制失败，请手动选择文字复制'),
  ).toBeVisible();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
});

test('recovers from the controlled failure at every configured viewport', async ({
  page,
}, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') {
    throw new Error('Playwright baseURL must be configured');
  }
  const observed = observeBrowser(page, new URL(baseURL).origin);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/chat?identity=guest&demo=failure');
  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();

  await expect(page.locator('[data-answer-status="failed"]')).toBeVisible();
  await expect(page.locator('[data-answer-block]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '展开 2 条来源' })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: '重新尝试' }).click();
  await expect(page.locator('[data-answer-status="complete"]')).toBeVisible();
  await expect(page.locator('[data-user-question]')).toHaveCount(1);
  await expect(page.locator('[data-answer-block]')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '展开 2 条来源' })).toBeVisible();

  const viewport = page.viewportSize();
  if (viewport && viewport.width <= 760) {
    await page.getByRole('button', { name: '会话', exact: true }).click();
  }
  await page.getByRole('button', { name: '新建对话' }).click();
  await page.getByLabel('向阿野提问').fill(DEMO_CHAT_QUESTION);
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.locator('[data-answer-status="failed"]')).toBeVisible();

  await expectNoOverflow(page);
  await expectNoPersistence(page);
  expect(observed.external).toEqual([]);
  expect(observed.errors).toEqual([]);
});

test('shows only clearly labeled demonstration history for account mode', async ({
  page,
}) => {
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

  await page.goto('/chat?identity=guest');
  const trigger = page.getByRole('button', { name: '会话', exact: true });
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: '会话历史' });
  await expect(drawer).toHaveAttribute('data-mobile-open', 'true');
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
