import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/star-battle/puzzle.ts';
import { createPuzzle, kindOf, ruledOut, type Puzzle } from '../src/apps/star-battle/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const KEY = 'lumi.webgames.star-battle.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2026, 11, 25, 12);
const EVERY_HINT = 200;

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/star-battle'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.quilt-game').getByRole('button', { name, exact: true }).click();
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const marks = async (page: Page): Promise<string> => (await state(page)).marks;

async function puzzleOf(page: Page): Promise<Puzzle> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed);
}

async function choose(page: Page, size: number, level: 'easy' | 'hard') {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(size, level));
}

const middle = async (page: Page, index: number) => {
  const box = (await cell(page, index).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Tap every missing star into place. */
async function solve(page: Page) {
  const { solution } = await puzzleOf(page);
  for (const star of solution) {
    while ((await marks(page))[star] !== '2') await cell(page, star).click();
  }
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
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

test('a tap crosses out, a second one puts a star, and its crosses come by themselves', async ({
  page,
}) => {
  await open(page);
  await cell(page, 14).click();
  expect((await marks(page))[14]).toBe('1');
  await expect(cell(page, 14)).toHaveAttribute('aria-label', /^Row 3, Column 3\. Area \d\. Cross$/);
  await cell(page, 14).click();
  expect(await marks(page)).toBe('2'.padStart(15, '0').padEnd(36, '0'));
  await expect(page.locator('.quilt-said')).toHaveText('Row 3, Column 3. Star');
  await expect(page.locator('.quilt-count')).toContainText('1/6');
  // The whole row, the whole column, the area and the corners: only shown, not stored.
  const puzzle = await puzzleOf(page);
  const out = ruledOut(puzzle, [...(await marks(page))].map(Number));
  await expect(page.locator('.quilt-cell.is-out')).toHaveCount(out.size);
  // A star that touches is allowed, but the game says so.
  await cell(page, 21).click();
  expect((await marks(page))[21]).toBe('2');
  await expect(page.locator('.quilt-cell.is-clash')).toHaveCount(2);
  await expect(page.locator('.quilt-news')).toContainText('Too many stars, or two that touch.');
  await press(page, 'Undo');
  await cell(page, 14).click();
  await expect(page.locator('.quilt-cell.is-out')).toHaveCount(0);
  expect(await marks(page)).toBe('0'.repeat(36));
});

test('one stroke crosses out several cells, wipes them away, and is one step back', async ({ page }) => {
  await open(page);
  const stroke = async (from: number, to: number) => {
    const [start, end] = [await middle(page, from), await middle(page, to)];
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 2 });
    await page.mouse.up();
  };
  // Two steps over four cells: the cells between are not skipped.
  await stroke(6, 10);
  expect(await marks(page)).toBe('000000111110'.padEnd(36, '0'));
  await stroke(7, 8);
  expect(await marks(page)).toBe('000000100110'.padEnd(36, '0'));
  await press(page, 'Undo');
  await press(page, 'Undo');
  expect(await marks(page)).toBe('0'.repeat(36));
  // A finger that wobbles over an edge still taps the cell where it came down.
  const box = (await cell(page, 14).boundingBox())!;
  await page.mouse.move(box.x + box.width - 3, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 4, box.y + 20, { steps: 3 });
  await page.mouse.up();
  expect(await marks(page)).toBe('1'.padStart(15, '0').padEnd(36, '0'));
  await press(page, 'Undo');
  // A stroke that starts on a star changes nothing, and never covers one.
  await cell(page, 14).click();
  await cell(page, 14).click();
  await stroke(14, 32);
  await stroke(30, 35);
  expect(await marks(page)).toBe(
    '2'.padStart(15, '0').padEnd(30, '0') + (await crossed(page, [30, 31, 32, 33, 34, 35])),
  );
});

/** What a stroke over these cells leaves with the star on cell 14. */
async function crossed(page: Page, cells: readonly number[]) {
  const puzzle = await puzzleOf(page);
  const out = ruledOut(
    puzzle,
    puzzle.areas.map((_, index) => (index === 14 ? 2 : 0)),
  );
  return cells.map((index) => (out.has(index) ? '0' : '1')).join('');
}

test('a finger draws on the quilt and moves the page beside it', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 640 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await open(page);
    await page.locator('.quilt-board').scrollIntoViewIfNeeded();
    const touch = await context.newCDPSession(page);
    const swipe = async (start: { x: number; y: number }, down: number) => {
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', step = 0) =>
        touch.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: type === 'touchEnd' ? [] : [{ x: start.x, y: start.y + (down * step) / 6 }],
        });
      await send('touchStart');
      for (let step = 1; step <= 6; step++) await send('touchMove', step);
      await send('touchEnd');
    };
    const top = await middle(page, 2);
    const side = (await middle(page, 8)).y - top.y;
    const scrolled = await page.evaluate(() => window.scrollY);
    await swipe(top, side * 2);
    await expect.poll(async () => await marks(page)).toBe('001000001000001'.padEnd(36, '0'));
    expect(await page.evaluate(() => window.scrollY)).toBe(scrolled);
    const news = (await page.locator('.quilt-choices').first().boundingBox())!;
    await swipe({ x: 160, y: Math.min(600, news.y + 20) }, -160);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled + 40);
  } finally {
    await context.close();
  }
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 8, 'hard');
  const heightOf = async () => (await page.locator('.quilt-bar').boundingBox())!.height;
  const height = await heightOf();
  await press(page, 'Hint');
  const first = await state(page);
  expect(first).toMatchObject({ marks: '0'.repeat(64), hints: 1 });
  await expect(page.locator('.quilt-news')).toContainText(
    /Row \d, Column \d.*(Star|Cross)\. Hint: Row \d/,
  );
  await expect(page.locator('.quilt-cell.is-hint')).toHaveCount(first.hint.adds.length);
  await expect(page.locator('.quilt-cell.is-because')).toHaveCount(first.hint.cells.length);
  expect(await heightOf()).toBe(height);
  await press(page, 'Do it');
  const second = await state(page);
  expect(second.hint).toBeNull();
  for (const one of first.hint.adds) expect(second.marks[one]).toBe(first.hint.isStar ? '2' : '1');

  // A wrong star comes before everything else, and the hint takes it away.
  const { solution } = await puzzleOf(page);
  const wrong = [...second.marks].findIndex((mark, at) => mark === '0' && !solution.includes(at));
  while ((await marks(page))[wrong] !== '2') await cell(page, wrong).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', adds: [wrong] });
  await expect(page.locator('.quilt-news')).toContainText('This mark is wrong.');
  await expect(page.locator('.quilt-cell.is-wrong')).toHaveCount(1);
  await press(page, 'Do it');
  expect(await marks(page)).toBe(second.marks);
});

test('two stars in each row on the large board can be solved with hints alone', async ({ page }) => {
  await open(page);
  await choose(page, 10, 'hard');
  await expect(page.locator('.quilt-count')).toContainText('0/20');
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    await page.locator('.quilt-bar .is-main').click();
  }
  expect((await state(page)).mode).toBe('solved');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Star Battle\n10 × 10 ★★ · Hard\n');
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 6, 'hard');
  await cell(page, 0).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.quilt-result')).toBeFocused();
  await expect(page.locator('.quilt-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });
  expect(saved.free[kindOf(6, 'hard')]).toBeUndefined();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Star Battle\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.quilt-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.quilt-result')).toContainText('<');
    await expect(friend.locator('.quilt-result')).not.toContainText('New best time!');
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

test('an unfinished puzzle comes back after a reload, the daily one and a friend’s', async ({
  page,
}) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await choose(page, 10, 'hard');
  await press(page, 'Hint');
  await press(page, 'Do it');
  await page.evaluate(() => window.advanceTime?.(60_000));
  const { seed, kind } = await state(page);
  const before = await marks(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ kind, seed, marks: before, hints: 1 });
  expect((await state(page)).time).toBeGreaterThanOrEqual(6_000);

  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await cell(page, 0).click();
  await press(page, 'New puzzle');
  // The player's own puzzle is still there.
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
  expect(await state(page)).toMatchObject({ daily: null, marks: before });

  const sent = { kind: 2, seed: 5, time: 100, hints: 0 };
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).seed).toBe(5);
  await press(page, 'Hint');
  await press(page, 'Do it');
  const theirs = await marks(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ seed: 5, marks: theirs, rival: { time: 100 } });
  await page.goBack();
  await expect.poll(async () => (await state(page)).rival).toBeNull();
  await choose(page, 10, 'hard');
  expect(await state(page)).toMatchObject({ seed, marks: before });
  // A new puzzle gives the old one up.
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  expect(await marks(page)).toMatch(/^0+$/);
});

test('the daily puzzle survives a reload and counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  const today = dailyPuzzleOf(dayNumber(NOON));
  expect(await state(page)).toMatchObject(today);
  await press(page, 'Hint');
  await press(page, 'Do it');
  const before = await marks(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject({ mode: 'playing', marks: before, hints: 1 });
  await solve(page);
  await expect(page.locator('.quilt-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Star Battle #1\n8 × 8 · Easy\n');

  // The finished one is still there, and the next day brings a new, hard one.
  await page.reload();
  await ready(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await page.clock.setFixedTime(new Date(2026, 11, 26, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).kind).toBe(kindOf(8, 'hard'));
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    await page.locator('.quilt-bar .is-main').click();
  }
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 2 });
  await page.clock.setFixedTime(new Date(2026, 11, 28, 9));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(4);
  expect((await state(page)).streak).toBe(0);
});

test('a friend’s link to today’s puzzle counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const sent = { ...dailyPuzzleOf(dayNumber(NOON)), time: 9_000, hints: 3 };
  await open(page, '/webgames/star-battle' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.quilt-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/star-battle#b=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [
      KEY,
      JSON.stringify({
        kind: 0,
        last: 'free',
        free: {
          0: { kind: 0, seed: 1, marks: '7'.repeat(36), time: 5, hints: 0, rival: null },
        },
      }),
    ],
  );
  await open(page);
  expect(await marks(page)).toBe('0'.repeat(36));
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { solution, size } = await puzzleOf(page);
  await cell(page, 0).focus();
  await page.keyboard.press('Enter');
  expect((await marks(page))[0]).toBe('1');
  await page.keyboard.press('Backspace');
  expect((await marks(page))[0]).toBe('0');
  await page.keyboard.press('x');
  expect((await marks(page))[0]).toBe('1');
  let at = 0;
  for (const star of solution) {
    const [row, column] = [Math.floor(at / size), at % size];
    const [goalRow, goalColumn] = [Math.floor(star / size), star % size];
    for (let y = row; y < goalRow; y++) await page.keyboard.press('ArrowDown');
    for (let x = column; x < goalColumn; x++) await page.keyboard.press('ArrowRight');
    for (let x = column; x > goalColumn; x--) await page.keyboard.press('ArrowLeft');
    await expect(cell(page, star)).toBeFocused();
    await page.keyboard.press('s');
    at = star;
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.quilt-result')).toBeFocused();
});

test('two tabs with the same puzzle follow each other, with the longer time', async ({
  page,
  context,
}) => {
  await open(page);
  await choose(page, 8, 'easy');
  await press(page, 'Hint');
  await press(page, 'Do it');
  const other = await context.newPage();
  await open(other);
  expect(await marks(other)).toBe(await marks(page));
  await press(other, 'Hint');
  await other.evaluate(() => window.advanceTime?.(90_000));
  await press(other, 'Do it');
  const after = await marks(other);
  await expect.poll(() => marks(page)).toBe(after);
  expect((await state(page)).time).toBeGreaterThanOrEqual(9_000);
  // Given up in one tab, it is not stored again when the other one closes.
  await press(other, 'New puzzle');
  const { seed } = await state(other);
  await press(other, 'Hint');
  await page.close({ runBeforeUnload: true });
  await other.reload();
  await ready(other);
  expect((await state(other)).seed).toBe(seed);
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    // Every language starts afresh, or the hints would finish the same puzzle.
    await page.addInitScript(() => localStorage.clear());
    for (const { id } of locales.filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}star-battle`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.quilt-game');
        const main = () => find<HTMLButtonElement>('.quilt-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="10"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.quilt-cell').getBoundingClientRect().width < 30) problems.push('small cells');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.quilt-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.quilt-cell.is-hint')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 170) problems.push(`${spacing}: the bar is ${before} px high`);
          for (const button of game.querySelectorAll('button')) {
            if (button.scrollWidth > button.clientWidth + 1) {
              problems.push(`${spacing}: ${button.textContent} is cut`);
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

test('New puzzle in an old tab does not lose the one that another tab has begun', async ({
  page,
  context,
}) => {
  await open(page);
  await choose(page, 8, 'easy');
  await press(page, 'Hint');
  const other = await context.newPage();
  await open(other);
  await press(other, 'New puzzle');
  await press(other, 'Hint');
  const { seed } = await state(other);
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
});

test('a hidden tab that follows another one does not count time', async ({ page, context }) => {
  await open(page);
  await choose(page, 8, 'easy');
  await press(page, 'Hint');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const other = await context.newPage();
  await open(other);
  await press(other, 'Hint');
  await other.evaluate(() => window.advanceTime?.(60_000));
  await other.locator('.quilt-bar .is-main').click();
  await expect.poll(async () => (await state(page)).time).toBeGreaterThanOrEqual(6_000);
  const { time } = await state(page);
  await page.waitForTimeout(700);
  expect((await state(page)).time).toBe(time);
});

test('a link to today’s puzzle keeps the time already spent on it', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await press(page, 'Daily puzzle');
  await press(page, 'Hint');
  await page.evaluate(() => window.advanceTime?.(300_000));
  const sent = { ...dailyPuzzleOf(dayNumber(NOON)), time: 9_000, hints: 3 };
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(LINK_PREFIX, sent));
  await expect(page.locator('.quilt-rival')).toBeVisible();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 10, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.quilt-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
