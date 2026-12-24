import { test, expect, type Page } from '@playwright/test';
import { url } from '../src/lib/model.ts';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
    copiedResult?: string;
  }
}

const PATH = '/webgames/mobile-aim-trainer';
const KEY = 'lumi.webgames.mobile-aim-trainer.v1';

async function open(page: Page, path = PATH) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));

async function expectNoOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
}

test('the 30-target loop records hits and misses, keeps a best, and shares only the result', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();

  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(page.locator('[data-fullscreen-toggle]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(page.locator('[data-fullscreen-toggle]')).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('[data-aim-field]')).toBeVisible();
  await page.evaluate(() => window.advanceTime?.(1500));
  await page.locator('[data-aim-field]').click({ position: { x: 10, y: 10 } });
  expect(await state(page)).toMatchObject({ mode: 'running', targetIndex: 0, hits: 0, misses: 1 });
  const targetBox = await page.locator('[data-target]').boundingBox();
  expect(targetBox?.width).toBeGreaterThanOrEqual(44);
  expect(targetBox?.height).toBeGreaterThanOrEqual(44);
  for (let index = 0; index < 30; index++) await page.locator('[data-target]').click();

  await expect(page.locator('.aim-result')).toBeVisible();
  expect(await state(page)).toMatchObject({
    mode: 'finished',
    targetIndex: 30,
    hits: 30,
    misses: 1,
    bestMs: expect.any(Number),
  });
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).not.toBeNull();
  await page.getByRole('button', { name: 'Share result', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Result ready to share.');
  expect(await page.evaluate(() => window.copiedResult)).toContain('/webgames/mobile-aim-trainer');
  expect(errors).toEqual([]);
});

test('keyboard aiming, all viewport widths and crawlable footer language routes work', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page);
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 640 : 900 });
    await expectNoOverflow(page);
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  }

  const footer = page.locator('footer [data-language-links]');
  await expect(footer.locator('a[href="/webgames/fr/mobile-aim-trainer"]')).toHaveCount(1);
  await expect(page.locator('header [data-lang-picker], header [data-game-locale]')).toHaveCount(0);
  await page.goto(url('fr', 'mobile-aim-trainer'));
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('h1')).toContainText('Entraînement à la visée');
  await expect(page.getByRole('button', { name: 'Démarrer', exact: true })).toBeVisible();
  await expect(page.locator('footer [data-language-links] a')).toHaveCount(122);

  await page.goto(PATH);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const field = page.locator('[data-aim-field]');
  await field.focus();
  const aim = (await state(page)).target as { x: number; y: number };
  const dx = Math.round((aim.x - 0.5) / 0.06);
  const dy = Math.round((aim.y - 0.5) / 0.06);
  for (let index = 0; index < Math.abs(dx); index++)
    await page.keyboard.press(dx < 0 ? 'ArrowLeft' : 'ArrowRight');
  for (let index = 0; index < Math.abs(dy); index++)
    await page.keyboard.press(dy < 0 ? 'ArrowUp' : 'ArrowDown');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).hits).toBe(1);
  expect(errors).toEqual([]);
});
