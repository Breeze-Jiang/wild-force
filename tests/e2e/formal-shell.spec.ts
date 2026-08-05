import { expect, test } from '@playwright/test';

test('opens the formal local-access route from the brand entry', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('WILD FORCE', { exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'AWAKEN THE FORCE WITHIN' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'OPEN' }).click();
  await expect(page).toHaveURL('/login');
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
  await expect(page.getByText('问答服务将在下一切片接入')).toBeVisible();
  await expect(page.locator('[data-answer]')).toHaveCount(0);

  await page.getByLabel('向阿野提问').fill('');
  await page.getByRole('button', { name: '发送' }).click();
  await expect(page.getByText('请先输入一个健身问题')).toBeVisible();
  await expect(page.getByLabel('向阿野提问')).toBeFocused();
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
});
