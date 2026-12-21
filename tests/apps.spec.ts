import { test, expect, type Page } from '@playwright/test';
import { localeIds } from '../src/lib/i18n/locales.ts';

const root = '/webgames';
async function open(page: Page, path = '') {
  const result = await page.goto(root + path);
  expect(result?.status()).toBe(200);
  await expect(page.locator('h1').first()).toBeVisible();
  if ((await page.locator('astro-island').count()) > 0) {
    await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached' });
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  }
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

test('English and Vietnamese directories expose the first game wave', async ({ page }) => {
  await open(page);
  await expect(page.locator('h1')).toContainText('Quick browser games');
  await expect(page.locator('.card')).toHaveCount(2);
  await expect(page.locator('.card').nth(0)).toContainText('Dots and Boxes');
  await expect(page.locator('.card').nth(1)).toContainText('Mental Math Sprint');
  await expect(page.locator('.landing-note')).toHaveCount(1);
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.getByRole('searchbox').fill('no such game');
  await expect(page.locator('.empty')).toContainText('No matching games');
  await page.getByRole('searchbox').fill('dots and boxes');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.locator('header').getByRole('link', { name: 'Saved games' }).click();
  await expect(page.locator('.empty')).toContainText('No saved games yet');
  await page.locator('header').getByRole('button', { name: 'Language: English' }).click();
  await page.locator('#languages [data-lang-filter]').fill('Tiếng Việt');
  await page
    .getByRole('dialog')
    .getByRole('link', { name: /Tiếng Việt/ })
    .click();
  await expect(page.locator('h1')).toContainText('Trò chơi nhanh');
  await expect(page.locator('.card')).toHaveCount(2);
  await expect(page.locator('.card').nth(0)).toContainText('Chấm và ô vuông');
  await expect(page.locator('.card').nth(1)).toContainText('Thử thách tính nhẩm');
  await expect(page.locator('.landing-note')).toHaveCount(1);
  await page.locator('footer [data-privacy]').click();
  await expect(page.getByRole('dialog')).toContainText('Google Analytics');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('all game locales are indexed and inherited utility pages stay out', async ({ request }) => {
  const index = await (await request.get(root + '/sitemap.xml')).text();
  const english = await (await request.get(root + '/sitemaps/en.xml')).text();
  const vietnamese = await (await request.get(root + '/sitemaps/vi.xml')).text();
  expect(index).toContain('/webgames/sitemaps/en.xml');
  expect((index.match(/<sitemap>/g) ?? []).length).toBe(86);
  expect(english).toContain('<loc>https://runlumi.app/webgames</loc>');
  expect(vietnamese).toContain('<loc>https://runlumi.app/webgames/vi</loc>');
  expect(english).toContain('/dots-and-boxes</loc>');
  expect(english).toContain('/mental-math-sprint</loc>');
  expect(vietnamese).toContain('/dots-and-boxes</loc>');
  expect(vietnamese).toContain('/mental-math-sprint</loc>');
  expect(english).toContain('/category/two-player</loc>');
  expect(english).toContain('/category/skill-tests</loc>');
  expect(english).not.toContain('image-compressor');
  expect(english).not.toContain('json-to-csv');
  for (const locale of localeIds.filter((id) => id !== 'en')) {
    for (const slug of ['dots-and-boxes', 'mental-math-sprint']) {
      const response = await request.get(root + '/' + locale + '/' + slug);
      expect(response.status(), locale + '/' + slug).toBe(200);
    }
  }
});

test('Dots and Boxes completes a full round and resets its local board', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await open(page, '/dots-and-boxes');
  await expect(page.locator('.translation-status')).toContainText('Machine-translated draft');
  await expect(page.locator('.dots-grid button')).toHaveCount(24);
  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  const fullScreenBox = await fullScreenButton.boundingBox();
  expect(fullScreenBox?.width).toBeGreaterThanOrEqual(44);
  expect(fullScreenBox?.height).toBeGreaterThanOrEqual(44);
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate(
      () =>
        document.fullscreenElement === document.querySelector('.dots-game') ||
        document.querySelector('.dots-game')?.classList.contains('game-fullscreen-fallback'),
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');

  const firstEdge = page.getByRole('button', { name: 'Draw horizontal edge 1, 1' });
  await firstEdge.click();
  await expect(firstEdge).toBeDisabled();
  const firstState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(firstState.moves).toBe(1);
  expect(firstState.turn).toBe(2);

  const edges = page.locator('.dots-grid button');
  const count = await edges.count();
  for (let index = 0; index < count; index++) {
    const edge = edges.nth(index);
    if (await edge.isEnabled()) await edge.click();
  }
  await expect(page.locator('.dots-status')).toContainText('Wins:');
  const finalState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(finalState.mode).toBe('finished');
  expect(finalState.moves).toBe(24);
  expect(finalState.scores[0] + finalState.scores[1]).toBe(9);
  await page.getByRole('button', { name: 'New game' }).click();
  const reset = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(reset.mode).toBe('playing');
  expect(reset.moves).toBe(0);
  expect(errors).toEqual([]);
});

test('Mental Math Sprint runs a timed round without exposing the answer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await open(page, '/mental-math-sprint');
  await expect(page.locator('.translation-status')).toContainText('Machine-translated draft');
  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate(
      () =>
        document.fullscreenElement === document.querySelector('.mental-game') ||
        document.querySelector('.mental-game')?.classList.contains('game-fullscreen-fallback'),
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');
  await fullScreenButton.focus();
  await page.keyboard.press('Tab');
  const startButton = page.getByRole('button', { name: 'Start', exact: true });
  await expect(startButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.mental-answers button').first()).toBeFocused();
  let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('running');
  expect(state.timeLeftSeconds).toBe(60);
  expect(state.question.choices).toHaveLength(4);
  expect(state.question).not.toHaveProperty('answer');

  await page.keyboard.press('Enter');
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.question.index).toBe(1);
  expect(state.question).not.toHaveProperty('answer');
  await expect(page.locator('.mental-feedback-mark')).toBeVisible();
  await expect(page.locator('.mental-answers button').first()).toBeFocused();

  await page.evaluate(() => window.advanceTime?.(60_000));
  await expect(page.locator('.mental-finished')).toBeVisible();
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('finished');
  expect(state.timeLeftSeconds).toBe(0);
  await fullScreenButton.focus();
  await page.keyboard.press('Tab');
  const newGameButton = page.getByRole('button', { name: 'New game' });
  await expect(newGameButton).toBeFocused();
  await page.keyboard.press('Enter');
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('ready');
  expect(state.timeLeftSeconds).toBe(60);
  await expect(startButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.mental-answers button').first()).toBeFocused();
  expect(errors).toEqual([]);
});

test('Mental Math Sprint start is visible on the first narrow phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/mental-math-sprint');
  const startButton = page.getByRole('button', { name: 'Start', exact: true });
  await expect(startButton).toBeVisible();
  const bottom = await startButton.evaluate((button) => button.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(640);
  await expect(page.locator('.notes')).toContainText('Answer addition');
});

test('game locale switching preserves the game route and supports RTL', async ({ page }) => {
  await open(page, '/dots-and-boxes');
  await page.locator('[data-game-locale]').selectOption('/webgames/ja/dots-and-boxes');
  await expect(page).toHaveURL(/\/webgames\/ja\/dots-and-boxes$/);
  await expect(page.locator('h1')).toContainText('点と箱');

  await open(page, '/ar/dots-and-boxes');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: /ارسم ضلعًا أفقيًا/ }).first()).toBeEnabled();
  await page
    .getByRole('button', { name: /ارسم ضلعًا أفقيًا/ })
    .first()
    .click();
  const state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.moves).toBe(1);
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
    for (const path of ['', '/vi', '/dots-and-boxes', '/mental-math-sprint']) {
      await open(page, path);
      await page.evaluate(() => document.fonts.ready);
      if (path === '/mental-math-sprint') {
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page.locator('.mental-question')).toBeVisible();
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow, path + ' overflows at ' + width + 'px').toBe(false);
    }
    expect(errors).toEqual([]);
  });
