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
