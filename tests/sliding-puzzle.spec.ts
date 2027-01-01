import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/sliding-puzzle/puzzle.ts';
import { createPuzzle, fewestMoves, hintFor, kindOf } from '../src/apps/sliding-puzzle/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/sliding-puzzle';
const KEY = 'lumi.webgames.sliding-puzzle.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 1, 12);

async function open(page: Page, path = PATH) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.plate-game').getByRole('button', { name, exact: true }).click();
const plate = (page: Page, tile: number) => page.locator(`[data-tile="${tile}"]`);

/** A link to one certain puzzle. */
const linkTo = (size: number, seed: number) =>
  PATH + challengeFragment(LINK_PREFIX, { kind: kindOf(size), seed, time: 9_000, hints: 0 });

async function choose(page: Page, size: number) {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await expect.poll(async () => (await state(page)).size).toBe(size);
}

/** Press the tiles that the rules say, by hand and without the Hint button. */
async function solve(page: Page) {
  for (;;) {
    const { size, tiles, mode } = await state(page);
    if (mode === 'solved') return;
    for (const cell of hintFor({ size }, { tiles })!.path) {
      const tile = page.locator(`[data-tile="${(await state(page)).tiles[cell]}"]`);
      await tile.dispatchEvent('pointerdown', { button: 0 });
      await tile.dispatchEvent('pointerup', { button: 0 });
    }
  }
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

test('a tap slides the whole row once, and another tile does nothing', async ({ page }) => {
  await open(page);
  const { tiles, size } = await state(page);
  expect(size).toBe(4);
  // The gap starts in the last cell, so the whole last row can move.
  await plate(page, tiles[12]).click();
  let now = await state(page);
  expect(now.tiles.slice(12)).toEqual([0, tiles[12], tiles[13], tiles[14]]);
  expect(now.moves).toBe(3);
  await expect(page.locator('.plate-count')).toHaveText('Moves: 3');
  await expect(plate(page, tiles[12])).toHaveAttribute('aria-label', `${tiles[12]}. Row 4, Column 2`);
  await expect(page.locator('.plate-said')).toContainText(`${tiles[14]}: Row 4, Column 4.`);
  await expect(page.locator('.plate-board')).toHaveAttribute('aria-label', /Empty: Row 4, Column 1$/);
  await plate(page, tiles[5]).click();
  expect(await state(page)).toMatchObject({ tiles: now.tiles, moves: 3 });
  // The same way back.
  await plate(page, tiles[14]).click();
  now = await state(page);
  expect(now).toMatchObject({ tiles, moves: 6 });
});

test('the keyboard moves tiles into the gap and plays a round', async ({ page }) => {
  await open(page, linkTo(3, 1));
  const { tiles } = await state(page);
  await page.locator('.plate-board').focus();
  // The gap is in the last corner: nothing stands below it or to its right.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  expect((await state(page)).moves).toBe(0);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  expect(await state(page)).toMatchObject({ tiles, moves: 4 });
  const keys: Record<number, string> = {
    1: 'ArrowLeft',
    [-1]: 'ArrowRight',
    3: 'ArrowUp',
    [-3]: 'ArrowDown',
  };
  while ((await state(page)).mode === 'playing') {
    const now = await state(page);
    let gap = now.tiles.indexOf(0);
    for (const cell of hintFor({ size: 3 }, now)!.path) {
      await page.keyboard.press(keys[cell - gap]);
      gap = cell;
    }
  }
  await expect(page.locator('.plate-result')).toBeFocused();
});

test('Enter on a tile slides it once', async ({ page }) => {
  await open(page);
  const { tiles } = await state(page);
  await plate(page, tiles[14]).focus();
  await page.keyboard.press('Enter');
  expect((await state(page)).moves).toBe(1);
});

test('a hint marks the next tiles, then moves them one by one', async ({ page }) => {
  await open(page, linkTo(4, 1));
  const before = await state(page);
  const height = async () => (await page.locator('.plate-bar').boundingBox())!.height;
  const bar = await height();
  await expect(page.locator('.plate-news')).toHaveText('Tap a tile in line with the gap to slide it.');
  await press(page, 'Hint');
  const { hint, tiles } = await state(page);
  expect(tiles).toEqual(before.tiles);
  await expect(page.locator('.plate.is-hint')).toHaveCount(hint.tiles.length);
  await expect(page.locator('.plate-goal')).toHaveCount(hint.goals.length);
  await expect(page.locator('.plate-news')).toContainText('The marked tile comes next.');
  await expect(page.locator('.plate-news')).toContainText('1: Row 1, Column 1.');
  expect(await height()).toBe(bar);
  await press(page, 'Do it');
  // It is on its way, and then it is there.
  expect((await state(page)).moving).toBeGreaterThan(0);
  await expect.poll(async () => (await state(page)).moving).toBe(0);
  const after = await state(page);
  expect(after.tiles[0]).toBe(1);
  expect(after).toMatchObject({ moves: hint.path.length, hints: 1, hint: null });
  await expect(plate(page, 1)).toHaveClass(/is-home/);
  await expect(page.locator('.plate-said')).toHaveText('1: Row 1, Column 1.');

  // A second press brings the tiles home at once.
  await press(page, 'Hint');
  const next = (await state(page)).hint;
  await press(page, 'Do it');
  await press(page, 'Do it');
  expect(await state(page)).toMatchObject({ moving: 0, moves: hint.path.length + next.path.length });
});

test('a tap on the board and a new puzzle stop a hint that is moving tiles', async ({ page }) => {
  await open(page, linkTo(5, 3));
  await press(page, 'Hint');
  await press(page, 'Do it');
  await page.locator('.plate.is-free').first().click();
  const { moves, moving } = await state(page);
  expect(moving).toBe(0);
  await page.waitForTimeout(400);
  expect((await state(page)).moves).toBe(moves);
  await press(page, 'Hint');
  await press(page, 'Do it');
  await choose(page, 3);
  await page.waitForTimeout(400);
  expect(await state(page)).toMatchObject({ moves: 0, moving: 0 });
});

test('a hint stops when another tab changes the puzzle', async ({ page, context }) => {
  await open(page);
  await page.locator('.plate.is-free').first().click();
  const other = await context.newPage();
  await open(other);
  const shared = await state(page);
  expect((await state(other)).marks).toBe(shared.marks);
  await press(page, 'Hint');
  await press(page, 'Do it');
  await other.evaluate(
    ([key, seed]) => {
      const saved = JSON.parse(localStorage.getItem(key as string)!);
      // The board as it was at first, one move on.
      saved.free[0] = { ...saved.free[0], seed, marks: '123456789abcde0f.1' };
      localStorage.setItem(key as string, JSON.stringify(saved));
    },
    [KEY, shared.seed] as const,
  );
  await expect.poll(async () => (await state(page)).marks).toBe('123456789abcde0f.1');
  await page.waitForTimeout(400);
  expect(await state(page)).toMatchObject({ marks: '123456789abcde0f.1', moving: 0 });
});

test('the finger that ends the puzzle presses nothing else', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    const { seed, start } = createPuzzle(0, 1);
    expect(start).toHaveLength(16);
    const board = { kind: 0, seed, marks: '123456789abcde0f.9', time: 5, hints: 0, rival: null };
    await page.addInitScript(
      ([key, text]) => localStorage.setItem(key, text),
      [KEY, JSON.stringify({ kind: 0, last: 'free', free: { 0: board } })],
    );
    await open(page);
    // In the middle, or the bar with the Hint button would lie over it.
    await plate(page, 15).evaluate((tile) => tile.scrollIntoView({ block: 'center' }));
    const box = (await plate(page, 15).boundingBox())!;
    const touch = await context.newCDPSession(page);
    const points = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
    await expect.poll(async () => (await state(page)).mode).toBe('solved');
    await page.waitForTimeout(150);
    await expect(page.locator('.plate-result')).not.toBeFocused();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('.plate-result')).toBeFocused();
    await page.waitForTimeout(400);
    await expect(page.locator('.plate-result')).toBeFocused();
    expect(await page.evaluate(() => window.copiedResult)).toBeUndefined();
  } finally {
    await context.close();
  }
});

test('without motion a hint is carried out at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, linkTo(4, 1));
  await press(page, 'Hint');
  const { hint } = await state(page);
  await press(page, 'Do it');
  expect(await state(page)).toMatchObject({ moves: hint.path.length, moving: 0 });
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 3);
  await page.keyboard.press('Tab');
  await page.locator('.plate.is-free').first().click();
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time, moves } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  const fewest = fewestMoves(3, createPuzzle(kindOf(3), seed).start)!;
  const result = page.locator('.plate-result');
  await expect(result).toBeFocused();
  await expect(result).toContainText('New best time!');
  await expect(result).toContainText(`Fewest possible moves: ${fewest}`);
  expect(moves).toBeGreaterThanOrEqual(fewest);
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(3)]: time } });
  // The finished board does not change any more.
  await plate(page, 8).click();
  expect((await state(page)).moves).toBe(moves);

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Sliding Number Puzzle\n3 × 3\nTime: 1:\d\d\nMoves: \d+\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.plate-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.plate-result')).toContainText('<');
    await expect(friend.locator('.plate-result')).not.toContainText('New best time!');
    // The puzzle in the link stays on the device.
    const secret = new URL(text.split('\n').at(-1)!).hash.slice(LINK_PREFIX.length);
    expect(requests.filter((request) => request.includes(secret))).toEqual([]);
    await press(friend, 'New puzzle');
    await expect.poll(async () => (await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('an unfinished puzzle of each size comes back after a reload', async ({ page }) => {
  await open(page);
  await choose(page, 5);
  await page.locator('.plate.is-free').first().click();
  await page.evaluate(() => window.advanceTime?.(60_000));
  const { seed, marks } = await state(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ size: 5, seed, marks });
  expect((await state(page)).time).toBeGreaterThanOrEqual(6_000);
  await choose(page, 3);
  await choose(page, 5);
  expect(await state(page)).toMatchObject({ seed, marks });
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  expect((await state(page)).moves).toBe(0);
});

test('the daily puzzle survives a reload and counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject(dailyPuzzleOf(dayNumber(NOON)));
  await press(page, 'Hint');
  await press(page, 'Do it');
  const { marks } = await state(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject({ mode: 'playing', marks, hints: 1 });
  await solve(page);
  await expect(page.locator('.plate-result')).toContainText('Days in a row: 1');
  await expect(page.locator('.plate-result')).not.toContainText('Fewest possible moves');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Sliding Number Puzzle #1\n4 × 4\n');

  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  while ((await state(page)).mode === 'playing') await page.locator('.plate-bar .is-main').click();
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 2 });
});

test('a friend’s link to today’s puzzle counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const sent = { ...dailyPuzzleOf(dayNumber(NOON)), time: 9_000, hints: 3 };
  await open(page, PATH + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.plate-rival')).toContainText('Friend: 1:30');
});

test('a damaged link and a board that cannot be solved open a normal puzzle', async ({ page }) => {
  await open(page, `${PATH}#s=v1.broken`);
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // 14 and 15 changed places: the famous board that nobody can finish.
  const board = { kind: 0, seed: 1, marks: '123456789abcdfe0.7', time: 5, hints: 0, rival: null };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [KEY, JSON.stringify({ kind: 0, last: 'free', free: { 0: board } })],
  );
  await open(page);
  const { kind, seed, tiles } = await state(page);
  expect(tiles).toEqual(createPuzzle(kind, seed).start);
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // Every language starts afresh, or the hints would finish the same puzzle.
    await page.addInitScript(() => localStorage.clear());
    for (const { id } of localesOf('sliding-puzzle').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}sliding-puzzle`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.plate-game');
        const main = () => find<HTMLButtonElement>('.plate-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="5"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.plate').getBoundingClientRect().width < 44) problems.push('small tiles');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.plate-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.plate.is-hint')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 200) problems.push(`${spacing}: the bar is ${before} px high`);
          for (const part of game.querySelectorAll('button, .plate > span, .plate-count')) {
            if (part.scrollWidth > part.clientWidth + 1) {
              problems.push(`${spacing}: ${part.textContent} is cut`);
            }
          }
          if (document.documentElement.scrollWidth > 320) problems.push(`${spacing}: too wide`);
          main().click();
          await drawn();
        }
        return problems;
      });
      expect.soft(found, id).toEqual([]);
    }
  });
}

for (const [width, height] of [
  [1440, 900],
  [1366, 768],
  [375, 812],
]) {
  test(`in full screen the whole board fits ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await choose(page, 5);
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
    await expect
      .poll(async () => {
        const board = (await page.locator('.plate-board').boundingBox())!;
        const bar = (await page.locator('.plate-bar').boundingBox())!;
        return board.y >= 0 && board.y + board.height <= bar.y + 1 && board.width <= width;
      })
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).fullScreen).toBe(false);
  });
}
