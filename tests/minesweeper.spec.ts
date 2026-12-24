import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf } from '../src/apps/minesweeper/daily.ts';
import { challengeFragment } from '../src/apps/minesweeper/link.ts';
import { createPuzzle, type Setup } from '../src/apps/minesweeper/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const KEY = 'lumi.webgames.minesweeper.v1';
/** A Thursday, at noon on the player's clock. */
const NOON = new Date(2026, 11, 24, 12);

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/minesweeper'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = async (page: Page) => {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved|mine/);
};
const press = (page: Page, name: string) =>
  page.locator('.leaf-game').getByRole('button', { name, exact: true }).click();
const square = (page: Page, cell: number) => page.locator(`[data-square="${cell}"]`);

/** Where the mines are, worked out from what the page itself says about its board. */
async function minesOf(page: Page) {
  const { size, level, seed } = await state(page);
  return createPuzzle({ size, level } as Setup, seed).isMine;
}
const findClosed = async (page: Page, isMine: boolean) => {
  const mines = await minesOf(page);
  const { squares } = await state(page);
  return mines.findIndex((mine, cell) => mine === isMine && squares[cell] === '0');
};

/** Tap every closed square without a mine. */
async function solve(page: Page) {
  for (let cell = await findClosed(page, false); cell >= 0; cell = await findClosed(page, false)) {
    await square(page, cell).click();
  }
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
}

async function openDaily(page: Page) {
  await press(page, 'Daily board');
  await expect.poll(async () => (await state(page)).daily).not.toBeNull();
  await ready(page);
}

async function choose(page: Page, size: string) {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await expect.poll(async () => (await state(page)).size).toBe(size);
  await ready(page);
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

test('a right click, the F key and the Flag tool put flags, and a flag is safe from taps', async ({
  page,
}) => {
  await open(page);
  const mine = await findClosed(page, true);
  await square(page, mine).click({ button: 'right' });
  expect((await state(page)).squares[mine]).toBe('2');
  await square(page, mine).click();
  expect(await state(page)).toMatchObject({ mode: 'playing', mistakes: 0 });
  await square(page, mine).press('f');
  expect((await state(page)).squares[mine]).toBe('0');
  await press(page, 'Flag');
  await square(page, mine).click();
  expect((await state(page)).squares[mine]).toBe('2');
  await expect(page.locator('.leaf-left')).toHaveAttribute('aria-label', 'Mines left: 9');
  await square(page, mine).click();
  await press(page, 'Open');
  expect((await state(page)).squares[mine]).toBe('0');
});

test('a hold puts one flag, and a finger that scrolls does nothing', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await open(page);
    const mine = await findClosed(page, true);
    const box = (await square(page, mine).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    const touch = await context.newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    await send('touchStart', { x, y });
    await expect.poll(async () => (await state(page)).squares[mine]).toBe('2');
    await send('touchEnd');
    await page.waitForTimeout(100);
    expect(await state(page)).toMatchObject({ mode: 'playing', mistakes: 0 });
    expect((await state(page)).squares[mine]).toBe('2');

    const { squares } = await state(page);
    await send('touchStart', { x, y });
    await send('touchMove', { x, y: y - 60 });
    await page.waitForTimeout(500);
    await send('touchEnd');
    expect((await state(page)).squares).toBe(squares);
    // A finger that slips off the hold opens nothing. The scroll has moved the page, so look again.
    const safe = await findClosed(page, false);
    const moved = (await square(page, safe).boundingBox())!;
    const [left, top] = [moved.x + moved.width / 2, moved.y + moved.height / 2];
    await send('touchStart', { x: left, y: top });
    await send('touchMove', { x: left + 12, y: top });
    await send('touchEnd');
    await page.waitForTimeout(150);
    expect((await state(page)).squares).toBe(squares);
    // A second finger does not end the hold of the first one.
    const first = { x: left, y: top, id: 0 };
    const second = { x: left > 180 ? left - 120 : left + 120, y: top, id: 1 };
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [first, second] });
    await expect.poll(async () => (await state(page)).squares[safe]).toBe('2');
    await send('touchEnd');
    await page.waitForTimeout(150);
    expect((await state(page)).squares[safe]).toBe('2');
    await square(page, safe).press('f');
    // The next tap counts again.
    await square(page, safe).tap();
    expect((await state(page)).squares[safe]).toBe('1');
  } finally {
    await context.close();
  }
});

test('a number with all its flags opens the squares around it', async ({ page }) => {
  await open(page);
  const { squares } = await state(page);
  const { numbers, isMine } = createPuzzle({ size: '9x9', level: 'easy' }, (await state(page)).seed);
  const around = (cell: number) =>
    [-10, -9, -8, -1, 1, 8, 9, 10]
      .map((step) => cell + step)
      .filter((other) => other >= 0 && other < 81 && Math.abs((other % 9) - (cell % 9)) <= 1);
  const at = numbers.findIndex(
    (number, cell) =>
      number > 0 &&
      squares[cell] === '1' &&
      around(cell).some((other) => squares[other] === '0' && !isMine[other]),
  );
  await square(page, at).click();
  expect((await state(page)).squares).toBe(squares);
  for (const mine of around(at).filter((cell) => isMine[cell])) {
    await square(page, mine).click({ button: 'right' });
  }
  await square(page, at).click();
  const after = await state(page);
  expect(around(at).filter((cell) => after.squares[cell] === '0')).toEqual([]);
  expect(after.mode).not.toBe('mine');
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  const { squares } = await state(page);
  const button = page.locator('.leaf-button.is-main');
  const top = (await button.boundingBox())!.y;
  await press(page, 'Hint');
  const first = await state(page);
  expect(first).toMatchObject({ squares, hints: 1 });
  await expect(page.locator('.leaf-news')).toContainText(/number|mines/);
  await expect(page.locator('.leaf-news')).toContainText(/Row \d, Column \d.*: (safe|mine)/);
  await expect(page.locator('.leaf-square.is-hint')).toHaveCount(first.hint.cells.length);
  expect((await button.boundingBox())!.y).toBe(top);
  await press(page, 'Do it');
  const second = await state(page);
  expect(second.hint).toBeNull();
  expect(second.squares).not.toBe(squares);

  // A wrong flag comes before everything else.
  const safe = await findClosed(page, false);
  await square(page, safe).click({ button: 'right' });
  await press(page, 'Hint');
  expect((await state(page)).hint).toEqual({ reason: 'wrong', isSafe: true, cells: [safe] });
  await expect(page.locator('.leaf-news')).toContainText('This flag is wrong.');
});

test('a mine is explained, and the player goes back and clears the board', async ({ page }) => {
  await open(page);
  const mine = await findClosed(page, true);
  await square(page, mine).click();
  const hit = await state(page);
  expect(hit).toMatchObject({ mode: 'mine', hit: mine, mistakes: 1 });
  expect(hit.lesson.cells.length).toBeGreaterThan(0);
  await expect(page.locator('.leaf-news')).toContainText('That was a mine.');
  await expect(square(page, mine)).toHaveAttribute('aria-label', /: mine$/);

  // Nothing else can be opened, and the clock stands still.
  await square(page, await findClosed(page, false)).click();
  await page.evaluate(() => window.advanceTime?.(60_000));
  expect(await state(page)).toMatchObject({ mode: 'mine', squares: hit.squares });
  expect((await state(page)).time).toBeLessThan(6_000);

  await press(page, 'Go back');
  expect(await state(page)).toMatchObject({ mode: 'playing', hit: null, mistakes: 1 });
  expect((await state(page)).squares[mine]).toBe('2');
  await solve(page);
  await expect(page.locator('.leaf-result')).toContainText('Mistakes: 1');
  await expect(page.locator('.leaf-result')).not.toContainText('New best time!');
});

test('a cleared board keeps its time, and a link sends the same board to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, '9x16');
  await square(page, await findClosed(page, false)).click();
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.leaf-result')).toBeFocused();
  await expect(page.locator('.leaf-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved.best['9x16-easy']).toBe(time);

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Minesweeper\n9 × 16, Easy\nTime: 1:\d\d\nHints used: 0\nMistakes: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.leaf-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.leaf-result')).toContainText('<');
    await expect(friend.locator('.leaf-result')).not.toContainText('New best time!');
    await press(friend, 'New board');
    await expect.poll(async () => (await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('the daily board survives a reload with its mistakes and counts a run of days', async ({
  page,
}) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await openDaily(page);
  const today = dailyPuzzleOf(dayNumber(NOON));
  expect(await state(page)).toMatchObject({ daily: 1, size: '9x16', level: 'medium', seed: today.seed });
  await press(page, 'Hint');
  await press(page, 'Do it');
  await square(page, await findClosed(page, true)).click();
  const { squares } = await state(page);
  // Leaving the page does not take the mistake back.
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await ready(page);
  expect(await state(page)).toMatchObject({ mode: 'playing', squares, hints: 1, mistakes: 1 });
  await solve(page);
  await expect(page.locator('.leaf-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Minesweeper #1\n');

  // The cleared board is still there after a reload, and the next day brings a new one.
  await page.reload();
  await ready(page);
  await openDaily(page);
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 1 });
  await page.clock.setFixedTime(new Date(2026, 11, 25, 0, 5));
  await press(page, 'Daily board');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  await ready(page);
  await solve(page);
  expect((await state(page)).streak).toBe(2);
  await page.clock.setFixedTime(new Date(2026, 11, 27, 9));
  expect((await state(page)).streak).toBe(0);
});

test('a friend’s link to today’s board counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const today = dailyPuzzleOf(dayNumber(NOON));
  const link = challengeFragment({ ...today, time: 9_000, hints: 3, mistakes: 2 });
  await open(page, '/webgames/minesweeper' + link);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await ready(page);
  await expect(page.locator('.leaf-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link opens a normal board, and Back leaves a friend’s board', async ({ page }) => {
  await open(page, '/webgames/minesweeper#m=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', size: '9x9', level: 'easy', rival: null });
  await page.goto('about:blank');
  await open(page);
  const sent = { size: '16x16', level: 'easy', seed: 5, time: 100, hints: 0, mistakes: 0 } as const;
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(sent));
  await expect.poll(async () => (await state(page)).seed).toBe(5);
  await ready(page);
  await page.goBack();
  await expect.poll(async () => (await state(page)).rival).toBeNull();
  await ready(page);
  expect((await state(page)).size).toBe('9x9');
});

test('a board can be cleared with the keyboard alone', async ({ page }) => {
  await open(page);
  await square(page, 0).focus();
  let at = 0;
  for (let cell = await findClosed(page, false); cell >= 0; cell = await findClosed(page, false)) {
    const down = Math.floor(cell / 9) - Math.floor(at / 9);
    const right = (cell % 9) - (at % 9);
    for (let n = 0; n < Math.abs(down); n++)
      await page.keyboard.press(down > 0 ? 'ArrowDown' : 'ArrowUp');
    for (let n = 0; n < Math.abs(right); n++)
      await page.keyboard.press(right > 0 ? 'ArrowRight' : 'ArrowLeft');
    await expect(square(page, cell)).toBeFocused();
    await page.keyboard.press('Enter');
    at = cell;
  }
  expect((await state(page)).mode).toBe('solved');
});

test('the tallest board lies on its side on a wide screen, also for the arrow keys', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, '16x30');
  const lawn = (await page.locator('.leaf-lawn').boundingBox())!;
  expect(lawn.width).toBeGreaterThan(lawn.height);
  await square(page, 0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(square(page, 16)).toBeFocused();
  await expect(square(page, 16)).toHaveAttribute('aria-label', /^Row 1, Column 2: /);
  await page.keyboard.press('ArrowDown');
  await expect(square(page, 17)).toBeFocused();
});

test('the tools stay in reach while a tall board is scrolled on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await choose(page, '16x30');
  await page.locator('.leaf-top').evaluate((top) => top.scrollIntoView({ block: 'start' }));
  const bar = (await page.locator('.leaf-bar').boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(641);
  // A hint outside the screen is brought into view, above the tools.
  for (let turn = 0; turn < 12; turn++) {
    await page.locator('.leaf-button.is-main').click();
    const { hint } = await state(page);
    if (!hint) continue;
    const box = (await square(page, hint.cells[0]).boundingBox())!;
    const now = (await page.locator('.leaf-bar').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(now.y + 1);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
  }
});

test('large boards and the longest words fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['de', 'ta', 'ml', 'my', 'ar', 'el', 'hu', 'mg']) {
    await open(page, `/webgames/${lang}/minesweeper`);
    await choose(page, '16x16');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(
      320,
    );
    const box = (await square(page, 0).boundingBox())!;
    expect(Math.min(box.width, box.height), lang).toBeGreaterThanOrEqual(28);
    const cut = await page
      .locator('.leaf-game button:not(.leaf-square)')
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => button.scrollWidth > button.clientWidth + 1)
          .map((button) => button.textContent),
      );
    expect(cut, `${lang} cut labels`).toEqual([]);
  }
});

test('another tab never loses today’s cleared board', async ({ page, context }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await openDaily(page);
  await press(page, 'Hint');
  const other = await context.newPage();
  await other.clock.install({ time: NOON });
  await open(other);
  await expect.poll(async () => (await state(other)).daily).toBe(1);
  await ready(other);
  await solve(other);
  const board = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).board, KEY);
  const solved = await board();
  expect(solved.done).toBe(true);
  // The first tab follows, and stores nothing over it.
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await page.reload();
  expect(await board()).toEqual(solved);
});

test('a mistake in one tab also counts in the other', async ({ page, context }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await openDaily(page);
  const other = await context.newPage();
  await other.clock.install({ time: NOON });
  await open(other);
  await openDaily(other);
  await square(other, await findClosed(other, true)).click();
  await expect.poll(async () => (await state(page)).mistakes).toBe(1);
  await solve(page);
  await expect(page.locator('.leaf-result')).toContainText('Mistakes: 1');
});

test('the open area of a wide board is on the screen of a phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await choose(page, '16x30');
  for (let turn = 0; turn < 8; turn++) {
    const { seed, size, level } = await state(page);
    const { start } = createPuzzle({ size, level } as Setup, seed);
    const box = (await square(page, start).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    await press(page, 'New board');
    await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
    await ready(page);
  }
});
