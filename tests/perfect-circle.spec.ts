import { expect, test, type Page } from '@playwright/test';
import { url } from '../src/lib/model.ts';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    copiedResult?: string;
  }
}

const PATH = '/webgames/perfect-circle';
const KEY = 'lumi.webgames.perfect-circle.v1';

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

async function drawCircle(page: Page, arc = Math.PI * 2) {
  const box = await page.locator('.circle-pad').boundingBox();
  expect(box).not.toBeNull();
  const centerX = box!.x + box!.width / 2;
  const centerY = box!.y + box!.height / 2;
  const radius = Math.min(box!.width, box!.height) * 0.31;
  const count = Math.max(24, Math.ceil((arc / (Math.PI * 2)) * 100));
  const pointAt = (index: number) => {
    const angle = (index / count) * arc;
    return {
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
    };
  };
  const start = pointAt(0);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let index = 1; index <= count; index += 1) {
    const point = pointAt(index);
    await page.mouse.move(point.x, point.y);
  }
  await page.mouse.up();
}

async function expectNoOverflow(page: Page) {
  const widths = await page.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(widths.document).toBeLessThanOrEqual(widths.viewport);
}

test('five circles score by shape, keep a local best, and share only the result', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await expect(page.locator('.translation-status')).toContainText('Machine-translated draft');
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();

  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(page.locator('[data-fullscreen-toggle]')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Full screen', exact: true }).click();
  await expect(page.locator('[data-fullscreen-toggle]')).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.locator('.circle-pad')).toBeFocused();
  await drawCircle(page, Math.PI);
  expect(await state(page)).toMatchObject({ mode: 'playing', attempts: 0 });

  for (let index = 0; index < 5; index += 1) {
    await drawCircle(page);
    if (index < 4) await expect.poll(async () => (await state(page)).attempts).toBe(index + 1);
  }
  const result = await state(page);
  expect(result).toMatchObject({ mode: 'finished', attempts: 5 });
  expect(result.average).toBeGreaterThanOrEqual(90);
  expect(result.best).toBe(result.average);
  expect(JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY)) ?? '{}')).toEqual({
    best: result.average,
    completedRuns: 1,
  });

  await page.getByRole('button', { name: 'Share result', exact: true }).click();
  await expect(page.locator('.circle-notice')).toContainText('Result ready to share.');
  expect(await page.evaluate(() => window.copiedResult)).toContain('/webgames/perfect-circle');
  expect(await page.evaluate(() => window.copiedResult)).not.toContain('points');
  expect(errors).toEqual([]);
});

test('keyboard drawing, responsive layouts, and footer language links work', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page);
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 500 ? 640 : 900 });
    await expectNoOverflow(page);
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  }

  const footer = page.locator('footer [data-language-links]');
  await expect(footer.locator('a[href="/webgames/fr/perfect-circle"]')).toHaveCount(1);
  await expect(page.locator('header [data-lang-picker], header [data-game-locale]')).toHaveCount(0);
  await page.goto(url('fr', 'perfect-circle'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator('h1')).toContainText('Cercle parfait');
  await expect(page.locator('footer [data-language-links] a')).toHaveCount(122);

  await page.goto(PATH);
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const pad = page.locator('.circle-pad');
  await pad.focus();
  await page.keyboard.press('Enter');
  let previous = { x: 0, y: -8 };
  const gridRadius = 8;
  for (let index = 1; index <= 128; index += 1) {
    const angle = -Math.PI / 2 + (index / 128) * Math.PI * 2;
    const target = {
      x: Math.round(Math.cos(angle) * gridRadius),
      y: Math.round(Math.sin(angle) * gridRadius),
    };
    let horizontal = target.x - previous.x;
    while (horizontal !== 0) {
      await page.keyboard.press(horizontal > 0 ? 'ArrowRight' : 'ArrowLeft');
      horizontal += horizontal > 0 ? -1 : 1;
    }
    let vertical = target.y - previous.y;
    while (vertical !== 0) {
      await page.keyboard.press(vertical > 0 ? 'ArrowDown' : 'ArrowUp');
      vertical += vertical > 0 ? -1 : 1;
    }
    previous = target;
  }
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).attempts).toBe(1);
  expect((await state(page)).scores[0]).toBeGreaterThan(60);
  expect(errors).toEqual([]);
});
