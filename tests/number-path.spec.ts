import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/number-path/puzzle.ts';
import { edgeBetween } from '../src/apps/number-path/grid.ts';
import {
  applyHint,
  createPuzzle,
  hintFor,
  kindOf,
  linesAlong,
  noLines,
  packLines,
  type Puzzle,
} from '../src/apps/number-path/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const KEY = 'lumi.webgames.number-path.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 1, 12);

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/number-path'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.wire-game').getByRole('button', { name, exact: true }).click();
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const lines = async (page: Page): Promise<string> => (await state(page)).lines;

async function puzzleOf(page: Page): Promise<Puzzle> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed);
}

/** Drag through the middles of these cells. With few `steps` the finger is so quick that it skips some. */
async function drag(page: Page, cells: readonly number[], steps = 4) {
  await cell(page, cells[0]).scrollIntoViewIfNeeded();
  const box = (await page.locator('.wire-board').boundingBox())!;
  const size = Math.sqrt(await page.locator('.wire-cell').count());
  const middle = (at: number) =>
    [
      box.x + (((at % size) + 0.5) * box.width) / size,
      box.y + ((Math.floor(at / size) + 0.5) * box.height) / size,
    ] as const;
  await page.mouse.move(...middle(cells[0]));
  await page.mouse.down();
  for (const at of cells.slice(1)) await page.mouse.move(...middle(at), { steps });
  await page.mouse.up();
}

const solve = async (page: Page) => {
  await drag(page, (await puzzleOf(page)).path, 1);
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
};

async function choose(page: Page, size: number, level: 'easy' | 'hard') {
  await page.locator(`[data-size-choice="${size}"]`).click();
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(size, level));
}

const sendTo = (page: Page, kind: number, seed: number) =>
  page.evaluate(
    (hash) => void (location.hash = hash),
    challengeFragment(LINK_PREFIX, { kind, seed, time: 100, hints: 0 }),
  );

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

test('a drag draws, going back takes away, and one Undo takes back the whole drag', async ({ page }) => {
  await open(page);
  await expect(page.locator('.wire-news')).toHaveText('Drag from one square to the next to draw.');
  const { path, size } = await puzzleOf(page);
  const empty = await lines(page);
  const part = path.slice(0, 7);
  await drag(page, part);
  expect(await lines(page)).toBe(packLines(linesAlong(size, part)));
  await expect(page.locator('.wire-count')).toHaveText('7/36');
  // Back over two cells in the same drag, then on again.
  await drag(page, [path[6], path[5], path[4]]);
  expect(await lines(page)).toBe(packLines(linesAlong(size, part.slice(0, 5))));
  await press(page, 'Undo');
  expect(await lines(page)).toBe(packLines(linesAlong(size, part)));
  // From 1 along the line that is there, and on from its end.
  await drag(page, path.slice(0, 9));
  expect(await lines(page)).toBe(packLines(linesAlong(size, path.slice(0, 9))));
  await press(page, 'Undo');
  await press(page, 'Undo');
  expect(await lines(page)).toBe(empty);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );

  await drag(page, part);
  await press(page, 'Clear');
  expect(await lines(page)).toBe(empty);
  await press(page, 'Undo');
  expect(await lines(page)).toBe(packLines(linesAlong(size, part)));
});

/** A way over the board in cells, from the top left corner, with a mouse button held. */
async function slide(page: Page, points: readonly (readonly [x: number, y: number])[]) {
  await page.locator('.wire-board').scrollIntoViewIfNeeded();
  const box = (await page.locator('.wire-board').boundingBox())!;
  const size = Math.sqrt(await page.locator('.wire-cell').count());
  const at = ([x, y]: readonly [number, number]) =>
    [box.x + (x * box.width) / size, box.y + (y * box.height) / size] as const;
  await page.mouse.move(...at(points[0]));
  await page.mouse.down();
  for (const point of points.slice(1)) await page.mouse.move(...at(point), { steps: 6 });
  await page.mouse.up();
}

test('a slanting finger goes back along its line and is not lost at a border', async ({ page }) => {
  await open(page);
  const { numbers, size, walls } = await puzzleOf(page);
  const isFree = (...cells: number[]) =>
    cells.every((at, index) => {
      const edge = index ? edgeBetween(size, cells[index - 1], at) : 0;
      return !numbers[at] && edge !== null && !(index && walls.has(edge));
    });
  // Right and down, then straight back across the corner.
  const corner = [...numbers.keys()].find(
    (at) => at % size < size - 1 && isFree(at, at + 1, at + 1 + size),
  )!;
  const middle = (at: number) => [(at % size) + 0.5, Math.floor(at / size) + 0.5] as const;
  await slide(page, [corner, corner + 1, corner + 1 + size, corner].map(middle));
  expect((await state(page)).reached).toBe(0);
  await expect(page.locator('.wire-news')).toHaveText('Drag from one square to the next to draw.');

  // Along the lower border of a row the finger stays in that row.
  const row = [...numbers.keys()].find((at) => at % size < size - 2 && isFree(at, at + 1, at + 2))!;
  const [x, y] = middle(row);
  await slide(page, [
    [x, y],
    [x, y + 0.49],
    [x + 2, y + 0.49],
    [x + 2, y],
  ]);
  expect(await lines(page)).toBe(packLines(linesAlong(size, [row, row + 1, row + 2])));
  await press(page, 'Undo');
  expect((await state(page)).reached).toBe(0);
});

test('a line that ends on a number can be taken back from there', async ({ page }) => {
  await open(page);
  const { path, numbers, size } = await puzzleOf(page);
  const two = path.findIndex((at) => numbers[at] === 2);
  await drag(page, path.slice(0, two + 1));
  await drag(page, [path[two], path[two - 1]]);
  expect(await lines(page)).toBe(packLines(linesAlong(size, path.slice(0, two))));
});

test('a second finger changes nothing while the first one draws', async ({ page }) => {
  await open(page);
  const { path, size } = await puzzleOf(page);
  await page.locator('.wire-board').scrollIntoViewIfNeeded();
  const send = (type: string, pointerId: number, at: number) =>
    page.evaluate(
      ([type, pointerId, at, size]) => {
        const board = document.querySelector<HTMLElement>('.wire-board')!;
        // A made-up pointer cannot be captured.
        board.setPointerCapture = () => {};
        const box = board.getBoundingClientRect();
        board.dispatchEvent(
          new PointerEvent(type as string, {
            pointerId: pointerId as number,
            pointerType: 'touch',
            bubbles: true,
            isPrimary: pointerId === 1,
            clientX:
              box.x + ((((at as number) % (size as number)) + 0.5) * box.width) / (size as number),
            clientY:
              box.y +
              ((Math.floor((at as number) / (size as number)) + 0.5) * box.height) / (size as number),
          }),
        );
      },
      [type, pointerId, at, size] as const,
    );
  await send('pointerdown', 1, path[5]);
  await send('pointermove', 1, path[6]);
  await send('pointerdown', 2, path[20]);
  await send('pointermove', 2, path[21]);
  await send('pointerup', 2, path[21]);
  await send('pointermove', 1, path[7]);
  await send('pointercancel', 1, path[7]);
  expect(await lines(page)).toBe(packLines(linesAlong(size, path.slice(5, 8))));
  await press(page, 'Undo');
  expect((await state(page)).reached).toBe(0);
  // A finger that rests elsewhere on the page does not keep this one from drawing.
  await send('pointerdown', 3, path[5]);
  await send('pointermove', 3, path[6]);
  await send('pointerup', 3, path[6]);
  expect((await state(page)).reached).toBe(2);
});

test('overshooting the last number can be taken back in the same drag', async ({ page }) => {
  await open(page);
  const { path, size } = await puzzleOf(page);
  await drag(page, [...path.slice(-4), path.at(-2)!]);
  expect(await lines(page)).toBe(packLines(linesAlong(size, path.slice(-4, -1))));
});

test('the line can be drawn in pieces from anywhere, also by two taps', async ({ page }) => {
  await open(page);
  const { path, size } = await puzzleOf(page);
  await drag(page, path.slice(20));
  await drag(page, path.slice(0, 12).toReversed());
  await cell(page, path[14]).click();
  await cell(page, path[15]).click();
  expect((await state(page)).reached).toBe(36 - 20 + 12 + 2);
  // The same two again take it away.
  await cell(page, path[14]).click();
  expect((await state(page)).reached).toBe(28);
  await drag(page, path.slice(11, 21));
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  expect(await lines(page)).toBe(packLines(linesAlong(size, path)));
  await expect(page.locator('.wire-result')).toBeFocused();
  // Nothing can be drawn any more.
  await drag(page, path.slice(0, 3).toReversed());
  expect((await state(page)).mode).toBe('solved');
});

test('walls stop the line, and numbers out of order are marked', async ({ page }) => {
  await open(page);
  await choose(page, 7, 'easy');
  const puzzle = await puzzleOf(page);
  const [wall] = puzzle.walls;
  const from = wall >> 1;
  const to = wall % 2 ? from + puzzle.size : from + 1;
  const empty = await lines(page);
  await drag(page, [from, to]);
  expect(await lines(page)).toBe(empty);
  await expect(page.locator('.wire-news')).toHaveText('The line cannot go there.');
  await expect(page.locator('.wire-said')).toHaveText('The line cannot go there.');
  await expect(cell(page, from)).toHaveAttribute('aria-label', /Wall: .*(right|down)/);

  // A way from 1 to a number that is not 2, past no other one.
  const { numbers, size, walls } = puzzle;
  const start = numbers.indexOf(1);
  const ways = [[start]];
  const seen = new Set(ways[0]);
  let wrong: number[] | undefined;
  for (const way of ways) {
    const last = way.at(-1)!;
    if (numbers[last] > 2) wrong ??= way;
    if (numbers[last] > 1) continue;
    for (const next of numbers.keys()) {
      const edge = edgeBetween(size, last, next);
      if (edge === null || walls.has(edge) || seen.has(next)) continue;
      seen.add(next);
      ways.push([...way, next]);
    }
  }
  await drag(page, wrong!);
  await expect(page.locator('.wire-cell.is-clash')).toHaveCount(2);
  await expect(page.locator('.wire-news')).toHaveText('The numbers are not in order.');
  await expect(page.locator('.wire-said')).toContainText('The numbers are not in order.');
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  const hard = kindOf(8, 'hard');
  const seed = Array.from({ length: 50 }, (_, index) => index + 1).find((one) => {
    const puzzle = createPuzzle(hard, one);
    let now = noLines(puzzle);
    const met = new Set<string>();
    for (let hint = hintFor(puzzle, now); hint; hint = hintFor(puzzle, now)) {
      met.add(hint.reason);
      now = applyHint(now, hint);
    }
    return met.size === 4;
  })!;
  await sendTo(page, hard, seed);
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
  const heightOf = async () => (await page.locator('.wire-bar').boundingBox())!.height;
  const height = await heightOf();
  const says: Record<string, string> = {
    ways: 'leave only the dotted way.',
    early: 'would close the line too early.',
    order: 'breaks the order of the numbers.',
    trap: 'a square with a dashed border.',
  };
  const met = new Set<string>();
  while (met.size < 4) {
    const before = await lines(page);
    await press(page, 'Hint');
    const { hint, lines: same } = await state(page);
    expect(same).toBe(before);
    await expect(page.locator('.wire-news')).toContainText(says[hint.reason]);
    await expect(page.locator('.wire-next')).toHaveCount(hint.edges.length);
    await expect(page.locator('.is-stuck')).toHaveCount(hint.because.length);
    await expect(cell(page, hint.cell)).toHaveAttribute('aria-label', /Hint: (up|down|left|right)/);
    expect(await heightOf()).toBe(height);
    met.add(hint.reason);
    await press(page, 'Do it');
    expect(await lines(page)).not.toBe(before);
  }

  // A wrong piece comes before everything else, and the hint takes it away.
  await press(page, 'Clear');
  const puzzle = await puzzleOf(page);
  const answer = linesAlong(8, puzzle.path);
  const wrong = [...puzzle.numbers.keys()].find(
    (at) => at % 8 < 7 && !answer[2 * at] && !puzzle.walls.has(2 * at),
  )!;
  const empty = await lines(page);
  await drag(page, [wrong, wrong + 1]);
  expect(await lines(page)).not.toBe(empty);
  await press(page, 'Hint');
  await expect(page.locator('.wire-news')).toHaveText('This piece of the line is wrong.');
  await expect(page.locator('.wire-wrong')).toHaveCount(1);
  await press(page, 'Do it');
  expect(await lines(page)).toBe(empty);
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { path, size } = await puzzleOf(page);
  const arrow = (from: number, to: number) =>
    to === from + 1 ? 'ArrowRight' : to === from - 1 ? 'ArrowLeft' : to > from ? 'ArrowDown' : 'ArrowUp';
  // The Tab stop is number 1.
  await expect(page.locator('.wire-cell[tabindex="0"]')).toHaveAttribute('data-cell', String(path[0]));
  await cell(page, path[0]).focus();
  // Two squares with Space, and then the rest with Shift.
  await page.keyboard.press('Space');
  await page.keyboard.press(arrow(path[0], path[1]));
  expect((await state(page)).reached).toBe(0);
  await page.keyboard.press('Space');
  expect(await lines(page)).toBe(packLines(linesAlong(size, path.slice(0, 2))));
  for (let index = 2; index < path.length; index++) {
    await page.keyboard.press(`Shift+${arrow(path[index - 1], path[index])}`);
    if (index < path.length - 1) await expect(cell(page, path[index])).toBeFocused();
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.wire-result')).toBeFocused();
});

test('a finger draws on a phone without scrolling the page', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 320, height: 640 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    await open(page);
    const { path, size } = await puzzleOf(page);
    await page.locator('.wire-board').scrollIntoViewIfNeeded();
    const box = (await page.locator('.wire-board').boundingBox())!;
    const before = await page.evaluate(() => window.scrollY);
    const client = await context.newCDPSession(page);
    const at = (place: number) => ({
      x: box.x + (((place % size) + 0.5) * box.width) / size,
      y: box.y + ((Math.floor(place / size) + 0.5) * box.height) / size,
    });
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(path[0])] });
    for (const place of path.slice(1)) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(place)] });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await state(page)).mode).toBe('solved');
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - before)).toBeLessThan(300);
  } finally {
    await context.close();
  }
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 6, 'hard');
  await drag(page, (await puzzleOf(page)).path.slice(0, 3));
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.wire-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(6, 'hard')]: time } });

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Number Path\n6 × 6 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    const link = text.split('\n').at(-1)!;
    await open(friend, link);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.wire-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.wire-result')).toContainText('<');
    // The puzzle in the link stays on the device.
    const secret = new URL(link).hash.slice(LINK_PREFIX.length);
    expect(requests.filter((request) => request.includes(secret))).toEqual([]);
  } finally {
    await context.close();
  }
});

test('unfinished puzzles come back, and the daily one counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await choose(page, 8, 'easy');
  await drag(page, (await puzzleOf(page)).path.slice(3, 9));
  const { seed } = await state(page);
  const mine = await lines(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ seed, lines: mine });

  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject(dailyPuzzleOf(dayNumber(NOON)));
  await solve(page);
  await expect(page.locator('.wire-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Number Path #1\n7 × 7 · Easy\n');
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
  expect(await lines(page)).toBe(mine);

  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).kind).toBe(kindOf(7, 'hard'));
  await solve(page);
  expect((await state(page)).streak).toBe(2);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/number-path#n=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many digits as there are squares, but the lines make a ring with a tail.
  const marks = '3300001' + '0'.repeat(29);
  const board = { kind: 0, seed: 1, marks, time: 5, hints: 0, rival: null };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [KEY, JSON.stringify({ kind: 0, last: 'free', free: { 0: board } })],
  );
  await open(page);
  expect(await lines(page)).toBe('0'.repeat(36));
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    // Every language starts afresh, or the hints would finish the same puzzle.
    await page.addInitScript(() => localStorage.clear());
    for (const { id } of localesOf('number-path').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}number-path`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.wire-game');
        const main = () => find<HTMLButtonElement>('.wire-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="8"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.wire-cell').getBoundingClientRect().width < 37) problems.push('small squares');
        for (const number of document.querySelectorAll<HTMLElement>('.is-number span')) {
          if (number.scrollWidth > number.clientWidth)
            problems.push(`${number.textContent} is too wide`);
          // Digits without a font are drawn as boxes, which are as wide as they are high.
          const width = number.textContent.length * parseFloat(getComputedStyle(number).fontSize);
          if (!/^[0-9]+$/.test(number.textContent) && width > number.clientWidth) {
            problems.push(`${number.textContent} is too wide as boxes`);
          }
        }
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.wire-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.wire-next')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 215) problems.push(`${spacing}: the bar is ${before} px high`);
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

test('the largest board fits a computer screen in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 8, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.wire-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
