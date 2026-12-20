import { test, expect, type Page } from '@playwright/test';

const root = '/webgames';
async function open(page: Page, path = '') {
  const result = await page.goto(root + path);
  expect(result?.status()).toBe(200);
  await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached' });
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

test('Worker serves only scoped assets, redirects cleanly, and returns real 404s', async ({
  request,
}) => {
  const entry = await request.get(root);
  expect(entry.status()).toBe(200);
  expect(entry.headers()['referrer-policy']).toBe('no-referrer');
  expect(entry.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect((await request.get(root + '/')).url()).toMatch(/\/webgames$/);
  expect((await request.get(root + '/sitemap.xml')).headers()['content-type']).toContain('xml');
  expect((await request.get(root + '/sitemaps/en.xml')).status()).toBe(200);
  expect((await request.get(root + '/sitemaps/vi.xml')).status()).toBe(200);
  expect((await request.get(root + '/og/index.png')).status()).toBe(200);
  for (const slug of ['image-compressor', 'json-to-csv', 'focus-timer', 'running-pace']) {
    expect((await request.get(root + '/' + slug)).status()).toBe(404);
  }
  const missing = await request.get(root + '/missing');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('noindex');
  expect((await request.get('/')).status()).toBe(404);
});

test('English and Vietnamese landing pages explain the empty game catalog', async ({ page }) => {
  await open(page);
  await expect(page.locator('h1')).toContainText('Quick browser games');
  await expect(page.locator('.card')).toHaveCount(0);
  await expect(page.locator('.empty')).toContainText('Games are in progress');
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.getByRole('searchbox').fill('word puzzle');
  await expect(page.locator('.empty')).toContainText('No matching games');
  await page.locator('header').getByRole('link', { name: 'Saved games' }).click();
  await expect(page.locator('.empty')).toContainText('No saved games yet');
  await page.locator('header').getByRole('link', { name: 'Tiếng Việt' }).click();
  await expect(page.locator('h1')).toContainText('Trò chơi nhanh');
  await expect(page.locator('.empty')).toContainText('đang được xây dựng');
  await page.locator('footer [data-privacy]').click();
  await expect(page.getByRole('dialog')).toContainText('Google Analytics');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('no categories or inherited utility pages are indexed', async ({ request }) => {
  const index = await (await request.get(root + '/sitemap.xml')).text();
  const english = await (await request.get(root + '/sitemaps/en.xml')).text();
  const vietnamese = await (await request.get(root + '/sitemaps/vi.xml')).text();
  expect(index).toContain('/webgames/sitemaps/en.xml');
  expect(english).toContain('<loc>https://runlumi.app/webgames</loc>');
  expect(vietnamese).toContain('<loc>https://runlumi.app/webgames/vi</loc>');
  expect(english).not.toContain('/category/');
  expect(vietnamese).not.toContain('/category/');
  expect(english).not.toContain('image-compressor');
  expect(english).not.toContain('json-to-csv');
});

for (const width of [320, 375, 768, 1440])
  test('landing layout and hydration at ' + width + 'px in both languages', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', (request) => {
      if (!/^(http:\/\/127\.0\.0\.1:8787\/webgames|blob:|data:)/.test(request.url()))
        errors.push(request.url());
    });
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['', '/vi']) {
      await open(page, path);
      await page.evaluate(() => document.fonts.ready);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow, path + ' overflows').toBe(false);
    }
    expect(errors).toEqual([]);
  });
