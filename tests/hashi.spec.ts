import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/hashi/puzzle.ts';
import { createPuzzle, isBlocked, kindOf, startBridges, type Puzzle } from '../src/apps/hashi/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const KEY = 'lumi.webgames.hashi.v1';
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
  expect((await page.goto(path || '/webgames/hashi'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.lake-game').getByRole('button', { name, exact: true }).click();
const island = (page: Page, index: number) => page.locator(`[data-island="${index}"]`);
const bridges = async (page: Page): Promise<string> => (await state(page)).bridges;

async function puzzleOf(page: Page): Promise<Puzzle> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed);
}

async function choose(page: Page, width: number, level: 'easy' | 'hard') {
  await page.locator(`[data-size-choice="${width}"]`).click();
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(width, level));
}

const middle = async (page: Page, index: number) => {
  const box = (await island(page, index).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, side: box.width };
};

/** Build what is missing, one tap on each of the two islands for each bridge. */
async function solve(page: Page) {
  const { links, solution } = await puzzleOf(page);
  const now = await bridges(page);
  for (const [link, count] of solution.entries()) {
    for (let built = Number(now[link]); built < count; built++) {
      await island(page, links[link].from).click();
      await island(page, links[link].to).click();
    }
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

test('two taps, a swipe and a tap on the water build, and Undo takes back', async ({ page }) => {
  await open(page);
  // The first two islands see each other, and both numbers allow two bridges.
  await island(page, 0).click();
  await expect(island(page, 0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.lake-way')).not.toHaveCount(0);
  await island(page, 1).click();
  expect((await bridges(page))[0]).toBe('1');
  await expect(island(page, 0)).toHaveAttribute('aria-label', 'Row 1, Column 1. Bridges: 1 / 3');

  const [from, to] = [await middle(page, 0), await middle(page, 1)];
  // The direction is enough: the finger does not have to reach the other island.
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + from.side, from.y + 6, { steps: 4 });
  await expect(page.locator('.lake-way.is-pointed')).toHaveCount(1);
  await page.mouse.up();
  expect((await bridges(page))[0]).toBe('2');
  // A third time there are none again.
  await page.mouse.click((from.x + to.x) / 2, from.y);
  expect((await bridges(page))[0]).toBe('0');
  await press(page, 'Undo');
  expect((await bridges(page))[0]).toBe('2');

  // A finger that comes back has changed its mind, and does not choose the island either.
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + from.side, from.y, { steps: 3 });
  await page.mouse.move(from.x, from.y, { steps: 3 });
  await page.mouse.up();
  expect((await bridges(page))[0]).toBe('2');
  await expect(island(page, 0)).toHaveAttribute('aria-pressed', 'false');
  await press(page, 'Undo');
  await press(page, 'Undo');
  expect(await bridges(page)).toMatch(/^0+$/);
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
});

test('a bridge never crosses another one, and the game says why', async ({ page }) => {
  await open(page);
  await choose(page, 8, 'easy');
  const puzzle = await puzzleOf(page);
  const link = puzzle.crossings.findIndex((others) => others.length > 0);
  // Not every puzzle has two places that cross, so a link brings one that has.
  let seed = puzzle.seed;
  let found = { puzzle, link };
  while (found.link < 0) {
    const other = createPuzzle(puzzle.kind, ++seed);
    found = { puzzle: other, link: other.crossings.findIndex((others) => others.length > 0) };
  }
  await page.goto('about:blank');
  const sent = { kind: found.puzzle.kind, seed: found.puzzle.seed, time: 100, hints: 0 };
  await open(page, '/webgames/hashi' + challengeFragment(LINK_PREFIX, sent));
  const { links, crossings } = found.puzzle;
  const build = async (index: number) => {
    await island(page, links[index].from).click();
    await island(page, links[index].to).click();
  };
  const crossing = crossings[found.link][0];
  await build(found.link);
  await build(crossing);
  await expect(page.locator('.lake-news')).toContainText('Another bridge is in the way.');
  const built = [...(await bridges(page))].map(Number);
  expect(built).toEqual(startBridges(found.puzzle).with(found.link, 1));
  expect(isBlocked(found.puzzle, built, crossing)).toBe(true);
});

test('a finger swipes on an island and moves the page on the water', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 640 },
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await open(page);
    await choose(page, 10, 'easy');
    const { islands, links } = await puzzleOf(page);
    const touch = await context.newCDPSession(page);
    const swipe = async (start: { x: number; y: number }, right: number, down: number) => {
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', step = 0) =>
        touch.send('Input.dispatchTouchEvent', {
          type,
          touchPoints:
            type === 'touchEnd'
              ? []
              : [{ x: start.x + (right * step) / 6, y: start.y + (down * step) / 6 }],
        });
      await send('touchStart');
      for (let step = 1; step <= 6; step++) await send('touchMove', step);
      await send('touchEnd');
    };
    const link = links.findIndex(({ isRow }) => !isRow);
    await island(page, links[link].from).scrollIntoViewIfNeeded();
    const top = await middle(page, links[link].from);
    await swipe(top, 0, top.side * 1.5);
    await expect.poll(async () => (await bridges(page))[link]).toBe('1');

    // The middle of a cell without an island and far from any.
    const isWater = (row: number, column: number) =>
      islands.every((one) => Math.abs(one.row - row) + Math.abs(one.column - column) > 1);
    const box = (await page.locator('.lake-board').boundingBox())!;
    const side = box.width / 10;
    const cell = Array.from({ length: 140 }, (_, at) => [Math.floor(at / 10), at % 10]).find(
      ([row, column]) => {
        const y = box.y + (row + 0.5) * side;
        return isWater(row, column) && y > 160 && y < 440;
      },
    )!;
    const before = await bridges(page);
    const scrolled = await page.evaluate(() => window.scrollY);
    await swipe({ x: box.x + (cell[1] + 0.5) * side, y: box.y + (cell[0] + 0.5) * side }, 0, -140);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(scrolled + 40);
    expect(await bridges(page)).toBe(before);
  } finally {
    await context.close();
  }
});

test('a hint gives its reason first and is carried out second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  await choose(page, 8, 'hard');
  // The page may scroll to show the hint; the bar itself must keep its height.
  const heightOf = async () => (await page.locator('.lake-bar').boundingBox())!.height;
  const height = await heightOf();
  await press(page, 'Hint');
  const first = await state(page);
  expect(first).toMatchObject({ bridges: '0'.repeat(first.links.length), hints: 1 });
  await expect(page.locator('.lake-news')).toContainText(/Row \d+, Column \d+ – Row \d+.*Bridges: \d/);
  await expect(page.locator('.lake-bridge.is-hint')).not.toHaveCount(0);
  await expect(page.locator('.lake-island.is-because')).toHaveCount(first.hint.islands.length);
  expect(await heightOf()).toBe(height);
  await press(page, 'Do it');
  const second = await state(page);
  expect(second.hint).toBeNull();
  for (const { link, count } of first.hint.adds) expect(second.bridges[link]).toBe(String(count));

  // A wrong bridge comes before everything else, and the hint takes it away.
  const { solution, links, crossings, islands } = await puzzleOf(page);
  const wrong = solution.findIndex(
    (count, link) =>
      !count &&
      crossings[link].every((other) => second.bridges[other] === '0') &&
      islands[links[link].from].need > 0,
  );
  await island(page, links[wrong].from).click();
  await island(page, links[wrong].to).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({
    reason: 'wrong',
    adds: [{ link: wrong, count: -1 }],
  });
  await expect(page.locator('.lake-news')).toContainText('This bridge is wrong.');
  await expect(page.locator('.lake-bridge.is-wrong')).toHaveCount(1);
  await press(page, 'Do it');
  expect(await bridges(page)).toBe(second.bridges);
});

test('a finished puzzle keeps its time, and a link sends the same one to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 7, 'hard');
  const { links } = await puzzleOf(page);
  await island(page, links[0].from).click();
  await island(page, links[0].to).click();
  await press(page, 'Undo');
  await page.evaluate(() => window.advanceTime?.(83_000));
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.lake-result')).toBeFocused();
  await expect(page.locator('.lake-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved).toMatchObject({ best: { [kindOf(7, 'hard')]: time } });
  expect(saved.free[kindOf(7, 'hard')]).toBeUndefined();

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Hashi\n7 × 7 · Hard\nTime: 1:\d\d\nHints used: 0\nhttp/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.lake-rival')).toContainText('Friend: 1:');
    await solve(friend);
    await expect(friend.locator('.lake-result')).toContainText('<');
    await expect(friend.locator('.lake-result')).not.toContainText('New best time!');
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
  const before = await bridges(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ kind, seed, bridges: before, hints: 1 });
  expect((await state(page)).time).toBeGreaterThanOrEqual(6_000);

  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await island(page, 0).click();
  await press(page, 'New puzzle');
  // The player's own puzzle is still there.
  await expect.poll(async () => (await state(page)).seed).toBe(seed);
  expect(await state(page)).toMatchObject({ daily: null, bridges: before });

  const sent = { kind: 2, seed: 5, time: 100, hints: 0 };
  await page.evaluate((hash) => void (location.hash = hash), challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).seed).toBe(5);
  await press(page, 'Hint');
  await press(page, 'Do it');
  const theirs = await bridges(page);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ seed: 5, bridges: theirs, rival: { time: 100 } });
  await page.goBack();
  await expect.poll(async () => (await state(page)).rival).toBeNull();
  await choose(page, 10, 'hard');
  expect(await state(page)).toMatchObject({ seed, bridges: before });
  // A new puzzle gives the old one up.
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).seed).not.toBe(seed);
  expect(await bridges(page)).toMatch(/^0+$/);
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
  const before = await bridges(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject({ mode: 'playing', bridges: before, hints: 1 });
  await solve(page);
  await expect(page.locator('.lake-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Hashi #1\n8 × 11 · Easy\n');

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
    await page.locator('.lake-bar .is-main').click();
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
  await open(page, '/webgames/hashi' + challengeFragment(LINK_PREFIX, sent));
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await expect(page.locator('.lake-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link and damaged storage open a normal puzzle', async ({ page }) => {
  await open(page, '/webgames/hashi#h=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // As many digits as there are places, but two bridges on islands with a 1.
  const { links } = createPuzzle(0, 1);
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [
      KEY,
      JSON.stringify({
        kind: 0,
        last: 'free',
        free: {
          0: { kind: 0, seed: 1, marks: '2'.repeat(links.length), time: 5, hints: 0, rival: null },
        },
      }),
    ],
  );
  await open(page);
  expect(await bridges(page)).toMatch(/^0+$/);
});

test('a puzzle can be finished with the keyboard alone', async ({ page }) => {
  await open(page);
  const { islands, links, solution } = await puzzleOf(page);
  await island(page, 0).focus();
  // Enter on two islands builds, and Escape lets go of the first one.
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(island(page, 0)).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowRight');
  await expect(island(page, 1)).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await bridges(page))[0]).toBe('1');
  await expect(page.locator('.lake-said')).toHaveText('Row 1, Column 1 – Row 1, Column 5. Bridges: 1');
  await expect(island(page, 0)).toHaveAttribute(
    'aria-description',
    'Row 1, Column 5: 1; Row 3, Column 1: 0',
  );

  // Walk to each island over the places for bridges, and build with Shift and an arrow.
  let at = 1;
  const walk = async (goal: number) => {
    const cameFrom = new Map<number, { island: number; key: string }>([[at, { island: at, key: '' }]]);
    for (const [one] of cameFrom) {
      for (const { from, to, isRow } of links) {
        const [next, key] =
          from === one
            ? [to, isRow ? 'ArrowRight' : 'ArrowDown']
            : [from, isRow ? 'ArrowLeft' : 'ArrowUp'];
        if ((from === one || to === one) && !cameFrom.has(next))
          cameFrom.set(next, { island: one, key });
      }
    }
    const keys: string[] = [];
    for (let one = goal; one !== at; one = cameFrom.get(one)!.island) {
      keys.unshift(cameFrom.get(one)!.key);
    }
    for (const key of keys) await page.keyboard.press(key);
    await expect(island(page, goal)).toBeFocused();
    at = goal;
  };
  expect(islands.length).toBe(12);
  for (const [link, count] of solution.entries()) {
    const built = Number((await bridges(page))[link]);
    if (built >= count) continue;
    await walk(links[link].from);
    for (let left = count - built; left > 0; left--) {
      await page.keyboard.press(links[link].isRow ? 'Shift+ArrowRight' : 'Shift+ArrowDown');
    }
  }
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.lake-result')).toBeFocused();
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
  expect(await bridges(other)).toBe(await bridges(page));
  await press(other, 'Hint');
  await other.evaluate(() => window.advanceTime?.(90_000));
  await press(other, 'Do it');
  const after = await bridges(other);
  await expect.poll(() => bridges(page)).toBe(after);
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
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}hashi`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.lake-game');
        const main = () => find<HTMLButtonElement>('.lake-bar .is-main');
        find<HTMLButtonElement>('[data-size-choice="10"]').click();
        await drawn();
        const problems: string[] = [];
        if (find('.lake-island').getBoundingClientRect().width < 30) problems.push('small islands');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.lake-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.lake-bridge.is-hint')) problems.push('no hint');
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
  await other.locator('.lake-bar .is-main').click();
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
  await expect(page.locator('.lake-rival')).toBeVisible();
  expect((await state(page)).time).toBeGreaterThanOrEqual(30_000);
});

test('the largest board fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 10, 'easy');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const box = (await page.locator('.lake-board').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
