import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX, packMarks } from '../src/apps/tents-and-trees/puzzle.ts';
import {
  createPuzzle,
  kindOf,
  ruledOut,
  startMarks,
  type Puzzle,
} from '../src/apps/tents-and-trees/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/tents-and-trees';
const KEY = 'lumi.webgames.tents-and-trees.v1';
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
  page.locator('.camp-game').getByRole('button', { name, exact: true }).click();
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const marks = async (page: Page): Promise<string> => (await state(page)).marks;
/** The squares that are still white at the start. */
const openOf = (puzzle: Puzzle) => {
  const out = ruledOut(puzzle, startMarks(puzzle));
  return [...startMarks(puzzle).keys()].filter((at) => !out.has(at) && !puzzle.trees.includes(at));
};

/** A link to one certain puzzle, for tests that need something to be on the board. */
const linkTo = (size: number, level: 'easy' | 'hard', seed: number) =>
  PATH + challengeFragment(LINK_PREFIX, { kind: kindOf(size, level), seed, time: 9_000, hints: 0 });

async function puzzleOf(page: Page): Promise<Puzzle> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed);
}

async function choose(page: Page, size: number, level: 'easy' | 'hard') {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(size, level));
}

/** Put up every tent that is missing, with one tap each. */
async function solve(page: Page) {
  const { solution } = await puzzleOf(page);
  const now = await marks(page);
  for (const at of solution) if (now[at] !== '2') await cell(page, at).click();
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

test('a tap gives a tent, grass and nothing in turn, and Undo goes back', async ({ page }) => {
  await open(page);
  await expect(page.locator('.camp-news')).toHaveText('Tap once for a tent, twice for grass.');
  const start = await marks(page);
  const [at] = openOf(await puzzleOf(page));
  for (const [sign, name] of [
    ['2', 'Tent'],
    ['1', 'Grass'],
    ['0', 'Empty'],
  ]) {
    await cell(page, at).click();
    expect((await marks(page))[at]).toBe(sign);
    await expect(cell(page, at)).toHaveAttribute('aria-label', new RegExp(`\\. ${name}$`));
    await expect(page.locator('.camp-said')).toHaveText(new RegExp(`\\. ${name}\\.$`));
  }
  expect(await marks(page)).toBe(start);
  await press(page, 'Undo');
  expect((await marks(page))[at]).toBe('1');
  await expect(page.locator('.camp-said')).toHaveText(/^Undo\. Row .* Grass\.$/);
  for (let step = 0; step < 2; step++) await press(page, 'Undo');
  expect(await marks(page)).toBe(start);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('trees stay, a tent lays grass around it, and a full row turns pale', async ({ page }) => {
  await open(page);
  const { trees, size, counts, solution } = await puzzleOf(page);
  await expect(page.locator('.camp-cell.is-tree')).toHaveCount(trees.length);
  await cell(page, trees[0]).click();
  await page.keyboard.press('t');
  await page.keyboard.press('x');
  expect(await marks(page)).toMatch(/^0+$/);
  await expect(page.locator('.camp-said')).toHaveText('');
  const white = page.locator('.camp-cell:not(.is-tree, .is-grass)');
  const before = await white.count();
  const row = counts.findIndex((count, line) => line < size && count > 0);
  const own = solution.filter((at) => Math.floor(at / size) === row);
  for (const at of own) await cell(page, at).click();
  expect(await white.count()).toBeLessThan(before);
  await expect(page.locator(`[data-line="${row}"]`)).toHaveClass(/is-met/);
  await expect(cell(page, own[0])).toHaveAttribute(
    'aria-label',
    new RegExp(`^Row ${row + 1} \\(${own.length}/${own.length}\\), Column \\d+ \\(\\d/\\d\\)\\. Tent$`),
  );
});

test('a stroke lays grass, and never on trees or tents', async ({ page }) => {
  await open(page, linkTo(10, 'easy', 1));
  const puzzle = await puzzleOf(page);
  const { size, trees } = puzzle;
  const open10 = openOf(puzzle);
  // The row with the most to draw.
  const rowOf = (at: number) => Math.floor(at / size);
  const row = Array.from({ length: size }, (_, index) => index).toSorted(
    (one, two) =>
      open10.filter((at) => rowOf(at) === two).length - open10.filter((at) => rowOf(at) === one).length,
  )[0];
  const white = open10.filter((at) => rowOf(at) === row);
  await cell(page, white[0]).click();
  const before = await marks(page);
  // Start on a white square that the tent has left white, and go to both ends.
  const from = page
    .locator('.camp-cell:not(.is-tree, .is-grass)')
    .filter({ hasNot: page.locator('.camp-tent') });
  const left = (
    await from.evaluateAll((all) => all.map((one) => Number((one as HTMLElement).dataset.cell)))
  ).filter((at) => rowOf(at) === row);
  const centre = async (at: number) => {
    const box = (await cell(page, at).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  expect(left.length).toBeGreaterThan(0);
  await page.mouse.move(...(await centre(left[0])));
  await page.mouse.down();
  for (const at of [row * size, row * size + size - 1]) {
    await page.mouse.move(...(await centre(at)), { steps: 6 });
  }
  await page.mouse.up();
  const after = await marks(page);
  expect(after[white[0]]).toBe('2');
  for (const tree of trees) expect(after[tree]).toBe('0');
  for (const at of left) expect(after[at]).toBe('1');
  for (const [at, sign] of [...after].entries()) if (rowOf(at) !== row) expect(sign).toBe(before[at]);
  // One stroke is one step back.
  await press(page, 'Undo');
  expect(await marks(page)).toBe(before);
});

test('a press that leaves the map is no tap', async ({ page }) => {
  await open(page);
  const { size, trees } = await puzzleOf(page);
  const at = Array.from({ length: size }, (_, row) => row * size).find((edge) => !trees.includes(edge))!;
  const box = (await cell(page, at).boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(Math.max(1, box.x - 40), box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(await marks(page)).toMatch(/^0+$/);
});

test('tents that break a rule are marked, said and read out', async ({ page }) => {
  await open(page);
  const { size, trees, counts } = await puzzleOf(page);
  const line = (at: number) => [Math.floor(at / size), size + (at % size)];
  // A square without a tree beside it, in a row and a column that do want tents.
  const far = [...Array(size * size).keys()].find(
    (at) =>
      !trees.includes(at) &&
      line(at).every((one) => counts[one] > 0) &&
      trees.every((tree) => {
        const [down, right] = [line(at)[0] - line(tree)[0], line(at)[1] - line(tree)[1]];
        return Math.abs(down) + Math.abs(right) !== 1;
      }),
  )!;
  await cell(page, far).click();
  await expect(cell(page, far)).toHaveClass(/is-clash/);
  await expect(page.locator('.camp-news')).toContainText('no tree of their own');
  await expect(page.locator('.camp-said')).toContainText('no tree of their own');
  // It is grass anyway, so the second tap only takes the tent away.
  await cell(page, far).click();
  expect(await marks(page)).toMatch(/^0+$/);
  await expect(page.locator('.camp-said')).toHaveText(/Grass\.$/);
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page, linkTo(10, 'hard', 27));
  const heightOf = async () => (await page.locator('.camp-bar').boundingBox())!.height;
  const height = await heightOf();
  const reasons = new Set<string>();
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    const before = await marks(page);
    await press(page, 'Hint');
    const { hint, marks: same } = await state(page);
    reasons.add(hint.reason);
    expect(same).toBe(before);
    for (const at of hint.adds) {
      await expect(cell(page, at)).toHaveClass(/is-hint/);
      await expect(cell(page, at)).toHaveAttribute(
        'aria-label',
        new RegExp(`Hint: ${hint.isTent ? 'Tent' : 'Grass'}$`),
      );
    }
    await expect(page.locator('.camp-cell.is-because')).toHaveCount(hint.cells.length);
    await expect(page.locator('.camp-counts .is-because')).toHaveCount(hint.line === null ? 0 : 1);
    expect(await heightOf()).toBe(height);
    await press(page, 'Do it');
    for (const at of hint.adds) expect((await marks(page))[at]).toBe(hint.isTent ? '2' : '1');
  }
  expect([...reasons]).toEqual(expect.arrayContaining(['tree', 'room']));
  await press(page, 'New puzzle');

  // A wrong tent comes before everything else, and the hint takes it away.
  const puzzle = await puzzleOf(page);
  const before = await marks(page);
  const at = openOf(puzzle).find((one) => !puzzle.solution.includes(one))!;
  await cell(page, at).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'wrong', adds: [at] });
  await expect(page.locator('.camp-news')).toContainText('This mark is wrong.');
  await expect(cell(page, at)).toHaveClass(/is-wrong/);
  await press(page, 'Do it');
  expect(await marks(page)).toBe(before);
});

test('a tap on a hinted square takes what it shows, and a tap elsewhere is possible', async ({
  page,
}) => {
  await open(page, linkTo(8, 'hard', 1));
  const seen = new Set<boolean>();
  for (let step = 0; step < 60 && seen.size < 2; step++) {
    await press(page, 'Hint');
    const { hint } = await state(page);
    seen.add(hint.isTent);
    await cell(page, hint.adds[0]).click();
    expect((await marks(page))[hint.adds[0]]).toBe(hint.isTent ? '2' : '1');
  }
  expect(seen.size).toBe(2);
  await press(page, 'New puzzle');
  await press(page, 'Hint');
  const { hint } = await state(page);
  const other = openOf(await puzzleOf(page)).find((at) => !hint.adds.includes(at))!;
  await cell(page, other).click();
  expect((await marks(page))[other]).toBe('2');
  expect((await state(page)).hint).toBeNull();
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 6, 'hard');
  // The clock starts with the first tap.
  await cell(page, (await puzzleOf(page)).solution[0]).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.camp-result')).toBeFocused();
  await expect(page.locator('.camp-result')).toContainText('New best time!');
  // The finished board does not change any more.
  const done = await marks(page);
  await cell(page, (await puzzleOf(page)).solution[0]).click();
  expect(await marks(page)).toBe(done);
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Tents and Trees\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.camp-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.camp-result')).toContainText('<');
    await expect(friend.locator('.camp-result')).not.toContainText('New best time!');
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
  expect(await marks(page)).toBe(packMarks(startMarks(await puzzleOf(page))));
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
  await expect(page.locator('.camp-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Tents and Trees #1\n8 × 8 · Easy\n');

  // The next day brings a new, hard one.
  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).kind).toBe(kindOf(8, 'hard'));
  for (let step = 0; step < EVERY_HINT && (await state(page)).mode === 'playing'; step++) {
    await page.locator('.camp-bar .is-main').click();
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
  await expect(page.locator('.camp-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, `${PATH}#t=v1.broken`);
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many signs as there are squares, but with a tent on every tree.
  const board = { kind: 0, seed: 1, marks: '2'.repeat(36), time: 5, hints: 0, rival: null };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [KEY, JSON.stringify({ kind: 0, last: 'free', free: { 0: board } })],
  );
  await open(page);
  expect(await marks(page)).toBe(packMarks(startMarks(await puzzleOf(page))));
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { size, trees, solution } = await puzzleOf(page);
  const [first] = openOf(await puzzleOf(page));
  await cell(page, first).focus();
  for (const [name, sign] of [
    ['Space', '2'],
    ['x', '1'],
    ['t', '2'],
    ['Backspace', '0'],
  ]) {
    await page.keyboard.press(name);
    expect((await marks(page))[first]).toBe(sign);
  }
  // Tab leaves the board, and comes back to the same square.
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
      if ((await state(page)).mode === 'solved') break;
      await expect(cell(page, at)).toBeFocused();
      if (solution.includes(at)) await page.keyboard.press('t');
      else if (trees.includes(at)) await page.keyboard.press('Enter');
      if (step < size - 1) await page.keyboard.press(row % 2 ? 'ArrowLeft' : 'ArrowRight');
    }
    if (row < size - 1) await page.keyboard.press('ArrowDown');
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.camp-result')).toBeFocused();
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    // Every language starts afresh, or the hints would finish the same puzzle.
    await page.addInitScript(() => localStorage.clear());
    for (const { id } of localesOf('tents-and-trees').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}tents-and-trees`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.camp-game');
        const main = () => find<HTMLButtonElement>('.camp-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="10"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.camp-cell').getBoundingClientRect().width < 27) problems.push('small cells');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.camp-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.camp-cell.is-hint')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 200) problems.push(`${spacing}: the bar is ${before} px high`);
          for (const number of game.querySelectorAll('.camp-counts span')) {
            if (number.scrollWidth > number.clientWidth + 1)
              problems.push(`${spacing}: a number is cut`);
          }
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

for (const [width, height] of [
  [1440, 900],
  [1366, 768],
]) {
  test(`in full screen the whole map fits ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await choose(page, 10, 'easy');
    const box = async () => (await page.locator('.camp-map').boundingBox())!;
    const before = await box();
    expect(before.height).toBeLessThan(620);
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
    // The map takes the room there is: more on the large screen, less on the low one.
    await expect.poll(async () => (await box()).height).not.toBe(before.height);
    const full = await box();
    expect(full.height > before.height).toBe(height === 900);
    expect(full.y).toBeGreaterThanOrEqual(0);
    const bar = (await page.locator('.camp-bar').boundingBox())!;
    expect(full.y + full.height).toBeLessThanOrEqual(bar.y + 1);
    await page.keyboard.press('Escape');
  });
}
