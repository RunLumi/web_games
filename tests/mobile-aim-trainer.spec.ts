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
  expect(await page.evaluate(() => window.copiedResult)).toContain('Accuracy: 97%');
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
  const dx = Math.round((aim.x - 0.5) / 0.04);
  const dy = Math.round((aim.y - 0.5) / 0.04);
  for (let index = 0; index < Math.abs(dx); index++)
    await page.keyboard.press(dx < 0 ? 'ArrowLeft' : 'ArrowRight');
  for (let index = 0; index < Math.abs(dy); index++)
    await page.keyboard.press(dy < 0 ? 'ArrowUp' : 'ArrowDown');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).hits).toBe(1);
  expect(errors).toEqual([]);
});

test('a shot counts on the way down, once, and a slower round is not called the best', async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ bestMs: 1 })), KEY);
  await page.reload();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const target = page.locator('[data-target]');
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  expect(await state(page)).toMatchObject({ hits: 1, misses: 0 });
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ hits: 1, misses: 0 });
  // A click without a press comes from a keyboard or a screen reader.
  await target.evaluate((button: HTMLButtonElement) => button.click());
  expect(await state(page)).toMatchObject({ hits: 2, misses: 0 });
  for (let index = 2; index < 30; index++) await target.click();
  await expect(page.locator('.aim-result .aim-eyebrow')).toHaveText('Your time');
  await expect(page.locator('.aim-saved-best')).toContainText('Best');
});

test('Enter on the target hits it once, and a held key does not go on shooting', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start', exact: true }).focus();
  // The key is still down when the round begins, so the later presses repeat.
  for (let index = 0; index < 6; index++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await state(page)).toMatchObject({ mode: 'running', hits: 0, misses: 0 });
  await page.locator('[data-target]').focus();
  await page.keyboard.press('Enter');
  expect(await state(page)).toMatchObject({ hits: 1, misses: 0 });
});

test('the tap on the last target does not press a button of the result', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await open(page, new URL(PATH, test.info().project.use.baseURL).href);
  await page.getByRole('button', { name: 'Start', exact: true }).tap();
  for (let index = 0; index < 29; index++) await page.locator('[data-target]').tap();
  // The click of a tap lands on whatever is there by then: here, on the button for a new round.
  await page.locator('[data-target]').dispatchEvent('pointerdown', {
    pointerType: 'touch',
    ...(await page.locator('[data-target]').evaluate((target) => {
      const box = target.getBoundingClientRect();
      return { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    })),
  });
  const again = page.locator('.aim-retry');
  await again.dispatchEvent('click', { detail: 1 });
  expect(await state(page)).toMatchObject({ mode: 'finished', hits: 30 });
  await again.tap();
  expect(await state(page)).toMatchObject({ mode: 'running', hits: 0 });
  await context.close();
});
