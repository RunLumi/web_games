import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/kakuro/puzzle.ts';
import { createPuzzle, kindOf, type Puzzle } from '../src/apps/kakuro/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const KEY = 'lumi.webgames.kakuro.v1';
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
  expect((await page.goto(path || '/webgames/kakuro'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.cab-game').getByRole('button', { name, exact: true }).click();
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const key = (page: Page, digit: number) => page.locator(`[data-key="${digit}"]`);
const marks = async (page: Page): Promise<string> => (await state(page)).marks;

async function puzzleOf(page: Page): Promise<Puzzle> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed);
}

async function choose(page: Page, width: number, level: 'easy' | 'hard') {
  await page.locator(`[data-size-choice="${width}"]`).click();
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(width, level));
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

test('a cell and a key write, the same key takes away, and Undo brings back', async ({ page }) => {
  await open(page);
  await expect(page.locator('.cab-news')).toHaveText('Tap a cell, then a digit.');
  // Without a cell a key does nothing.
  await key(page, 5).click();
  expect(await marks(page)).toMatch(/^0+$/);
  await cell(page, 0).click();
  await key(page, 5).click();
  expect((await marks(page))[0]).toBe('5');
  await key(page, 8).click();
  expect((await marks(page))[0]).toBe('8');
  await key(page, 8).click();
  expect((await marks(page))[0]).toBe('0');
  await press(page, 'Undo');
  expect((await marks(page))[0]).toBe('8');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  expect((await marks(page))[0]).toBe('0');
  for (let step = 0; step < 3; step++) await press(page, 'Undo');
  expect(await marks(page)).toMatch(/^0+$/);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('the chosen cell lists what can still make both sums, and a broken sum is crossed out', async ({
  page,
}) => {
  await open(page);
  const { runs } = await puzzleOf(page);
  // Two cells have few ways, so all of them fit on the line.
  const at = runs.findIndex(({ cells }) => cells.length === 2);
  const [one, two] = runs[at].cells;
  await cell(page, one).click();
  const line = page.locator('.cab-ways p').nth(runs[at].isRow ? 0 : 1);
  const listed = async () => ((await line.textContent()) ?? '').match(/\d\+\d/g) ?? [];
  const { sum } = runs[at];
  const pairs = [1, 2, 3, 4, 5, 6, 7, 8]
    .map((low) => [low, sum - low])
    .filter(([low, high]) => low < high && high <= 9);
  expect(await listed()).toEqual(pairs.map((pair) => pair.join('+')));
  // With one digit there, the line shows only what the other cell needs.
  await key(page, pairs[0][0]).click();
  await cell(page, two).click();
  await expect(line).toHaveText(new RegExp(`${sum}\\s+${pairs[0][1]}$`));
  await expect(page.locator('.cab-sum.is-wrong')).toHaveCount(0);
  await key(page, pairs[0][0]).click();
  await expect(page.locator('.cab-sum.is-wrong')).not.toHaveCount(0);
  await expect(page.locator('.cab-said')).toContainText('A sum no longer works.');
});

test('a smaller puzzle opens while a cell is chosen that it does not have', async ({ page }) => {
  await open(page);
  await choose(page, 9, 'easy');
  const { cells } = await puzzleOf(page);
  await cell(page, cells.length - 1).click();
  await choose(page, 6, 'easy');
  expect((await state(page)).chosen).toBeNull();
  await expect(page.locator('.cab-cell.is-chosen')).toHaveCount(0);
  await cell(page, 0).click();
  await key(page, 1).click();
  expect((await marks(page))[0]).toBe('1');
});

test('another cell can be looked at while a hint is open', async ({ page }) => {
  await open(page);
  await press(page, 'Hint');
  const { hint } = await state(page);
  await expect(cell(page, hint.cell)).toHaveAttribute('aria-label', new RegExp(`Hint: ${hint.digit}$`));
  await cell(page, hint.cell === 0 ? 1 : 0).click();
  await expect(page.locator('.cab-ways')).toBeVisible();
  await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
  await cell(page, hint.cell).click();
  await expect(page.locator('.cab-news')).toBeVisible();
  await press(page, 'Do it');
  await expect(page.locator('.cab-said')).toHaveText(
    new RegExp(`Row \\d+, Column \\d+: ${hint.digit}$`),
  );
});

test('notes stay small, leave when their digit is written, and survive a reload', async ({ page }) => {
  await open(page);
  const { runs } = await puzzleOf(page);
  const [one, two] = runs[0].cells;
  await press(page, 'Notes');
  await cell(page, two).click();
  await key(page, 5).click();
  await key(page, 9).click();
  await expect(cell(page, two).locator('.cab-notes i')).toHaveText(['5', '9']);
  await expect(cell(page, two)).toHaveAttribute('aria-label', /Across \d+, Down \d+\. Notes: 5 9$/);
  expect((await marks(page)).split('.')[0]).toMatch(/^0+$/);
  const before = await marks(page);
  await page.reload();
  await ready(page);
  expect(await marks(page)).toBe(before);
  await cell(page, one).click();
  await key(page, 5).click();
  await expect(cell(page, two).locator('.cab-notes i')).toHaveText(['9']);
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 8, 'hard');
  // The page may scroll to show the hint; the bar itself must keep its height.
  const heightOf = async () => (await page.locator('.cab-bar').boundingBox())!.height;
  const height = await heightOf();
  const reasons = new Set<string>();
  for (let step = 0; step < EVERY_HINT && !reasons.has('sum'); step++) {
    const before = await marks(page);
    await press(page, 'Hint');
    const { hint, marks: same } = await state(page);
    reasons.add(hint.reason);
    expect(same).toBe(before);
    await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
    expect(await heightOf()).toBe(height);
    if (hint.reason === 'sum') {
      await expect(page.locator('.cab-news')).toContainText('The small digits are what still fits.');
      await expect(page.locator('.cab-notes.is-hint')).not.toHaveCount(0);
    }
    await press(page, 'Do it');
    expect((await marks(page))[hint.cell]).toBe(String(hint.digit));
  }
  expect([...reasons]).toContain('sum');
  await expect(page.locator('.cab-notes.is-hint')).toHaveCount(0);

  // A wrong digit comes before everything else, and the hint takes it away.
  const { solution } = await puzzleOf(page);
  const before = await marks(page);
  const at = [...before].indexOf('0');
  await cell(page, at).click();
  await key(page, (solution[at] % 9) + 1).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', cell: at });
  await expect(page.locator('.cab-news')).toHaveText('This digit is wrong.');
  await press(page, 'Do it');
  expect(await marks(page)).toBe(before);
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 6, 'hard');
  await cell(page, 0).click();
  await key(page, 1).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.cab-result')).toBeFocused();
  await expect(page.locator('.cab-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });
  expect(saved.free[kindOf(6, 'hard')]).toBeUndefined();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Kakuro\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.cab-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.cab-result')).toContainText('<');
    await expect(friend.locator('.cab-result')).not.toContainText('New best time!');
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
  await cell(page, 0).click();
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
  await choose(page, 9, 'hard');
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
  await expect(page.locator('.cab-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Kakuro #1\n8 × 10 · Easy\n');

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
    await page.locator('.cab-bar .is-main').click();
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
  await open(page, '/webgames/kakuro' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.cab-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/kakuro#k=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many digits as there are cells, but notes that no key can write.
  const { cells } = createPuzzle(0, 1);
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
            marks: `${'2'.repeat(cells.length)}.${'zz'.repeat(cells.length)}`,
            time: 5,
            hints: 0,
            rival: null,
          },
        },
      }),
    ],
  );
  await open(page);
  expect(await marks(page)).toMatch(/^0+$/);
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { cells, solution } = await puzzleOf(page);
  await cell(page, 0).focus();
  // Shift and a digit is a note, and Backspace takes notes and digits away.
  await page.keyboard.press('Shift+Digit4');
  await expect(cell(page, 0).locator('.cab-notes i')).toHaveText(['4']);
  await page.keyboard.press('Backspace');
  await expect(cell(page, 0).locator('.cab-notes i')).toHaveCount(0);

  const steps = [
    ['ArrowRight', 0, 1],
    ['ArrowDown', 1, 0],
    ['ArrowLeft', 0, -1],
    ['ArrowUp', -1, 0],
  ] as const;
  /** The next light cell in a direction; the keys jump over the dark ones. */
  const next = (from: number, down: number, right: number) => {
    let { row, column } = cells[from];
    while (row >= 0 && column >= 0 && row < 20 && column < 20) {
      row += down;
      column += right;
      const found = cells.findIndex((one) => one.row === row && one.column === column);
      if (found >= 0) return found;
    }
    return null;
  };
  let at = 0;
  for (const goal of cells.keys()) {
    const cameFrom = new Map<number, { cell: number; name: string }>([[at, { cell: at, name: '' }]]);
    for (const [one] of cameFrom) {
      for (const [name, down, right] of steps) {
        const found = next(one, down, right);
        if (found !== null && !cameFrom.has(found)) cameFrom.set(found, { cell: one, name });
      }
    }
    const names: string[] = [];
    for (let one = goal; one !== at; one = cameFrom.get(one)!.cell) {
      names.unshift(cameFrom.get(one)!.name);
    }
    for (const name of names) await page.keyboard.press(name);
    await expect(cell(page, goal)).toBeFocused();
    await page.keyboard.press(String(solution[goal]));
    at = goal;
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.cab-result')).toBeFocused();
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
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}kakuro`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.cab-game');
        const main = () => find<HTMLButtonElement>('.cab-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="9"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.cab-cell').getBoundingClientRect().width < 33) problems.push('small cells');
        // Digits of some scripts are wide: both sums of a dark cell must stay inside it and apart.
        for (const clue of document.querySelectorAll('.cab-clue')) {
          const box = clue.getBoundingClientRect();
          const sums = [...clue.querySelectorAll('.cab-sum')].map((sum) => sum.getBoundingClientRect());
          if (sums.some((sum) => sum.left < box.left || sum.right > box.right)) {
            problems.push(`the sum ${clue.textContent} is cut`);
          }
          if (sums.length === 2 && sums[0].bottom > sums[1].top + 1) {
            problems.push(`the sums ${clue.textContent} touch`);
          }
        }
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.cab-bar').getBoundingClientRect().height;
          const before = bar();
          find<HTMLButtonElement>('[data-cell="0"]').click();
          await drawn();
          if (!document.querySelector('.cab-ways')) problems.push('no ways');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the ways moved the buttons`);
          main().click();
          await drawn();
          if (!document.querySelector('.cab-cell.is-because')) problems.push('no hint');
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
  await other.locator('.cab-bar .is-main').click();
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
  await expect(page.locator('.cab-rival')).toBeVisible();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 9, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.cab-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
