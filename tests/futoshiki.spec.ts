import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/futoshiki/puzzle.ts';
import { createPuzzle, kindOf, type Puzzle } from '../src/apps/futoshiki/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const KEY = 'lumi.webgames.futoshiki.v1';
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
  expect((await page.goto(path || '/webgames/futoshiki'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.stone-game').getByRole('button', { name, exact: true }).click();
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

/** The empty cells of the puzzle, before anything is written. */
const emptyOf = ({ givens }: Puzzle) => [...givens.keys()].filter((at) => !givens[at]);

test('a cell and a key write, the same key takes away, and Undo brings back', async ({ page }) => {
  await open(page);
  await expect(page.locator('.stone-news')).toHaveText('Tap a cell, then a digit.');
  const start = await marks(page);
  // Without a cell a key does nothing.
  await key(page, 2).click();
  expect(await marks(page)).toBe(start);
  const [at] = emptyOf(await puzzleOf(page));
  await cell(page, at).click();
  await key(page, 2).click();
  expect((await marks(page))[at]).toBe('2');
  await key(page, 3).click();
  expect((await marks(page))[at]).toBe('3');
  await key(page, 3).click();
  expect((await marks(page))[at]).toBe('0');
  await press(page, 'Undo');
  expect((await marks(page))[at]).toBe('3');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  expect((await marks(page))[at]).toBe('0');
  for (let step = 0; step < 3; step++) await press(page, 'Undo');
  expect(await marks(page)).toBe(start);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('the digits of the puzzle stay, and only digits of this size have a key', async ({ page }) => {
  await open(page);
  await choose(page, 6, 'easy');
  let puzzle = await puzzleOf(page);
  while (!puzzle.givens.some(Boolean)) {
    await press(page, 'New puzzle');
    puzzle = await puzzleOf(page);
  }
  const at = puzzle.givens.findIndex(Boolean);
  const before = await marks(page);
  await cell(page, at).click();
  await expect(cell(page, at)).toHaveAttribute('aria-label', /Fixed digit: \d/);
  await key(page, (puzzle.givens[at] % 6) + 1).click();
  await key(page, 0).click();
  await page.keyboard.press('1');
  expect(await marks(page)).toBe(before);
  await expect(page.locator('.stone-keys button')).toHaveCount(7);
  await cell(page, emptyOf(puzzle)[0]).click();
  await page.keyboard.press('7');
  expect(await marks(page)).toBe(before);
});

test('every sign points the right way and is read out, and a broken one is struck', async ({ page }) => {
  await open(page);
  await choose(page, 7, 'easy');
  const { signs, size, solution, givens } = await puzzleOf(page);
  await expect(page.locator('.stone-sign')).toHaveCount(signs.length);
  const seen = new Set<string>();
  for (const [index, { low, high }] of signs.entries()) {
    const boxes = await Promise.all(
      [cell(page, low), cell(page, high), page.locator('.stone-sign').nth(index)].map((one) =>
        one.boundingBox(),
      ),
    );
    const [small, large, sign] = boxes.map((box) => ({
      x: box!.x + box!.width / 2,
      y: box!.y + box!.height / 2,
    }));
    // The sign lies between its two cells.
    expect(Math.abs(sign.x - (small.x + large.x) / 2)).toBeLessThan(1.5);
    expect(Math.abs(sign.y - (small.y + large.y) / 2)).toBeLessThan(1.5);
    const opens =
      Math.abs(large.x - small.x) > 5
        ? large.x > small.x
          ? 'right'
          : 'left'
        : large.y > small.y
          ? 'down'
          : 'up';
    seen.add(opens);
    await expect(page.locator('.stone-sign').nth(index)).toHaveClass(new RegExp(`is-${opens}`));
    const place = `Row ${Math.floor(high / size) + 1}, Column ${(high % size) + 1}`;
    expect(await cell(page, low).getAttribute('aria-label')).toMatch(
      new RegExp(`Less than: [^.]*${place}`),
    );
  }
  expect(seen.size).toBe(4);
  const at = signs.findIndex(({ low, high }) => !givens[low] && !givens[high]);
  await cell(page, signs[at].low).click();
  await key(page, solution[signs[at].high]).click();
  await cell(page, signs[at].high).click();
  await key(page, solution[signs[at].low]).click();
  await expect(page.locator('.stone-sign').nth(at)).toHaveClass(/is-broken/);
  await expect(page.locator('.stone-news')).toHaveText('A digit is there twice, or a sign is not true.');
  await expect(page.locator('.stone-said')).toContainText('a sign is not true');
});

test('a smaller puzzle opens while a cell is chosen that it does not have', async ({ page }) => {
  await open(page);
  await choose(page, 7, 'easy');
  await cell(page, 48).click();
  await choose(page, 5, 'easy');
  expect((await state(page)).chosen).toBeNull();
  await expect(page.locator('.stone-cell.is-chosen')).toHaveCount(0);
  const [at] = emptyOf(await puzzleOf(page));
  await cell(page, at).click();
  await key(page, 1).click();
  expect((await marks(page))[at]).toBe('1');
});

test('another cell can be looked at while a hint is open', async ({ page }) => {
  await open(page);
  await press(page, 'Hint');
  const { hint } = await state(page);
  await expect(cell(page, hint.cell)).toHaveAttribute(
    'aria-label',
    new RegExp(`Hint: ${hint.digit}(\\.|$)`),
  );
  await cell(page, hint.cell === 0 ? 1 : 0).click();
  await expect(page.locator('.stone-cell.is-line')).toHaveCount(4 + 4 - 1);
  await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
  await cell(page, hint.cell).click();
  await expect(page.locator('.stone-news')).toBeVisible();
  await press(page, 'Do it');
  await expect(page.locator('.stone-said')).toHaveText(
    new RegExp(`Row \\d+, Column \\d+: ${hint.digit}$`),
  );
});

test('notes stay small, leave when their digit is written, and survive a reload', async ({ page }) => {
  await open(page);
  await choose(page, 5, 'easy');
  const puzzle = await puzzleOf(page);
  const line = puzzle.lines.find((cells) => cells.filter((at) => !puzzle.givens[at]).length > 1)!;
  const [one, two] = line.filter((at) => !puzzle.givens[at]);
  await press(page, 'Notes');
  await cell(page, two).click();
  await key(page, 2).click();
  await key(page, 5).click();
  await expect(cell(page, two).locator('.stone-notes i')).toHaveText(['2', '5']);
  await expect(cell(page, two)).toHaveAttribute('aria-label', /Notes: 2 5(\.|$)/);
  expect((await marks(page)).split('.')[0]).toBe(puzzle.givens.join(''));
  const before = await marks(page);
  await page.reload();
  await ready(page);
  expect(await marks(page)).toBe(before);
  await cell(page, one).click();
  await key(page, 2).click();
  await expect(cell(page, two).locator('.stone-notes i')).toHaveText(['5']);
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 7, 'hard');
  // The page may scroll to show the hint; the bar itself must keep its height.
  const heightOf = async () => (await page.locator('.stone-bar').boundingBox())!.height;
  const height = await heightOf();
  const reasons = new Set<string>();
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    const before = await marks(page);
    await press(page, 'Hint');
    const { hint, marks: same } = await state(page);
    reasons.add(hint.reason);
    expect(same).toBe(before);
    await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
    expect(await heightOf()).toBe(height);
    if (hint.reason === 'place') {
      await expect(page.locator('.stone-news')).toContainText('this digit fits only here');
      await expect(page.locator('.stone-cell.is-line')).toHaveCount(6);
    }
    if (hint.reason === 'sign') await expect(page.locator('.stone-sign.is-because')).not.toHaveCount(0);
    await press(page, 'Do it');
    expect((await marks(page))[hint.cell]).toBe(String(hint.digit));
  }
  expect([...reasons]).toEqual(expect.arrayContaining(['last', 'sign', 'place']));
  await expect(page.locator('.stone-notes.is-hint')).toHaveCount(0);
  await press(page, 'New puzzle');

  // A wrong digit comes before everything else, and the hint takes it away.
  const { solution } = await puzzleOf(page);
  const before = await marks(page);
  const at = [...before].indexOf('0');
  await cell(page, at).click();
  await key(page, (solution[at] % 7) + 1).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', cell: at });
  await expect(page.locator('.stone-news')).toHaveText('This digit is wrong.');
  await press(page, 'Do it');
  expect(await marks(page)).toBe(before);
});

test('a pair hint shows what it takes away from the cell', async ({ page }) => {
  // This hard puzzle needs a pair when nothing else is written.
  const sent = { kind: kindOf(7, 'hard'), seed: 31_676, time: 100, hints: 0 };
  await open(page, '/webgames/futoshiki' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).seed).toBe(sent.seed);
  await press(page, 'Hint');
  for (let step = 0; step < 48 && (await state(page)).hint.reason !== 'pair'; step++) {
    await press(page, 'Do it');
    await press(page, 'Hint');
  }
  const { hint } = await state(page);
  expect(hint.reason).toBe('pair');
  await expect(page.locator('.stone-cell.is-seen')).toHaveCount(2);
  const digitsAt = (index: number, only = '') =>
    cell(page, index).locator(`.stone-notes i${only}`).allTextContents();
  const pair = await digitsAt(hint.cells[0]);
  expect(await digitsAt(hint.cells[1])).toEqual(pair);
  expect(await digitsAt(hint.cell, ':not(.is-out)')).toEqual([String(hint.digit)]);
  const out = await digitsAt(hint.cell, '.is-out');
  expect(out.length).toBeGreaterThan(0);
  for (const digit of out) expect(pair).toContain(digit);
  await press(page, 'Do it');
  expect((await marks(page))[hint.cell]).toBe(String(hint.digit));
});

test('a digit of the puzzle stays readable when it is chosen or in conflict', async ({ page }) => {
  await open(page);
  await choose(page, 6, 'easy');
  /** A digit of the puzzle and an empty cell in the same row. */
  const pickOf = ({ givens, lines }: Puzzle) => {
    const row = lines.slice(0, 6).find((line) => {
      const count = line.filter((at) => givens[at]).length;
      return count > 0 && count < 6;
    });
    return row && [row.find((at) => givens[at])!, row.find((at) => !givens[at])!];
  };
  let puzzle = await puzzleOf(page);
  while (!pickOf(puzzle)) {
    await press(page, 'New puzzle');
    puzzle = await puzzleOf(page);
  }
  const [given, empty] = pickOf(puzzle)!;
  const contrast = () =>
    cell(page, given).evaluate((button) => {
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
  await cell(page, given).click();
  await expect(cell(page, given)).toHaveClass(/is-chosen/);
  await expect.poll(contrast).toBeGreaterThan(7);
  await cell(page, empty).click();
  await expect(cell(page, given)).toHaveClass(/is-line/);
  await expect.poll(contrast).toBeGreaterThan(4.5);
  await key(page, puzzle.givens[given]).click();
  await expect(cell(page, given)).toHaveClass(/is-clash/);
  await expect.poll(contrast).toBeGreaterThan(4.5);
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 5, 'hard');
  await cell(page, emptyOf(await puzzleOf(page))[0]).click();
  await key(page, 1).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.stone-result')).toBeFocused();
  await expect(page.locator('.stone-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(5, 'hard')]: time } });
  expect(saved.free[kindOf(5, 'hard')]).toBeUndefined();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Futoshiki\n5 × 5 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.stone-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.stone-result')).toContainText('<');
    await expect(friend.locator('.stone-result')).not.toContainText('New best time!');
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
  await choose(page, 7, 'hard');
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
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  await cell(page, emptyOf(await puzzleOf(page))[0]).click();
  await key(page, 1).click();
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
  await choose(page, 7, 'hard');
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
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  const today = dailyPuzzleOf(dayNumber(NOON));
  expect(await state(page)).toMatchObject(today);
  await press(page, 'Hint');
  await press(page, 'Do it');
  const before = await marks(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect(await state(page)).toMatchObject({ mode: 'playing', marks: before, hints: 1 });
  await solve(page);
  await expect(page.locator('.stone-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Futoshiki #2\n6 × 6 · Easy\n');

  // The finished one is still there, and the next day brings a new, hard one.
  await page.reload();
  await ready(page);
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(3);
  expect((await state(page)).kind).toBe(kindOf(6, 'hard'));
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    await page.locator('.stone-bar .is-main').click();
  }
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 2 });
  await page.clock.setFixedTime(new Date(2027, 0, 4, 9));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(5);
  expect((await state(page)).streak).toBe(0);
});

test('a friend’s link to today’s puzzle counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const sent = { ...dailyPuzzleOf(dayNumber(NOON)), time: 9_000, hints: 3 };
  await open(page, '/webgames/futoshiki' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  await expect(page.locator('.stone-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/futoshiki#f=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many digits as there are cells, but notes that no key can write.
  const { givens } = createPuzzle(0, 1);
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
            marks: `${givens.join('')}.${'zz'.repeat(givens.length)}`,
            time: 5,
            hints: 0,
            rival: null,
          },
        },
      }),
    ],
  );
  await open(page);
  // It is not used, and a new puzzle starts without notes.
  expect(await marks(page)).toBe((await puzzleOf(page)).givens.join(''));
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { size, givens, solution } = await puzzleOf(page);
  const first = givens.indexOf(0);
  await cell(page, first).focus();
  // Shift and a digit is a note, and Backspace takes notes and digits away.
  await page.keyboard.press('Shift+Digit4');
  await expect(cell(page, first).locator('.stone-notes i')).toHaveText(['4']);
  await page.keyboard.press('Backspace');
  await expect(cell(page, first).locator('.stone-notes i')).toHaveCount(0);
  await cell(page, 0).focus();
  // The keys stop at the edge.
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowLeft');
  await expect(cell(page, 0)).toBeFocused();
  for (let row = 0; row < size; row++) {
    for (let step = 0; step < size; step++) {
      const at = row * size + (row % 2 ? size - 1 - step : step);
      await expect(cell(page, at)).toBeFocused();
      if (!givens[at]) await page.keyboard.press(String(solution[at]));
      if (step < size - 1) await page.keyboard.press(row % 2 ? 'ArrowLeft' : 'ArrowRight');
    }
    if (row < size - 1) await page.keyboard.press('ArrowDown');
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.stone-result')).toBeFocused();
});

test('two tabs with the same puzzle follow each other, with the longer time', async ({
  page,
  context,
}) => {
  await open(page);
  await choose(page, 6, 'easy');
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
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}futoshiki`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.stone-game');
        const main = () => find<HTMLButtonElement>('.stone-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="7"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.stone-cell').getBoundingClientRect().width < 31) problems.push('small cells');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.stone-bar').getBoundingClientRect().height;
          const before = bar();
          find<HTMLButtonElement>('[data-cell="0"]').click();
          await drawn();
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: a cell moved the buttons`);
          main().click();
          await drawn();
          if (!document.querySelector('.stone-cell.is-because')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 270) problems.push(`${spacing}: the bar is ${before} px high`);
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
  await choose(page, 6, 'easy');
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
  await choose(page, 6, 'easy');
  await press(page, 'Hint');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const other = await context.newPage();
  await open(other);
  await press(other, 'Hint');
  await other.evaluate(() => window.advanceTime?.(60_000));
  await other.locator('.stone-bar .is-main').click();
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
  await expect(page.locator('.stone-rival')).toBeVisible();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 7, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.stone-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
