import { test, expect, type Page } from '@playwright/test';
import { challengeFragment } from '../src/apps/schulte-table/link.ts';
import { createTable } from '../src/apps/schulte-table/rules.ts';

const KEY = 'lumi.webgames.schulte-table.v1';

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/schulte-table'))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const pace = (page: Page, row: number) =>
  page
    .locator('.schulte-track > span')
    .nth(row)
    .evaluate((bar) => Number(/scaleX\((.+)\)/.exec((bar as HTMLElement).style.transform)![1]));

async function tapStep(page: Page, step: number) {
  const { steps } = await state(page);
  await page.locator(`[data-square="${steps.indexOf(step)}"]`).click();
}

async function finish(page: Page) {
  const { steps, found } = await state(page);
  for (let step = found; step < steps.length; step++) {
    await page.locator(`[data-square="${steps.indexOf(step)}"]`).click();
  }
  await expect.poll(async () => (await state(page)).mode).toBe('finished');
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a table is hidden until Start, counts a miss and keeps the best run', async ({ page }) => {
  await open(page);
  await expect(page.locator('[data-square]')).toHaveCount(0);
  const start = (await page.getByRole('button', { name: 'Start', exact: true }).boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(640);
  await press(page, '3×3');
  await press(page, 'Start');
  await expect(page.locator('[data-square]')).toHaveCount(9);
  await expect(page.locator('.schulte-find')).toHaveText('Find 1');
  await expect(page.locator('.schulte-race')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '4×4' })).toBeDisabled();
  await tapStep(page, 4);
  expect(await state(page)).toMatchObject({ found: 0, misses: 1 });
  await tapStep(page, 0);
  await expect(page.locator('.schulte-find')).toHaveText('Find 2');
  await tapStep(page, 0);
  expect(await state(page)).toMatchObject({ found: 1, misses: 1 });
  await page.evaluate(() => window.advanceTime?.(5_000));
  await finish(page);
  await expect(page.locator('.schulte-result')).toContainText('New best time!');
  const { time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(500);

  // The saved run is the rival of the next round, also after a reload.
  await page.reload();
  await expect(page.locator('.schulte-race')).toContainText(`Best ${(time / 100).toFixed(2)}`);
  await press(page, 'Start');
  await tapStep(page, 0);
  await expect.poll(() => pace(page, 0)).toBeCloseTo(1 / 9);
  await page.evaluate(() => window.advanceTime?.(60_000));
  await expect.poll(() => pace(page, 1)).toBe(1);
  await finish(page);
  await expect(page.locator('.schulte-result')).not.toContainText('New best time!');
  await expect(page.locator('.schulte-versus')).toContainText('>');
  const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(JSON.parse(saved!).best['3-up'].at(-1)).toBe(time);
});

test('a shared link opens the same table and races the friend', async ({ page, browser }) => {
  await open(page);
  await press(page, '4×4');
  await press(page, 'Red and black');
  await press(page, 'Start');
  await expect(page.locator('.schulte-find')).toHaveText('Find Black 1');
  await page.evaluate(() => window.advanceTime?.(9_000));
  await finish(page);
  const { steps, time } = await state(page);
  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toContain('Schulte Table 4 × 4\n');
  expect(text).toContain(`Seconds: ${(time / 100).toFixed(2)}\n`);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    await open(friend, text.split('\n').at(-1)!);
    await expect(friend.locator('.schulte-race')).toContainText(`Friend ${(time / 100).toFixed(2)}`);
    expect((await state(friend)).steps).toBeNull();
    await press(friend, 'Start');
    expect((await state(friend)).steps).toEqual(steps);
    expect(await pace(friend, 1)).toBe(0);
    await friend.evaluate(() => window.advanceTime?.(20_000));
    await expect.poll(() => pace(friend, 1)).toBe(1);
    await finish(friend);
    await expect(friend.locator('.schulte-result')).not.toContainText('New best time!');
    expect(await friend.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
    // A new game leaves the friend's table, also after a reload.
    await press(friend, 'New game');
    expect((await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('a faster run on a friend’s table wins, and a damaged link opens a normal game', async ({
  page,
}) => {
  const run = Array.from({ length: 9 }, (_, step) => (step + 1) * 6_000);
  const fragment = challengeFragment({ size: 3, order: 'down', seed: 5, run });
  await open(page, '/webgames/schulte-table' + fragment);
  await press(page, 'Start');
  await expect(page.locator('.schulte-find')).toHaveText('Find 9');
  expect((await state(page)).steps).toEqual(createTable({ size: 3, order: 'down' }, 5).steps);
  await finish(page);
  await expect(page.locator('.schulte-versus')).toHaveClass(/is-won/);
  await page.goto('about:blank');
  await open(page, '/webgames/schulte-table#t=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'ready', size: 5, order: 'up', rival: null });
});

test('the whole round can be played with the keyboard', async ({ page }) => {
  await open(page);
  await press(page, '3×3');
  await page.getByRole('button', { name: 'Start', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-square="0"]')).toBeFocused();
  const { steps } = await state(page);
  let at = 0;
  for (let step = 0; step < 9; step++) {
    const to = steps.indexOf(step);
    const down = Math.floor(to / 3) - Math.floor(at / 3);
    const right = (to % 3) - (at % 3);
    for (let n = 0; n < Math.abs(down); n++)
      await page.keyboard.press(down > 0 ? 'ArrowDown' : 'ArrowUp');
    for (let n = 0; n < Math.abs(right); n++) {
      await page.keyboard.press(right > 0 ? 'ArrowRight' : 'ArrowLeft');
    }
    await page.keyboard.press('Enter');
    at = to;
  }
  await expect(page.locator('.schulte-result')).toBeVisible();
  expect((await state(page)).misses).toBe(0);
  // A repeated Enter must not throw the result away.
  await expect(page.locator('.schulte-result')).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await state(page)).mode).toBe('finished');
  await expect(page.locator('.schulte-news')).toContainText('Seconds');
});

test('the clock stands still while the page is hidden', async ({ page }) => {
  await open(page);
  await press(page, 'Start');
  const show = (value: 'hidden' | 'visible') =>
    page.evaluate((visibility) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibility });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
  await show('hidden');
  const clock = page.locator('.schulte-time');
  await page.waitForTimeout(250);
  const before = await clock.textContent();
  await page.waitForTimeout(400);
  expect(await clock.textContent()).toBe(before);
  await show('visible');
  await expect(clock).not.toHaveText(before!);
});

test('squares of the largest table are 44px on the narrowest phone', async ({ page }) => {
  await open(page);
  await press(page, '7×7');
  await press(page, 'Start');
  for (const square of [0, 24, 48]) {
    const box = (await page.locator(`[data-square="${square}"]`).boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.9);
  }
});

test('the table never moves during a round, in languages with long colour names', async ({ page }) => {
  for (const lang of ['ru', 'ta', 'ar', 'de', 'ml', 'my']) {
    await open(page, `/webgames/${lang}/schulte-table`);
    await page.locator('.schulte-choice').nth(1).locator('button').nth(2).click();
    await page.locator('.schulte-choice').nth(0).locator('button').first().click();
    const top = () =>
      page.locator('.schulte-stage').evaluate((stage) => stage.getBoundingClientRect().top + scrollY);
    const before = await top();
    await page.locator('.schulte-start').click();
    await page.evaluate(() => window.advanceTime?.(1_234_560));
    for (let step = 0; step < 8; step++) {
      expect(await top(), `${lang} step ${step}`).toBe(before);
      const words = (await page.locator('.schulte-words').boundingBox())!;
      const row = (await page.locator('.schulte-top').boundingBox())!;
      expect(words.height, `${lang} words fit their row`).toBeLessThanOrEqual(row.height);
      await tapStep(page, step);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(
      320,
    );
  }
});

test('a friend’s table survives a tap on its own size, and Back leaves it', async ({ page }) => {
  const run = Array.from({ length: 9 }, (_, step) => (step + 1) * 100);
  const link = challengeFragment({ size: 3, order: 'up', seed: 5, run });
  await open(page);
  await page.evaluate((hash) => void (location.hash = hash), link);
  await expect.poll(async () => (await state(page)).rival).toEqual({ friend: true, time: 900 });
  await press(page, '3×3');
  await press(page, '1 → 9');
  expect((await state(page)).rival).toEqual({ friend: true, time: 900 });
  await page.goBack();
  await expect.poll(async () => await state(page)).toMatchObject({ size: 5, rival: null });
  await page.goForward();
  await expect.poll(async () => await state(page)).toMatchObject({ size: 3, rival: { friend: true } });
  // Playing on with a friend's setup keeps it for the next visit.
  await press(page, 'Start');
  await finish(page);
  await press(page, '3×3');
  expect((await state(page)).mode).toBe('finished');
  await press(page, 'New game');
  await page.reload();
  await expect.poll(async () => await state(page)).toMatchObject({ size: 3, rival: null });
});

test('a second tab does not erase a best time', async ({ page, context }) => {
  await open(page);
  const other = await context.newPage();
  await open(other);
  await press(page, '3×3');
  await press(page, 'Start');
  await finish(page);
  await press(other, '4×4');
  const best = async () =>
    Object.keys(JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!).best);
  expect(await best()).toEqual(['3-up']);
  await press(other, 'Start');
  await finish(other);
  expect((await best()).sort()).toEqual(['3-up', '4-up']);
});
