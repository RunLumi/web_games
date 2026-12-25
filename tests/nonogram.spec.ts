import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf } from '../src/apps/nonogram/daily.ts';
import { challengeFragment } from '../src/apps/nonogram/link.ts';
import { createPuzzle } from '../src/apps/nonogram/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const KEY = 'lumi.webgames.nonogram.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2026, 11, 25, 12);

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/nonogram'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.tile-game').getByRole('button', { name, exact: true }).click();
const square = (page: Page, cell: number) => page.locator(`[data-square="${cell}"]`);
const marks = async (page: Page): Promise<string> => (await state(page)).marks;

/** The picture, worked out from what the page itself says about its puzzle. */
async function pictureOf(page: Page) {
  const { size, seed } = await state(page);
  return createPuzzle(size, seed).picture;
}

/** Fill every square of the picture with one tap each. */
async function solve(page: Page) {
  const picture = await pictureOf(page);
  const now = await marks(page);
  for (const [cell, colour] of picture.entries()) {
    if (colour > 0 !== (now[cell] === '1')) await square(page, cell).click();
  }
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
}

async function choose(page: Page, size: number) {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await expect.poll(async () => (await state(page)).size).toBe(size);
}

async function drag(page: Page, from: number, to: number, button: 'left' | 'right' = 'left') {
  await square(page, from).scrollIntoViewIfNeeded();
  const [start, end] = [
    (await square(page, from).boundingBox())!,
    (await square(page, to).boundingBox())!,
  ];
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down({ button });
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, { steps: 5 });
  await page.mouse.up({ button });
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 375, height: 812 });
});
test.afterEach(() => expect(errors).toEqual([]));

test('taps, the Cross tool, a right click and the X key mark and clear squares', async ({ page }) => {
  await open(page);
  await square(page, 0).click();
  expect((await marks(page))[0]).toBe('1');
  await square(page, 0).click();
  expect((await marks(page))[0]).toBe('0');
  await square(page, 1).click({ button: 'right' });
  expect((await marks(page))[1]).toBe('2');
  await press(page, 'Cross');
  await square(page, 2).click();
  expect((await marks(page))[2]).toBe('2');
  await press(page, 'Fill');
  // A cross is taken away before the square can be filled.
  await square(page, 2).click();
  expect((await marks(page))[2]).toBe('0');
  await square(page, 3).press('x');
  expect((await marks(page))[3]).toBe('2');
  await expect(square(page, 3)).toHaveAttribute('aria-label', 'Row 1, Column 4: crossed out');
});

test('a drag fills one line, keeps other marks, and one Undo takes it back', async ({ page }) => {
  await open(page);
  await choose(page, 10);
  await square(page, 23).click({ button: 'right' });
  await drag(page, 21, 25);
  expect((await marks(page)).slice(20, 30)).toBe('0112110000');
  // It bends to the row or the column in which it went further.
  await drag(page, 40, 81);
  expect([4, 5, 6, 7, 8].map((row) => row * 10)).toEqual([40, 50, 60, 70, 80]);
  const after = await marks(page);
  expect([40, 50, 60, 70, 80].map((cell) => after[cell]).join('')).toBe('11111');
  expect(after[81]).toBe('0');
  await press(page, 'Undo');
  expect((await marks(page))[40]).toBe('0');
  await press(page, 'Undo');
  expect((await marks(page)).slice(20, 30)).toBe('0002000000');
  await drag(page, 90, 93, 'right');
  expect((await marks(page)).slice(90, 95)).toBe('22220');
  await press(page, 'Undo');
  await press(page, 'Undo');
  expect(await marks(page)).toBe('0'.repeat(100));
  // Nothing is left to undo.
  const undo = page.getByRole('button', { name: 'Undo', exact: true });
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await undo.dispatchEvent('click');
  expect(await marks(page)).toBe('0'.repeat(100));
});

test('a finger paints a board that fits, and moves one that does not', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await open(page);
    await choose(page, 10);
    const touch = await context.newCDPSession(page);
    const middle = async (cell: number) => {
      const box = (await square(page, cell).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const swipe = async (from: number, to: number) => {
      const [start, end] = [await middle(from), await middle(to)];
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
        touch.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
      await send('touchStart', start);
      for (let step = 1; step <= 5; step++) {
        await send('touchMove', {
          x: start.x + ((end.x - start.x) * step) / 5,
          y: start.y + ((end.y - start.y) * step) / 5,
        });
      }
      await send('touchEnd');
    };
    await square(page, 34).scrollIntoViewIfNeeded();
    await swipe(31, 36);
    await expect.poll(async () => (await marks(page)).slice(30, 40)).toBe('0111111000');

    await choose(page, 20);
    await square(page, 45).scrollIntoViewIfNeeded();
    await swipe(46, 42);
    await expect
      .poll(() => page.locator('.tile-stage').evaluate((stage) => stage.scrollLeft))
      .toBeGreaterThan(20);
    expect(await marks(page)).toBe('0'.repeat(400));
    await square(page, 50).tap();
    await expect.poll(async () => (await marks(page))[50]).toBe('1');
    // The clues of the rows stay on the screen.
    const box = (await page.locator('[data-place="3-0"]').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
  } finally {
    await context.close();
  }
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 10);
  const button = page.locator('.tile-bar .tile-button.is-main');
  const top = (await button.boundingBox())!.y;
  await press(page, 'Hint');
  const first = await state(page);
  expect(first).toMatchObject({ marks: '0'.repeat(100), hints: 1 });
  await expect(page.locator('.tile-news')).toContainText(/line/);
  await expect(page.locator('.tile-news')).toContainText(
    /(Row|Column) \d+\. Row \d+, Column \d+.*: filled/,
  );
  await expect(page.locator('.tile-square.is-hint')).toHaveCount(first.hint.cells.length);
  expect((await button.boundingBox())!.y).toBe(top);
  await press(page, 'Do it');
  const second = await state(page);
  expect(second.hint).toBeNull();
  for (const cell of first.hint.cells) expect(second.marks[cell]).toBe('1');

  // A wrong mark comes before everything else, and the hint takes it away.
  const empty = (await pictureOf(page)).indexOf(0);
  await square(page, empty).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', cells: [empty] });
  await expect(page.locator('.tile-news')).toContainText('This mark is wrong.');
  await press(page, 'Do it');
  expect((await marks(page))[empty]).toBe('0');
});

test('a finished picture keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 10);
  await square(
    page,
    (await pictureOf(page)).findIndex((colour) => colour > 0),
  ).click();
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.tile-result')).toBeFocused();
  await expect(page.locator('.tile-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { 10: time }, free: {} });
  // The picture is shown in its colours.
  await expect(page.locator('[class*="is-glaze-"]').first()).toBeVisible();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Nonogram\n10 × 10\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.tile-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.tile-result')).toContainText('<');
    await expect(friend.locator('.tile-result')).not.toContainText('New best time!');
    await press(friend, 'New puzzle');
    await expect.poll(async () => (await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('an unfinished picture comes back after a reload and after the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await choose(page, 15);
  await drag(page, 0, 3);
  await page.evaluate(() => window.advanceTime?.(60_000));
  const { seed } = await state(page);
  const before = await marks(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ size: 15, seed, marks: before });
  expect((await state(page)).time).toBeGreaterThanOrEqual(6_000);

  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await square(page, 0).click();
  await choose(page, 15);
  expect(await state(page)).toMatchObject({ daily: null, seed, marks: before });
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ daily: null, seed, marks: before });
  // Another size leaves it alone, and so does a friend's picture.
  await choose(page, 5);
  await square(page, 0).click();
  const sent = { size: 15, seed: 5, time: 100, hints: 0 } as const;
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(sent));
  await expect.poll(async () => (await state(page)).seed).toBe(5);
  await square(page, 1).click();
  await page.goBack();
  await expect.poll(async () => (await state(page)).rival).toBeNull();
  expect((await state(page)).size).toBe(5);
  expect((await marks(page))[0]).toBe('1');
  await choose(page, 15);
  expect(await state(page)).toMatchObject({ rival: null, seed, marks: before });
  // A new puzzle gives the old one up.
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  expect(await marks(page)).toBe('0'.repeat(225));
});

test('the daily puzzle survives a reload and counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await press(page, 'Daily puzzle');
  const today = dailyPuzzleOf(dayNumber(NOON));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject({ size: 10, seed: today.seed });
  await press(page, 'Hint');
  await press(page, 'Do it');
  const before = await marks(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject({ mode: 'playing', marks: before, hints: 1 });
  await solve(page);
  await expect(page.locator('.tile-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Nonogram #1\n');

  // The finished picture is still there, and the next day brings a new, larger one.
  await page.reload();
  await ready(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  expect((await state(page)).streak).toBe(1);
  await page.clock.setFixedTime(new Date(2026, 11, 26, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).size).toBe(15);
  while ((await state(page)).mode === 'playing') await page.locator('.tile-bar .is-main').click();
  expect((await state(page)).streak).toBe(2);
  await page.clock.setFixedTime(new Date(2026, 11, 28, 9));
  expect((await state(page)).streak).toBe(0);
});

test('a friend’s link to today’s puzzle counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const today = dailyPuzzleOf(dayNumber(NOON));
  await open(page, '/webgames/nonogram' + challengeFragment({ ...today, time: 9_000, hints: 3 }));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.tile-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link opens a normal puzzle, and Back leaves a friend’s', async ({ page }) => {
  await open(page, '/webgames/nonogram#n=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', size: 5, rival: null });
  await page.goto('about:blank');
  await open(page);
  const sent = { size: 15, seed: 5, time: 100, hints: 0 } as const;
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(sent));
  await expect.poll(async () => (await state(page)).seed).toBe(5);
  await page.goBack();
  await expect.poll(async () => (await state(page)).rival).toBeNull();
  expect((await state(page)).size).toBe(5);
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  await square(page, 0).focus();
  // The clues can be reached too.
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('[data-place="1-0"]')).toBeFocused();
  await expect(page.locator('[data-place="1-0"]')).toHaveAttribute('aria-label', /^Row 1: \d/);
  await page.keyboard.press('ArrowRight');
  let at = 0;
  for (const [cell, colour] of (await pictureOf(page)).entries()) {
    if (!colour) continue;
    const down = Math.floor(cell / 5) - Math.floor(at / 5);
    const right = (cell % 5) - (at % 5);
    for (let n = 0; n < down; n++) await page.keyboard.press('ArrowDown');
    for (let n = 0; n < Math.abs(right); n++) {
      await page.keyboard.press(right > 0 ? 'ArrowRight' : 'ArrowLeft');
    }
    await expect(square(page, cell)).toBeFocused();
    await page.keyboard.press('Enter');
    at = cell;
  }
  expect((await state(page)).mode).toBe('solved');
});

test('two tabs with the same picture follow each other, with the longer time', async ({
  page,
  context,
}) => {
  await open(page);
  await choose(page, 10);
  await square(page, 0).click();
  const other = await context.newPage();
  await open(other);
  expect((await marks(other))[0]).toBe('1');
  await square(other, 1).click();
  await other.evaluate(() => window.advanceTime?.(90_000));
  await square(other, 2).click();
  await expect.poll(async () => (await marks(page)).slice(0, 3)).toBe('111');
  expect((await state(page)).time).toBeGreaterThanOrEqual(9_000);
  // Given up in one tab, it is not stored again when the other one closes.
  await press(other, 'New puzzle');
  const { seed } = await state(other);
  await square(other, 5).click();
  await page.close({ runBeforeUnload: true });
  await other.reload();
  await ready(other);
  expect((await state(other)).seed).toBe(seed);
});

test('thinking time on the daily puzzle counts when another one is opened', async ({ page }) => {
  await open(page);
  await press(page, 'Daily puzzle');
  await square(page, 0).click();
  await page.evaluate(() => window.advanceTime?.(300_000));
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).daily).toBeNull();
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).not.toBeNull();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('another tab never loses today’s finished puzzle', async ({ page, context }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await press(page, 'Daily puzzle');
  await press(page, 'Hint');
  const other = await context.newPage();
  await other.clock.install({ time: NOON });
  await open(other);
  await expect.poll(async () => (await state(other)).daily).toBe(1);
  await solve(other);
  const board = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).daily, KEY);
  const solved = await board();
  expect(solved.done).toBe(true);
  // The first tab follows, and stores nothing over it.
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await page.reload();
  expect(await board()).toEqual(solved);
});

test('large boards and the longest words fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['de', 'ta', 'ml', 'my', 'ar', 'el', 'hu', 'mg', 'bn', 'fuv']) {
    await open(page, `/webgames/${lang}/nonogram`);
    for (const [size, least] of [
      [10, 22],
      [20, 24],
    ]) {
      await choose(page, size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(
        320,
      );
      const box = (await square(page, 0).boundingBox())!;
      expect(Math.min(box.width, box.height), `${lang} ${size}`).toBeGreaterThanOrEqual(least);
      const clues = await page.locator('.tile-clue').evaluateAll((all) =>
        all
          .filter((clue) => {
            const [outer, first] = [clue, clue.firstElementChild!].map((one) =>
              one.getBoundingClientRect(),
            );
            return first.left < outer.left - 1 || first.top < outer.top - 1;
          })
          .map((clue) => clue.textContent),
      );
      expect(clues, `${lang} cut clues`).toEqual([]);
    }
    const cut = await page
      .locator('.tile-game button:not(.tile-square)')
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => button.scrollWidth > button.clientWidth + 1)
          .map((button) => button.textContent),
      );
    expect(cut, `${lang} cut labels`).toEqual([]);
  }
});

test('a 15 × 15 board fits a usual phone, so a finger can draw on it', async ({ page }) => {
  await open(page);
  await choose(page, 15);
  const stage = page.locator('.tile-stage');
  expect(await stage.evaluate((one) => one.scrollWidth <= one.clientWidth + 1)).toBe(true);
  expect((await square(page, 0).boundingBox())!.width).toBeGreaterThanOrEqual(20);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 20);
  const stage = page.locator('.tile-stage');
  const isWhole = () => stage.evaluate((one) => one.scrollWidth <= one.clientWidth + 1);
  expect(await isWhole()).toBe(true);
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  expect(await isWhole()).toBe(true);
  const box = (await square(page, 399).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
