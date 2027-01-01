import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/jigsaw-sudoku/puzzle.ts';
import {
  createPuzzle,
  hintFor,
  kindOf,
  startMarks,
  write,
  type Puzzle,
} from '../src/apps/jigsaw-sudoku/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const KEY = 'lumi.webgames.jigsaw-sudoku.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 1, 12);
const EVERY_HINT = 200;

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/jigsaw-sudoku'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.shore-game').getByRole('button', { name, exact: true }).click();
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const key = (page: Page, digit: number) => page.locator(`[data-key="${digit}"]`);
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

/** Write what is missing with the keys below the board. */
async function solve(page: Page) {
  const { solution } = await puzzleOf(page);
  const now = await marks(page);
  for (const [at, digit] of solution.entries()) {
    if (now[at] === String(digit)) continue;
    await cell(page, at).click();
    await key(page, digit).click();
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

/** The cells without a given digit, in order. */
const openCells = (puzzle: Puzzle) => [...puzzle.givens.keys()].filter((at) => !puzzle.givens[at]);

test('a cell and a key write, the same key takes away, and given digits stay', async ({ page }) => {
  await open(page);
  await expect(page.locator('.shore-news')).toHaveText('Tap a cell, then a digit.');
  const start = await marks(page);
  const puzzle = await puzzleOf(page);
  const [at] = openCells(puzzle);
  // Without a cell a key does nothing.
  await key(page, 5).click();
  expect(await marks(page)).toBe(start);
  await cell(page, at).click();
  await key(page, 5).click();
  expect((await marks(page))[at]).toBe('5');
  await key(page, 3).click();
  expect((await marks(page))[at]).toBe('3');
  await key(page, 3).click();
  expect((await marks(page))[at]).toBe('0');
  await press(page, 'Undo');
  expect((await marks(page))[at]).toBe('3');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  for (let step = 0; step < 3; step++) await press(page, 'Undo');
  expect(await marks(page)).toBe(start);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );

  const given = puzzle.givens.findIndex(Boolean);
  await expect(cell(page, given)).toHaveAttribute('aria-label', /Area \d\. \d\. This digit is given$/);
  await cell(page, given).click();
  await key(page, (puzzle.givens[given] % 6) + 1).click();
  await expect(page.locator('.shore-said')).toContainText('This digit is given.');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  await press(page, 'Notes');
  await key(page, 1).click();
  expect(await marks(page)).toBe(start);
});

test('a digit that is there twice in an area is marked and read out', async ({ page }) => {
  await open(page);
  const puzzle = await puzzleOf(page);
  // An open cell and a given one in the same area, but not in the same row or column.
  const pair = openCells(puzzle)
    .flatMap((at) => [...puzzle.givens.keys()].map((given) => [at, given]))
    .find(
      ([at, given]) =>
        puzzle.givens[given] &&
        puzzle.areas[at] === puzzle.areas[given] &&
        at % 6 !== given % 6 &&
        Math.floor(at / 6) !== Math.floor(given / 6),
    )!;
  await cell(page, pair[0]).click();
  await key(page, puzzle.givens[pair[1]]).click();
  await expect(cell(page, pair[1])).toHaveClass(/is-clash/);
  await expect(cell(page, pair[0])).toHaveClass(/is-clash/);
  await expect(page.locator('.shore-said')).toContainText('This digit is there twice.');
  await expect(cell(page, pair[0])).toHaveAttribute('aria-label', /This digit is there twice$/);
});

test('the same digit is marked everywhere, and a digit that is used up has a dashed key', async ({
  page,
}) => {
  await open(page);
  const { solution, givens } = await puzzleOf(page);
  const digit = solution[givens.indexOf(0)];
  const all = [...solution.keys()].filter((at) => solution[at] === digit);
  for (const at of all.filter((one) => !givens[one])) {
    await expect(key(page, digit)).not.toHaveClass(/is-used/);
    await cell(page, at).click();
    await key(page, digit).click();
  }
  await expect(key(page, digit)).toHaveClass(/is-used/);
  await expect(page.locator('.shore-cell.is-same')).toHaveCount(6);
});

test('each size has its own number of pieces, cells and keys', async ({ page }) => {
  await open(page);
  for (const size of [9, 7, 6]) {
    await choose(page, size, 'easy');
    await expect(page.locator('.shore-pieces [data-tint]')).toHaveCount(size);
    await expect(page.locator('.shore-cell')).toHaveCount(size * size);
    await expect(page.locator('.shore-keys button')).toHaveCount(size + 1);
    // A cell that was chosen on a larger board is not chosen on this one.
    expect((await state(page)).chosen).toBeNull();
    await cell(page, size * size - 1).click();
    await expect(page.locator('.shore-cell.is-chosen')).toHaveCount(1);
  }
});

test('notes stay small, leave when their digit is written, and survive a reload', async ({ page }) => {
  await open(page);
  const puzzle = await puzzleOf(page);
  const free = openCells(puzzle);
  const [one, two] = free
    .flatMap((at) => free.map((other) => [at, other]))
    .find(([at, other]) => at < other && puzzle.areas[at] === puzzle.areas[other])!;
  const start = (await marks(page)).split('.')[0];
  await press(page, 'Notes');
  await cell(page, two).click();
  await key(page, 5).click();
  await key(page, 6).click();
  await expect(cell(page, two).locator('.shore-notes i')).toHaveText(['5', '6']);
  await expect(cell(page, two)).toHaveAttribute('aria-label', /Area \d\. Notes: 5 6$/);
  const before = await marks(page);
  expect(before.split('.')[0]).toBe(start);
  await page.reload();
  await ready(page);
  expect(await marks(page)).toBe(before);
  await cell(page, one).click();
  await key(page, 5).click();
  await expect(cell(page, two).locator('.shore-notes i')).toHaveText(['6']);
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  // A hard puzzle that needs both ways to compare groups.
  const seed = Array.from({ length: 200 }, (_, index) => index + 1).find((one) => {
    const puzzle = createPuzzle(kindOf(9, 'hard'), one);
    let now = startMarks(puzzle);
    const met = new Set<string>();
    for (let hint = hintFor(puzzle, now); hint; hint = hintFor(puzzle, now)) {
      met.add(hint.reason);
      now = write(puzzle, now, hint.cell, hint.digit);
    }
    return met.has('twin') && met.has('kept') && met.has('taken');
  })!;
  const sent = { kind: kindOf(9, 'hard'), seed, time: 100, hints: 0 };
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
  // The page may scroll to show the hint; the bar itself must keep its height.
  const heightOf = async () => (await page.locator('.shore-bar').boundingBox())!.height;
  const height = await heightOf();
  const says: Record<string, string> = {
    twin: 'so both have the same digit.',
    taken: 'After that, only this digit fits here.',
    kept: 'it fits only here.',
  };
  const reasons = new Set<string>();
  while (Object.keys(says).some((reason) => !reasons.has(reason))) {
    const before = await marks(page);
    await press(page, 'Hint');
    const { hint, marks: same } = await state(page);
    expect(same).toBe(before);
    await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
    await expect(cell(page, hint.cell)).toHaveAttribute(
      'aria-label',
      new RegExp(`Hint: ${hint.digit}$`),
    );
    expect(await heightOf()).toBe(height);
    if (says[hint.reason]) {
      await expect(page.locator('.shore-news')).toContainText(says[hint.reason]);
      if (hint.reason === 'twin') await expect(page.locator('.shore-cell.is-same')).toHaveCount(1);
      else await expect(page.locator('.shore-notes.is-hint')).not.toHaveCount(0);
    }
    reasons.add(hint.reason);
    await press(page, 'Do it');
    expect((await marks(page))[hint.cell]).toBe(String(hint.digit));
    expect((await state(page)).mode).toBe('playing');
  }
  await expect(page.locator('.shore-notes.is-hint')).toHaveCount(0);

  // Another cell can be looked at while a hint is open.
  await press(page, 'Hint');
  const { hint } = await state(page);
  await cell(page, hint.cell === 0 ? 1 : 0).click();
  await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
  await press(page, 'Do it');

  // A wrong digit comes before everything else, and the hint takes it away.
  const { solution } = await puzzleOf(page);
  const before = await marks(page);
  const at = [...before].indexOf('0');
  await cell(page, at).click();
  await key(page, (solution[at] % 9) + 1).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', cell: at });
  await expect(page.locator('.shore-news')).toHaveText('This digit is wrong.');
  await press(page, 'Do it');
  expect(await marks(page)).toBe(before);
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const puzzle = await puzzleOf(page);
  const [first] = openCells(puzzle);
  await cell(page, first).focus();
  // Shift and a digit is a note, and Backspace takes notes and digits away.
  await page.keyboard.press('Shift+Digit4');
  await expect(cell(page, first).locator('.shore-notes i')).toHaveText(['4']);
  await page.keyboard.press('Backspace');
  await expect(cell(page, first).locator('.shore-notes i')).toHaveCount(0);
  // The small board has no 7.
  await page.keyboard.press('7');
  expect((await marks(page))[first]).toBe('0');
  await cell(page, 0).focus();
  await page.keyboard.press('ArrowUp');

  // Along each row and back in the next one.
  for (let row = 0; row < 6; row++) {
    if (row) await page.keyboard.press('ArrowDown');
    for (let step = 0; step < 6; step++) {
      if (step) await page.keyboard.press(row % 2 ? 'ArrowLeft' : 'ArrowRight');
      const at = row * 6 + (row % 2 ? 5 - step : step);
      await expect(cell(page, at)).toBeFocused();
      if (!puzzle.givens[at]) await page.keyboard.press(String(puzzle.solution[at]));
    }
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.shore-result')).toBeFocused();
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 6, 'hard');
  await cell(page, openCells(await puzzleOf(page))[0]).click();
  await key(page, 1).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.shore-result')).toBeFocused();
  await expect(page.locator('.shore-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });
  expect(saved.free[kindOf(6, 'hard')]).toBeUndefined();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Jigsaw Sudoku\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.shore-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.shore-result')).toContainText('<');
    await expect(friend.locator('.shore-result')).not.toContainText('New best time!');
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

test('the best time that is stored is the time on the screen', async ({ page }) => {
  // A slow device: each look at the clock takes 7 ms, so two looks never show the same time.
  await page.addInitScript(() => {
    const now = performance.now.bind(performance);
    let looks = 0;
    performance.now = () => now() + 7 * looks++;
  });
  await open(page);
  await solve(page);
  const { kind, time } = await state(page);
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved.best[kind]).toBe(time);
});

test('an unfinished puzzle comes back after a reload, the daily one and a friend’s', async ({
  page,
}) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await choose(page, 9, 'hard');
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
  await cell(page, openCells(await puzzleOf(page))[0]).click();
  await key(page, 1).click();
  await press(page, 'New puzzle');
  // The player's own puzzle is still there.
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
  expect(await state(page)).toMatchObject({ daily: null, marks: before });

  const sent = { kind: 4, seed: 5, time: 100, hints: 0 };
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
  await choose(page, 9, 'hard');
  expect(await state(page)).toMatchObject({ seed, marks: before });
  // A new puzzle gives the old one up.
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  expect(await marks(page)).toBe((await puzzleOf(page)).givens.join(''));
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
  await expect(page.locator('.shore-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Jigsaw Sudoku #1\n9 × 9 · Easy\n');

  // The finished one is still there, and the next day brings a new, hard one.
  await page.reload();
  await ready(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).kind).toBe(kindOf(9, 'hard'));
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    await page.locator('.shore-bar .is-main').click();
  }
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 2 });
  await page.clock.setFixedTime(new Date(2027, 0, 4, 9));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(4);
  expect((await state(page)).streak).toBe(0);
});

test('a friend’s link to today’s puzzle counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const sent = { ...dailyPuzzleOf(dayNumber(NOON)), time: 9_000, hints: 3 };
  await open(page, '/webgames/jigsaw-sudoku' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.shore-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/jigsaw-sudoku#j=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many digits as there are cells, but notes that no key can write.
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [
      KEY,
      JSON.stringify({
        kind: 0,
        last: 'free',
        free: {
          0: {
            kind: 0,
            seed: 1,
            marks: `${'2'.repeat(36)}.${'zz'.repeat(36)}`,
            time: 5,
            hints: 0,
            rival: null,
          },
        },
      }),
    ],
  );
  await open(page);
  expect(await marks(page)).toBe((await puzzleOf(page)).givens.join(''));
});

test('two tabs with the same puzzle follow each other, with the longer time', async ({
  page,
  context,
}) => {
  await open(page);
  await choose(page, 9, 'easy');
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
    for (const { id } of localesOf('jigsaw-sudoku').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}jigsaw-sudoku`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.shore-game');
        const main = () => find<HTMLButtonElement>('.shore-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="9"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.shore-cell').getBoundingClientRect().width < 33) problems.push('small cells');
        // Digits of some scripts are wide: they must stay inside their cell.
        for (const digit of document.querySelectorAll('.shore-digit')) {
          const [box, own] = [digit.parentElement!, digit].map((one) => one.getBoundingClientRect());
          if (own.width > box.width || own.height > box.height) {
            problems.push(`the digit ${digit.textContent} is too large`);
          }
        }
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.shore-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.shore-cell.is-because')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 285) problems.push(`${spacing}: the bar is ${before} px high`);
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
  await choose(page, 9, 'easy');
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
  await choose(page, 9, 'easy');
  await press(page, 'Hint');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const other = await context.newPage();
  await open(other);
  await press(other, 'Hint');
  await other.evaluate(() => window.advanceTime?.(60_000));
  await other.locator('.shore-bar .is-main').click();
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
  await expect(page.locator('.shore-rival')).toBeVisible();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 9, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.shore-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
