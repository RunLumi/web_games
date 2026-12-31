import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/killer-sudoku/puzzle.ts';
import { createPuzzle, kindOf, type Puzzle } from '../src/apps/killer-sudoku/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const KEY = 'lumi.webgames.killer-sudoku.v1';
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
  expect((await page.goto(path || '/webgames/killer-sudoku'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.sheet-game').getByRole('button', { name, exact: true }).click();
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

test('a cell and a key write, the same key takes away, and Undo brings back', async ({ page }) => {
  await open(page);
  await expect(page.locator('.sheet-news')).toHaveText('Tap a cell, then a digit.');
  // Without a cell a key does nothing.
  await key(page, 5).click();
  expect(await marks(page)).toMatch(/^0+$/);
  await cell(page, 0).click();
  await key(page, 5).click();
  expect((await marks(page))[0]).toBe('5');
  await key(page, 3).click();
  expect((await marks(page))[0]).toBe('3');
  await key(page, 3).click();
  expect((await marks(page))[0]).toBe('0');
  await press(page, 'Undo');
  expect((await marks(page))[0]).toBe('3');
  await page.getByRole('button', { name: 'Erase', exact: true }).click();
  expect((await marks(page))[0]).toBe('0');
  for (let step = 0; step < 3; step++) await press(page, 'Undo');
  expect(await marks(page)).toMatch(/^0+$/);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('the chosen cell lists what can still fill its cage, and faults are marked', async ({ page }) => {
  await open(page);
  const { cages, cageOf } = await puzzleOf(page);
  const at = cages.findIndex(({ cells, sum }) => cells.length === 2 && sum > 6);
  const [one, two] = cages[at].cells;
  await cell(page, one).click();
  const line = page.locator('.sheet-ways');
  const { sum } = cages[at];
  const pairs = [1, 2, 3, 4, 5]
    .map((low) => [low, sum - low])
    .filter(([low, high]) => low < high && high <= 6);
  expect(((await line.textContent()) ?? '').match(/\d\+\d/g)).toEqual(
    pairs.map((pair) => pair.join('+')),
  );
  // With one digit there, the line shows only what the other cell needs.
  await key(page, pairs[0][0]).click();
  await cell(page, two).click();
  await expect(line).toHaveText(new RegExp(`${sum}\\s+${pairs[0][1]}$`));
  await expect(page.locator('.sheet-sum.is-wrong')).toHaveCount(0);
  await key(page, pairs[0][0]).click();
  await expect(page.locator('.sheet-sum.is-wrong')).toHaveCount(1);
  await expect(page.locator('.is-clash')).toHaveCount(2);
  await expect(page.locator('.sheet-said')).toContainText('This digit is there twice.');
  await expect(cell(page, one)).toHaveAttribute(
    'aria-label',
    /Cage \d+: \d+\. \d\. This digit is there twice$/,
  );
  // A sum that cannot work any more, without any digit twice.
  await press(page, 'Undo');
  await key(page, (pairs[0][1] % 6) + 1).click();
  if (pairs[0][1] % 6 !== pairs[0][0] - 1) {
    await expect(page.locator('.sheet-said')).toContainText('A sum no longer works.');
  }
  expect(cageOf[one]).toBe(at);
});

test('the same digit is marked everywhere, and a digit that is used up has a dashed key', async ({
  page,
}) => {
  await open(page);
  const { solution } = await puzzleOf(page);
  const threes = [...solution.keys()].filter((at) => solution[at] === 3);
  for (const at of threes) {
    await expect(key(page, 3)).not.toHaveClass(/is-used/);
    await cell(page, at).click();
    await key(page, 3).click();
  }
  await expect(key(page, 3)).toHaveClass(/is-used/);
  await expect(page.locator('.sheet-cell.is-same')).toHaveCount(6);
});

test('a smaller puzzle opens while a cell is chosen that it does not have', async ({ page }) => {
  await open(page);
  await choose(page, 9, 'easy');
  await cell(page, 80).click();
  await choose(page, 6, 'easy');
  expect((await state(page)).chosen).toBeNull();
  await expect(page.locator('.sheet-cell.is-chosen')).toHaveCount(0);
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
  await expect(page.locator('.sheet-ways')).toBeVisible();
  await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
  await cell(page, hint.cell).click();
  await expect(page.locator('.sheet-news')).toBeVisible();
  await press(page, 'Do it');
  await expect(page.locator('.sheet-said')).toHaveText(
    new RegExp(`Row \\d+, Column \\d+: ${hint.digit}$`),
  );
});

test('notes stay small, leave when their digit is written, and survive a reload', async ({ page }) => {
  await open(page);
  const [one, two] = [0, 1];
  await press(page, 'Notes');
  await cell(page, two).click();
  await key(page, 5).click();
  await key(page, 6).click();
  await expect(cell(page, two).locator('.sheet-notes i')).toHaveText(['5', '6']);
  await expect(cell(page, two)).toHaveAttribute('aria-label', /Box 1\. Cage \d+: \d+\. Notes: 5 6$/);
  expect((await marks(page)).split('.')[0]).toMatch(/^0+$/);
  const before = await marks(page);
  await page.reload();
  await ready(page);
  expect(await marks(page)).toBe(before);
  await cell(page, one).click();
  await key(page, 5).click();
  await expect(cell(page, two).locator('.sheet-notes i')).toHaveText(['6']);
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 9, 'hard');
  // The page may scroll to show the hint; the bar itself must keep its height.
  const heightOf = async () => (await page.locator('.sheet-bar').boundingBox())!.height;
  const height = await heightOf();
  const reasons = new Set<string>();
  for (let step = 0; step < EVERY_HINT && !(reasons.has('sum') && reasons.has('rest')); step++) {
    const before = await marks(page);
    await press(page, 'Hint');
    const { hint, marks: same } = await state(page);
    reasons.add(hint.reason);
    expect(same).toBe(before);
    await expect(cell(page, hint.cell)).toHaveClass(/is-because/);
    expect(await heightOf()).toBe(height);
    if (hint.reason === 'sum') {
      await expect(page.locator('.sheet-news')).toContainText('makes the sum of the cage work');
      await expect(page.locator('.sheet-notes.is-hint')).not.toHaveCount(0);
    }
    if (hint.reason === 'rest')
      await expect(page.locator('.sheet-news')).toContainText('adds up to 45.');
    await press(page, 'Do it');
    expect((await marks(page))[hint.cell]).toBe(String(hint.digit));
  }
  expect([...reasons]).toEqual(expect.arrayContaining(['sum', 'rest']));
  await expect(page.locator('.sheet-notes.is-hint')).toHaveCount(0);

  // A wrong digit comes before everything else, and the hint takes it away.
  const { solution } = await puzzleOf(page);
  const before = await marks(page);
  const at = [...before].indexOf('0');
  await cell(page, at).click();
  await key(page, (solution[at] % 9) + 1).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', cell: at });
  await expect(page.locator('.sheet-news')).toHaveText('This digit is wrong.');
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
  await expect(page.locator('.sheet-result')).toBeFocused();
  await expect(page.locator('.sheet-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });
  expect(saved.free[kindOf(6, 'hard')]).toBeUndefined();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Killer Sudoku\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.sheet-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.sheet-result')).toContainText('<');
    await expect(friend.locator('.sheet-result')).not.toContainText('New best time!');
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
  await expect(page.locator('.sheet-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Killer Sudoku #1\n9 × 9 · Easy\n');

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
    await page.locator('.sheet-bar .is-main').click();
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
  await open(page, '/webgames/killer-sudoku' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.sheet-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/killer-sudoku#c=v1.broken');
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
  expect(await marks(page)).toMatch(/^0+$/);
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { solution } = await puzzleOf(page);
  await cell(page, 0).focus();
  // Shift and a digit is a note, and Backspace takes notes and digits away.
  await page.keyboard.press('Shift+Digit4');
  await expect(cell(page, 0).locator('.sheet-notes i')).toHaveText(['4']);
  await page.keyboard.press('Backspace');
  await expect(cell(page, 0).locator('.sheet-notes i')).toHaveCount(0);

  // Along each row and back in the next one.
  for (let row = 0; row < 6; row++) {
    if (row) await page.keyboard.press('ArrowDown');
    for (let step = 0; step < 6; step++) {
      if (step) await page.keyboard.press(row % 2 ? 'ArrowLeft' : 'ArrowRight');
      const at = row * 6 + (row % 2 ? 5 - step : step);
      await expect(cell(page, at)).toBeFocused();
      // The small board has no 7, and the edge of the board stops the arrows.
      if (!at) await page.keyboard.press('7');
      if (!at) await page.keyboard.press('ArrowUp');
      await page.keyboard.press(String(solution[at]));
    }
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.sheet-result')).toBeFocused();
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
    for (const { id } of localesOf('killer-sudoku').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}killer-sudoku`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.sheet-game');
        const main = () => find<HTMLButtonElement>('.sheet-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="9"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.sheet-cell').getBoundingClientRect().width < 33) problems.push('small cells');
        // Digits of some scripts are wide: the sum of a cage must stay inside its cell.
        for (const sum of document.querySelectorAll('.sheet-sum')) {
          const [box, own] = [sum.parentElement!, sum].map((one) => one.getBoundingClientRect());
          if (own.right > box.right || own.bottom > box.top + box.height * 0.45) {
            problems.push(`the sum ${sum.textContent} is too large`);
          }
        }
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.sheet-bar').getBoundingClientRect().height;
          const before = bar();
          find<HTMLButtonElement>('[data-cell="0"]').click();
          await drawn();
          if (!document.querySelector('.sheet-ways')) problems.push('no ways');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the ways moved the buttons`);
          main().click();
          await drawn();
          if (!document.querySelector('.sheet-cell.is-because')) problems.push('no hint');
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
  await other.locator('.sheet-bar .is-main').click();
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
  await expect(page.locator('.sheet-rival')).toBeVisible();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 9, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.sheet-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
