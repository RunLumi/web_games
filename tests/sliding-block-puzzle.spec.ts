import { test, expect, type Page } from '@playwright/test';
import { createPuzzle, dailyPuzzleOf, LINK_PREFIX } from '../src/apps/sliding-block-puzzle/puzzle.ts';
import { reachOf, shortestWay } from '../src/apps/sliding-block-puzzle/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/sliding-block-puzzle';
const KEY = 'lumi.webgames.sliding-block-puzzle.v1';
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
  page.locator('.lock-game').getByRole('button', { name, exact: true }).click();
const boat = (page: Page, index: number) => page.locator(`[data-boat="${index}"]`);

/** A link to one certain board. */
const linkTo = (kind: number, seed: number, turns = 99) =>
  PATH + challengeFragment(LINK_PREFIX, { kind, seed, time: 9_000, hints: 0, turns });

/** Drag a boat by this many cells along its line. */
async function drag(page: Page, index: number, by: number) {
  const { boats } = await state(page);
  // A boat can lie under the bar with the buttons.
  await boat(page, index).evaluate((found) => found.scrollIntoView({ block: 'center' }));
  await settled(page);
  const box = (await boat(page, index).boundingBox())!;
  const { isAcross, length } = boats[index];
  const cell = (isAcross ? box.width : box.height) / length;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(isAcross ? x + by * cell : x, isAcross ? y : y + by * cell, { steps: 4 });
  await page.mouse.up();
}
/** No boat is gliding any more. */
const settled = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      document
        .querySelector('.lock-basin')!
        .getAnimations({ subtree: true })
        .map(({ finished }) => finished.catch(() => null)),
    ).then(() => null),
  );

/** Make the moves of a shortest way with the arrow keys, without the Hint button. */
async function solve(page: Page) {
  const { boats, places } = await state(page);
  const now = [...places];
  for (const { boat: index, to } of shortestWay(boats, places)!) {
    const by = to - now[index];
    const keys = boats[index].isAcross ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    await boat(page, index).focus();
    for (let step = 0; step < Math.abs(by); step++) await page.keyboard.press(keys[by > 0 ? 1 : 0]);
    now[index] = to;
  }
  expect((await state(page)).mode).toBe('solved');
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

test('a boat follows the finger, stops at the next one and counts as one move', async ({ page }) => {
  await open(page);
  const { boats, places, fewest } = await state(page);
  await expect(page.locator('.lock-count')).toContainText(`Fewest possible moves: ${fewest}`);
  const index = boats.findIndex((_: unknown, one: number) => {
    const [first, last] = reachOf(boats, places, one);
    return last > first;
  });
  const [first, last] = reachOf(boats, places, index);
  const end = last > places[index] ? last : first;
  // Far too far: it stops where it has to.
  await drag(page, index, end > places[index] ? 9 : -9);
  let now = await state(page);
  expect(now.places[index]).toBe(end);
  expect(now.moves).toBe(1);
  await expect(page.locator('.lock-moves')).toHaveText('1');
  await expect(page.locator('.lock-said')).toContainText(/Row \d.*Column \d/);
  // All the way back is no move at all.
  await drag(page, index, places[index] - end);
  now = await state(page);
  expect(now).toMatchObject({ places, moves: 0 });
  // A finger that hardly moved has tapped: the boat goes as far as it can.
  await boat(page, index).click();
  expect((await state(page)).moves).toBe(1);
  expect((await state(page)).places).not.toEqual(places);
  await press(page, 'Undo');
  expect(await state(page)).toMatchObject({ places, moves: 0 });
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
});

test('a blocked boat does not move, and arrows work only along its line', async ({ page }) => {
  await open(page);
  const { boats, places } = await state(page);
  const stuck = boats.findIndex((_: unknown, one: number) => {
    const [first, last] = reachOf(boats, places, one);
    return first === last;
  });
  expect(stuck).toBeGreaterThanOrEqual(0);
  await drag(page, stuck, 2);
  await boat(page, stuck).click();
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' ']) {
    await page.keyboard.press(key);
  }
  expect(await state(page)).toMatchObject({ places, moves: 0 });
});

test('a swipe across the line of a boat is no tap', async ({ page }) => {
  await open(page);
  const { boats, places } = await state(page);
  const free = boats.findIndex((_: unknown, one: number) => {
    const [first, last] = reachOf(boats, places, one);
    return first < last;
  });
  await boat(page, free).evaluate((found) => found.scrollIntoView({ block: 'center' }));
  const box = (await boat(page, free).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  await page.mouse.down();
  const isAcross = boats[free].isAcross;
  await page.mouse.move(isAcross ? x : x + 90, isAcross ? y + 90 : y, { steps: 5 });
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ places, moves: 0 });
});

test('a board that changes under a pressed mouse gets no second move', async ({ page }) => {
  await open(page);
  const { boats, places } = await state(page);
  const free = boats.findIndex((_: unknown, one: number) => {
    const [first, last] = reachOf(boats, places, one);
    return last - first > 1;
  });
  expect(free).toBeGreaterThanOrEqual(0);
  const [first] = reachOf(boats, places, free);
  const keys = boats[free].isAcross ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
  await boat(page, free).evaluate((found) => found.scrollIntoView({ block: 'center' }));
  await boat(page, free).hover();
  await page.mouse.down();
  await boat(page, free).focus();
  const isBack = first < places[free];
  await page.keyboard.press(keys[isBack ? 0 : 1]);
  const after = places.with(free, places[free] + (isBack ? -1 : 1));
  await expect.poll(async () => (await state(page)).places).toEqual(after);
  await page.mouse.up();
  expect(await state(page)).toMatchObject({ places: after, moves: 1 });
});

test('a hint marks a boat, its place and why, and then moves it', async ({ page }) => {
  await open(page, linkTo(1, 3));
  const height = async () => (await page.locator('.lock-bar').boundingBox())!.height;
  const bar = await height();
  const { fewest } = await state(page);
  const said = new Set<string>();
  for (let left = fewest; left > 0; left--) {
    await press(page, 'Hint');
    const { hint, places } = await state(page);
    expect(hint.left).toBe(left);
    await expect(boat(page, hint.boat)).toHaveClass(/is-hint/);
    await expect(page.locator('.lock-goal')).toBeVisible();
    await expect(page.locator('.is-helped')).toHaveCount(hint.helps < 0 ? 0 : 1);
    said.add(hint.reason);
    expect(await height()).toBe(bar);
    await press(page, 'Do it');
    const after = await state(page);
    expect(after.places).toEqual(places.with(hint.boat, hint.to));
  }
  expect(said.size).toBeGreaterThanOrEqual(3);
  const result = page.locator('.lock-result');
  await expect(result).toBeFocused();
  await expect(result).toContainText(`Hints used: ${fewest}`);
  // With hints it is solved, but nobody calls it perfect.
  await expect(result).not.toContainText('Perfect!');
});

test('Undo and Start over work after a reload', async ({ page }) => {
  await open(page);
  const { boats, places } = await state(page);
  const way = shortestWay(boats, places)!;
  for (const { boat: index, to } of way.slice(0, 2)) {
    const now = (await state(page)).places[index];
    await drag(page, index, to - now);
  }
  const { marks, seed, moves } = await state(page);
  expect(moves).toBe(2);
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ marks, seed, moves: 2 });
  await press(page, 'Undo');
  expect((await state(page)).moves).toBe(1);
  await press(page, 'Start over');
  expect(await state(page)).toMatchObject({ places, moves: 0 });
});

test('the fewest moves are perfect, and a link sends the same board to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await solve(page);
  const { seed, moves, fewest } = await state(page);
  expect(moves).toBe(fewest);
  const result = page.locator('.lock-result');
  await expect(result).toBeFocused();
  await expect(result).toContainText('Perfect! It cannot be done in fewer moves.');
  // The red boat has left through the gate without making the page wider.
  await page.setViewportSize({ width: 320, height: 640 });
  await settled(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  // Boards need different numbers of moves, so no best result is stored.
  const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(JSON.parse(saved!)).toMatchObject({ best: {} });
  expect(Object.keys(JSON.parse(saved!).best)).toEqual([]);
  // The finished board does not change any more.
  await boat(page, 1).click();
  expect((await state(page)).moves).toBe(moves);

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(
    /^Sliding Block Puzzle\nEasy\nMoves: \d+\nFewest possible moves: \d+\nHints used: 0\nhttp/,
  );

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.lock-rival')).toContainText(`Moves ${moves}`);
    await solve(friend);
    await expect(friend.locator('.lock-result')).toContainText('=');
    // The board in the link stays on the device.
    const secret = new URL(text.split('\n').at(-1)!).hash.slice(LINK_PREFIX.length);
    expect(requests.filter((request) => request.includes(secret))).toEqual([]);
    await press(friend, 'New puzzle');
    await expect.poll(async () => (await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('each level keeps its own unfinished board', async ({ page }) => {
  await open(page);
  await press(page, 'Hard');
  await expect.poll(async () => (await state(page)).level).toBe('hard');
  await press(page, 'Hint');
  await press(page, 'Do it');
  const { seed, marks } = await state(page);
  await press(page, 'Medium');
  await expect.poll(async () => (await state(page)).level).toBe('medium');
  await press(page, 'Hard');
  expect(await state(page)).toMatchObject({ level: 'hard', seed, marks, hints: 1 });
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).moves).toBe(0);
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
  await expect(page.locator('.lock-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Sliding Block Puzzle #1\nMedium\n');

  await page.clock.setFixedTime(new Date(2027, 0, 2, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  while ((await state(page)).mode === 'playing') await page.locator('.lock-bar .is-main').click();
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 2 });
});

test('a damaged link and a board that cannot be reached open a normal puzzle', async ({ page }) => {
  await open(page, `${PATH}#b=v1.broken`);
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  const marks = `${'0'.repeat(createPuzzle(0, 1).boats.length)}.0.`;
  const board = { kind: 0, seed: 1, marks, time: 5, hints: 0, rival: null };
  await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [KEY, JSON.stringify({ kind: 0, last: 'free', free: { 0: board } })],
  );
  await open(page);
  const { kind, seed, places } = await state(page);
  expect(places).toEqual(createPuzzle(kind, seed).start);
});

test('a finger drags a boat without moving the page', async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    await open(page, linkTo(0, 0));
    const { boats, places } = await state(page);
    const [first] = shortestWay(boats, places)!;
    await boat(page, first.boat).evaluate((found) => found.scrollIntoView({ block: 'center' }));
    const top = await page.evaluate(() => scrollY);
    const box = (await boat(page, first.boat).boundingBox())!;
    const { isAcross, length } = boats[first.boat];
    const cell = (isAcross ? box.width : box.height) / length;
    const touch = await context.newCDPSession(page);
    const by = (first.to - places[first.boat]) * cell;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (const part of [0.3, 0.6, 1]) {
      const point = isAcross ? { x: x + by * part, y } : { x, y: y + by * part };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] });
    }
    await expect(boat(page, first.boat)).toHaveClass(/is-held/);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await state(page)).moves).toBe(1);
    expect((await state(page)).places[first.boat]).toBe(first.to);
    expect(await page.evaluate(() => scrollY)).toBe(top);
  } finally {
    await context.close();
  }
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.clear());
    for (const { id } of localesOf('sliding-block-puzzle').filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}sliding-block-puzzle`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.lock-game');
        const main = () => find<HTMLButtonElement>('.lock-bar .is-main');
        const problems: string[] = [];
        if (find('.lock-boat.is-across').getBoundingClientRect().height < 44)
          problems.push('small boats');
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          const bar = () => find('.lock-bar').getBoundingClientRect().height;
          const before = bar();
          main().click();
          await drawn();
          if (!document.querySelector('.lock-boat.is-hint')) problems.push('no hint');
          if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the buttons`);
          if (before > 220) problems.push(`${spacing}: the bar is ${before} px high`);
          for (const part of game.querySelectorAll('button:not(.lock-boat), .lock-count')) {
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
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
    await expect
      .poll(async () => {
        const board = (await page.locator('.lock-basin').boundingBox())!;
        const bar = (await page.locator('.lock-bar').boundingBox())!;
        return board.y >= 0 && board.y + board.height <= bar.y + 1 && board.width <= width;
      })
      .toBe(true);
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await state(page)).fullScreen).toBe(false);
  });
}
