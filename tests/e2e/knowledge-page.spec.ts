import { expect, test } from '@playwright/test';

function observeBrowser(
  page: import('@playwright/test').Page,
  allowedOrigin: string,
) {
  const errors: string[] = [];
  const external: string[] = [];
  const knowledgeRequests: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== allowedOrigin) external.push(request.url());
    if (url.pathname === '/api/knowledge/search') {
      knowledgeRequests.push(request.url());
    }
  });

  return { errors, external, knowledgeRequests };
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
    await page.evaluate(async () => ({
      local: localStorage.length,
      session: sessionStorage.length,
      indexed: (await indexedDB.databases()).length,
      caches: (await window.caches.keys()).length,
    })),
  ).toEqual({ local: 0, session: 0, indexed: 0, caches: 0 });
}

test('searches reviewed knowledge only after the user submits', async ({
  page,
}, testInfo) => {
  const baseURL = testInfo.project.use.baseURL;
  if (typeof baseURL !== 'string') {
    throw new Error('Playwright baseURL must be configured');
  }
  const observed = observeBrowser(page, new URL(baseURL).origin);

  await page.goto('/knowledge');
  await expect(
    page.getByRole('heading', { name: '检索已审核的健身知识' }),
  ).toBeVisible();
  expect(observed.knowledgeRequests).toEqual([]);

  await page.getByRole('button', { name: '检索知识' }).click();
  await expect(page.getByText('请先输入一个健身问题')).toBeVisible();
  await expect(page.getByLabel('健身问题')).toBeFocused();
  expect(observed.knowledgeRequests).toEqual([]);

  await page.getByLabel('健身问题').fill('新手一周练几次力量训练');
  await page.getByRole('button', { name: '检索知识' }).click();
  await expect(page.getByText('知识库依据')).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: '健康成年新手可以按个人恢复情况安排每周力量训练频率。',
    }),
  ).toBeVisible();
  await expect(page.getByText('证据强度：中等')).toBeVisible();
  await expect(
    page.locator('[data-knowledge-result]').getByText('训练频率', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('结论类型：建议')).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('已找到 1 条已审核结论。');
  expect(observed.knowledgeRequests).toHaveLength(1);

  await expectNoOverflow(page);
  await expectNoPersistence(page);
  expect(observed.external).toEqual([]);
  expect(observed.errors).toEqual([]);
});

test('keeps filters controlled and recovers from a failed knowledge request', async ({
  page,
}, testInfo) => {
  test.skip(!['desktop-1440', 'mobile-390'].includes(testInfo.project.name));

  let requestCount = 0;
  let releaseFailure: (() => void) | undefined;
  const payloads: unknown[] = [];
  await page.route('**/api/knowledge/search', async (route) => {
    requestCount += 1;
    payloads.push(route.request().postDataJSON());
    if (requestCount === 1) {
      await new Promise<void>((resolve) => {
        releaseFailure = resolve;
      });
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'KNOWLEDGE_SNAPSHOT_INVALID',
          message: '活动快照未通过完整性检查。',
        }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto('/knowledge');
  await page.getByLabel('主题').click();
  await page.getByRole('option', { name: '训练频率' }).click();
  await page.getByLabel('动作').click();
  await page.getByRole('option', { name: '深蹲' }).click();
  await expect(page.getByLabel('主题')).toContainText('训练频率');
  await expect(page.getByLabel('动作')).toContainText('深蹲');

  await page.getByLabel('健身问题').fill('新手一周练几次力量训练');
  await page.getByRole('button', { name: '检索知识' }).click();
  await expect(page.getByText('正在核对活动快照与证据关系…')).toBeVisible();
  await expect(page.locator('[data-slot="skeleton"]')).toBeVisible();
  releaseFailure?.();
  await expect(page.getByRole('heading', { name: '知识库暂时不可用' })).toBeVisible();

  await page.getByRole('button', { name: '检索知识' }).click();
  await expect(page.getByRole('heading', { name: '当前证据不足' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '知识库暂时不可用' })).toHaveCount(0);
  expect(payloads).toEqual([
    {
      query: '新手一周练几次力量训练',
      population: 'healthy-adult-beginners',
      limit: 8,
      topic: 'training-frequency',
      movement: 'squat',
    },
    {
      query: '新手一周练几次力量训练',
      population: 'healthy-adult-beginners',
      limit: 8,
      topic: 'training-frequency',
      movement: 'squat',
    },
  ]);
  await expectNoOverflow(page);
});

test('shows auditable sources with safe original links', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440');

  await page.goto('/knowledge');
  await page.getByLabel('健身问题').fill('新手一周练几次力量训练');
  await page.getByRole('button', { name: '检索知识' }).click();
  const sourceButton = page.getByRole('button', {
    name: '展开 1 条权威来源',
  });
  await expect(sourceButton).toHaveAttribute('aria-expanded', 'false');
  await sourceButton.click();

  const sources = page.getByRole('region', { name: '权威来源' });
  await expect(
    sources.getByRole('heading', {
      name: 'Synthetic training frequency guideline',
    }),
  ).toBeVisible();
  await expect(sources.getByText('Synthetic test authority')).toBeVisible();
  await expect(sources.getByText('指南 / 指导文件')).toBeVisible();
  await expect(sources.getByText('route contract tests only')).toBeVisible();
  const originalLink = sources.getByRole('link', { name: '查看原始资料' });
  await expect(originalLink).toHaveAttribute('target', '_blank');
  await expect(originalLink).toHaveAttribute('rel', 'noreferrer noopener');
});

test('separates insufficient evidence from the medical safety boundary', async ({
  page,
}) => {
  await page.goto('/knowledge');
  await page.getByLabel('健身问题').fill('完全未知的问题');
  await page.getByRole('button', { name: '检索知识' }).click();
  await expect(
    page.getByRole('heading', { name: '当前证据不足' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('当前证据不足。');
  await expect(page.locator('[data-knowledge-result]')).toHaveCount(0);

  await page.getByLabel('健身问题').fill('膝盖疼怎么康复');
  await page.getByRole('button', { name: '检索知识' }).click();
  await expect(
    page.getByRole('heading', { name: '医疗安全边界' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('这个问题属于医疗安全边界。');
  await expect(page.getByText(/不提供诊断、用药剂量或康复处方/)).toBeVisible();
  await expect(page.locator('[data-knowledge-result]')).toHaveCount(0);
  await expect(page.getByText('已核验的博主观点')).toHaveCount(0);
  await expectNoOverflow(page);
  await expectNoPersistence(page);
});
