import { expect, test } from '@playwright/test';

test('shows an honest branded engineering foundation', async ({ page }) => {
  const browserErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text());
  });
  page.on('pageerror', (error) => browserErrors.push(error.message));

  await page.goto('/');

  await expect(page.getByText('WILD FORCE', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '工程地基已就绪' })).toBeVisible();
  await expect(page.getByText('未接入真实账号、数据库或模型')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute(
    'data-app-environment',
    'test',
  );

  const horizontalOverflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  );
  expect(horizontalOverflow).toBe(false);
  expect(browserErrors).toEqual([]);
});

test('returns the strict typed health response', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({
    status: 'ok',
    service: 'wild-force-web',
    environment: 'test',
    version: 'foundation-e2e',
  });
});
