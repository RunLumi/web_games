import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX, packMarks } from '../src/apps/binary-puzzle/puzzle.ts';
import { createPuzzle, kindOf, type Puzzle } from '../src/apps/binary-puzzle/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/binary-puzzle';
const KEY = 'lumi.webgames.binary-puzzle.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 1, 12);
const EVERY_HINT = 220;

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
  page.locator('.punch-game').getByRole('button', { name, exact: true }).click();
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const marks = async (page: Page): Promise<string> => (await state(page)).marks;
/** The empty cells of the puzzle, before anything is written. */
const emptyOf = ({ givens }: Puzzle) => [...givens.keys()].filter((at) => givens[at] < 0);

async function puzzleOf(page: Page): Promise<Puzzle> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed);
}

async function choose(page: Page, size: number, level: 'easy' | 'hard') {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(size, level));
}

/** Tap what is missing: once for 0, twice for 1. */
async function solve(page: Page) {
  const { solution } = await puzzleOf(page);
  const now = await marks(page);
  for (const [at, bit] of solution.entries()) {
    if (now[at] !== '.') continue;
    for (let tap = 0; tap <= bit; tap++) await cell(page, at).click();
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

test('a tap writes 0, 1 and nothing in turn, and Undo goes back', async ({ page }) => {
  await open(page);
  await expect(page.locator('.punch-news')).toHaveText('Tap a cell: once for 0, twice for 1.');
  const start = await marks(page);
  const [at] = emptyOf(await puzzleOf(page));
  for (const [sign, look] of [
    ['0', /is-zero/],
    ['1', /is-one/],
  ] as const) {
    await cell(page, at).click();
    expect((await marks(page))[at]).toBe(sign);
    await expect(cell(page, at)).toHaveClass(look);
    await expect(cell(page, at)).toHaveAttribute('aria-label', new RegExp(`Column \\d+\\. ${sign}$`));
    await expect(page.locator('.punch-said')).toContainText(`. ${sign}.`);
  }
  await cell(page, at).click();
  expect(await marks(page)).toBe(start);
  await expect(page.locator('.punch-said')).toContainText('Empty.');
  await press(page, 'Undo');
  expect((await marks(page))[at]).toBe('1');
  for (let step = 0; step < 2; step++) await press(page, 'Undo');
  expect(await marks(page)).toBe(start);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('the cells of the puzzle stay', async ({ page }) => {
  await open(page);
  const { givens } = await puzzleOf(page);
  const before = await marks(page);
  const at = givens.findIndex((bit) => bit >= 0);
  await expect(cell(page, at)).toHaveAttribute('aria-label', /Fixed digit: [01]$/);
  await cell(page, at).click();
  await page.keyboard.press('0');
  await page.keyboard.press('1');
  await page.keyboard.press('Backspace');
  expect(await marks(page)).toBe(before);
  await expect(page.locator('.punch-cell.is-given')).toHaveCount(
    givens.filter((bit) => bit >= 0).length,
  );
});

test('three together are marked, said and read out', async ({ page }) => {
  await open(page);
  await choose(page, 10, 'hard');
  const { lines, givens } = await puzzleOf(page);
  const line = lines.slice(0, 10).find((row) => row.some((_, at) => isOpen(row, at)))!;
  function isOpen(row: readonly number[], at: number) {
    return at < 8 && [0, 1, 2].every((step) => givens[row[at + step]] < 0);
  }
  const from = line.findIndex((_, at) => isOpen(line, at));
  for (const step of [0, 1, 2]) await cell(page, line[from + step]).click();
  for (const step of [0, 1, 2]) {
    await expect(cell(page, line[from + step])).toHaveClass(/is-clash/);
  }
  await expect(page.locator('.punch-news')).toContainText('Three together');
  await expect(page.locator('.punch-said')).toContainText('Three together');
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 8, 'hard');
  // The page may scroll to show the hint; the bar itself must keep its height.
  const heightOf = async () => (await page.locator('.punch-bar').boundingBox())!.height;
  const height = await heightOf();
  const reasons = new Set<string>();
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    const before = await marks(page);
    await press(page, 'Hint');
    const { hint, marks: same } = await state(page);
    reasons.add(hint.reason);
    expect(same).toBe(before);
    await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
    await expect(cell(page, hint.cell)).toHaveAttribute(
      'aria-label',
      new RegExp(`Hint: ${hint.bit}(\\.|$)`),
    );
    await expect(page.locator('.punch-cell.is-seen')).toHaveCount(hint.cells.length);
    expect(await heightOf()).toBe(height);
    await press(page, 'Do it');
    expect((await marks(page))[hint.cell]).toBe(String(hint.bit));
  }
  expect([...reasons]).toEqual(expect.arrayContaining(['pair', 'gap', 'full', 'line']));
  await press(page, 'New puzzle');

  // A wrong cell comes before everything else, and the hint empties it.
  const { solution, givens } = await puzzleOf(page);
  const before = await marks(page);
  const at = givens.indexOf(-1);
  for (let tap = 0; tap <= 1 - solution[at]; tap++) await cell(page, at).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', cell: at });
  await expect(page.locator('.punch-news')).toHaveText('This digit is wrong.');
  await expect(cell(page, at)).toHaveClass(/is-wrong/);
  await press(page, 'Do it');
  expect(await marks(page)).toBe(before);
});

test('a tap elsewhere is possible while a hint is open', async ({ page }) => {
  await open(page);
  await press(page, 'Hint');
  const { hint } = await state(page);
  const at = emptyOf(await puzzleOf(page)).find((one) => one !== hint.cell)!;
  await cell(page, at).click();
  expect((await marks(page))[at]).toBe('0');
  expect((await state(page)).hint).toBeNull();
});

test('a tap on the hinted cell takes the digit it shows', async ({ page }) => {
  await open(page);
  const seen = new Set<number>();
  for (let step = 0; step < 36 && seen.size < 2; step++) {
    await press(page, 'Hint');
    const { hint } = await state(page);
    seen.add(hint.bit);
    // The cells that the reason is about say so too.
    await expect(cell(page, hint.cells[0])).toHaveAttribute('aria-label', /Hint$/);
    await cell(page, hint.cell).click();
    expect((await marks(page))[hint.cell]).toBe(String(hint.bit));
  }
  expect(seen.size).toBe(2);
});

test('a hint about a whole line is read out with its number', async ({ page }) => {
  await open(page);
  await choose(page, 8, 'hard');
  for (let step = 0; step < 64; step++) {
    await press(page, 'Hint');
    const { hint } = await state(page);
    if (hint.reason === 'line') break;
    await press(page, 'Do it');
  }
  await expect(page.locator('.punch-said')).toHaveText(
    /could not be finished\. (Row|Column) \d+\. Row \d+, Column \d+: [01]$/,
  );
});

test('every look of a cell has enough contrast', async ({ page }) => {
  await open(page);
  await press(page, 'Hint');
  const contrastOf = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((button) => {
        const { color, backgroundColor } = getComputedStyle(button);
        const [ink, ground] = [color, backgroundColor].map((text) => {
          const [red, green, blue] = text.match(/[\d.]+/g)!.map((part) => {
            const share = Number(part) / 255;
            return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        });
        return (Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05);
      });
  for (const look of ['.is-zero.is-given', '.is-one.is-given', '.is-because']) {
    await expect.poll(() => contrastOf(`.punch-cell${look}`)).toBeGreaterThan(4.5);
  }
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 6, 'hard');
  // The clock starts with the first tap.
  await cell(page, emptyOf(await puzzleOf(page))[0]).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.punch-result')).toBeFocused();
  await expect(page.locator('.punch-result')).toContainText('New best time!');
  // The finished board does not change any more.
  const done = await marks(page);
  await cell(page, emptyOf(await puzzleOf(page))[0]).click();
  expect(await marks(page)).toBe(done);
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Binary Puzzle\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.punch-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.punch-result')).toContainText('<');
    await expect(friend.locator('.punch-result')).not.toContainText('New best time!');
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

test('an unfinished puzzle comes back after a reload', async ({ page }) => {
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
  // Another size has its own puzzle, and this one waits.
  await choose(page, 6, 'easy');
  await choose(page, 10, 'hard');
  expect(await state(page)).toMatchObject({ seed, marks: before });
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  expect(await marks(page)).toBe(packMarks((await puzzleOf(page)).givens));
});

test('the daily puzzle survives a reload and counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject(dailyPuzzleOf(dayNumber(NOON)));
  await press(page, 'Hint');
  await press(page, 'Do it');
  const before = await marks(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject({ mode: 'playing', marks: before, hints: 1 });
  await solve(page);
  await expect(page.locator('.punch-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Binary Puzzle #1\n8 × 8 · Easy\n');

  // The next day brings a new, hard one.
  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).kind).toBe(kindOf(8, 'hard'));
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    await page.locator('.punch-bar .is-main').click();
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
  await open(page, PATH + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.punch-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, `${PATH}#b=v1.broken`);
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many signs as there are cells, but without the cells of the puzzle.
  const board = { kind: 0, seed: 1, marks: '.'.repeat(36), time: 5, hints: 0, rival: null };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [KEY, JSON.stringify({ kind: 0, last: 'free', free: { 0: board } })],
  );
  await open(page);
  expect(await marks(page)).toBe(packMarks((await puzzleOf(page)).givens));
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { size, givens, solution } = await puzzleOf(page);
  const first = givens.indexOf(-1);
  await cell(page, first).focus();
  await page.keyboard.press('Space');
  expect((await marks(page))[first]).toBe('0');
  await page.keyboard.press('Backspace');
  expect((await marks(page))[first]).toBe('.');
  // Tab leaves the board, and comes back to the same cell.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(cell(page, first)).toBeFocused();
  await cell(page, 0).focus();
  // The arrow keys stop at the edge.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(cell(page, 0)).toBeFocused();
  for (let row = 0; row < size; row++) {
    for (let step = 0; step < size; step++) {
      const at = row * size + (row % 2 ? size - 1 - step : step);
      await expect(cell(page, at)).toBeFocused();
      if (givens[at] < 0) await page.keyboard.press(String(solution[at]));
      if (step < size - 1) await page.keyboard.press(row % 2 ? 'ArrowLeft' : 'ArrowRight');
    }
    if (row < size - 1) await page.keyboard.press('ArrowDown');
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.punch-result')).toBeFocused();
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    // Every language starts afresh, or the hints would finish the same puzzle.
    await page.addInitScript(() => localStorage.clear());
    for (const { id } of localesOf('binary-puzzle').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}binary-puzzle`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.punch-game');
        const main = () => find<HTMLButtonElement>('.punch-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="10"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.punch-cell').getBoundingClientRect().width < 27) problems.push('small cells');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.punch-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.punch-cell.is-because')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 200) problems.push(`${spacing}: the bar is ${before} px high`);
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

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 10, 'easy');
  const box = () => page.locator('.punch-board').boundingBox();
  expect((await box())!.height).toBeLessThan(620);
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const full = (await box())!;
  expect(full.y).toBeGreaterThanOrEqual(0);
  const bar = (await page.locator('.punch-bar').boundingBox())!;
  expect(full.y + full.height).toBeLessThanOrEqual(bar.y + 1);
  await page.keyboard.press('Escape');
});
