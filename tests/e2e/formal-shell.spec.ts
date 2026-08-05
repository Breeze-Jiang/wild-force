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
