import { test, expect, type Browser, type Page } from '@playwright/test';
import { chooseMove } from '../src/apps/chinese-checkers/computer.ts';
import { moveFragment } from '../src/apps/chinese-checkers/link.ts';
import {
  createGame,
  legalMoves,
  playMove,
  readMove,
  replay,
  type Duel,
  type Style,
} from '../src/apps/chinese-checkers/rules.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const root = '/webgames';
const path = '/chinese-checkers';

declare global {
  interface Window {
    copiedResult?: string;
  }
}

async function open(page: Page, target: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    // The computer's moves depend on a random seed; a fixed one makes every run the same game.
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array) values.fill(7);
      return values;
    };
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(root + target))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  // Set once the game has started; choices tapped before that are left out on purpose.
  await page.waitForFunction(() => Boolean(window.render_game_to_text));
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const hole = (page: Page, cell: number) => page.locator(`[data-cell="${cell}"]`);
const status = (page: Page) => page.locator('.marble-status');
const choose = (page: Page, group: string, count: number) =>
  page
    .getByRole('group', { name: group, exact: true })
    .getByRole('button', { name: String(count), exact: true })
    .click();

async function play(page: Page, move: number) {
  const { from, to } = readMove(move);
  await hole(page, from).click();
  await hole(page, to).click();
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

async function newPhone(browser: Browser, baseURL: string) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  return { context, page: await context.newPage() };
}

/** A finished game the computer played against itself. */
function wholeGame(style: Style, seed = 5): Duel {
  let game: Duel = createGame(style);
  while (game.status === 'playing') game = playMove(game, chooseMove(game, 'medium', seed));
  return game;
}

test('a short game against the computer ends, is recorded and can be shared', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await open(page, path);
  await page.getByRole('combobox', { name: 'Rules' }).selectOption({ label: 'Short game, 6 marbles' });
  await expect(page.locator('.marble-hole')).toHaveCount(73);
  for (let turn = 0; turn < 60; turn++) {
    await expect
      .poll(async () => {
        const { mode, turn: side, mySide } = await state(page);
        return mode !== 'playing' || side === mySide;
      })
      .toBe(true);
    const { mode, moves } = await state(page);
    if (mode !== 'playing') break;
    await play(page, chooseMove(replay('quick', moves), 'hard', 3));
  }
  await expect(status(page)).toContainText('Wins: You');
  await expect(page.locator('.marble-streak')).toContainText('Win streak: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    new RegExp(`^Chinese Checkers\nComputer \\(Easy\\): 1–0\nhttp.*${path}$`),
  );
  await page.reload();
  await expect(page.locator('.marble-streak')).toContainText('Win streak: 1');
  expect(errors).toEqual([]);
});

test('six players: the computer plays every free place, and the table is remembered', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await open(page, path);
  await choose(page, 'Players', 6);
  await expect(page.locator('.marble-hole .marble-ball')).toHaveCount(60);
  await choose(page, 'People on this phone', 2);
  await page.getByRole('combobox', { name: 'Rules' }).selectOption({ label: 'Short game, 6 marbles' });
  await expect(status(page)).toContainText('Turn: Red');
  await play(page, (await state(page)).legalMoves[0]);
  await expect(status(page)).toContainText('Turn: Blue');
  await play(page, (await state(page)).legalMoves[0]);
  await expect.poll(async () => (await state(page)).moves.length).toBe(6);
  await expect(status(page)).toContainText('Turn: Red');
  // Every opponent's way stays on the board until the next move.
  await expect(page.locator('.marble-track')).toHaveCount(5);
  await expect(
    page.getByRole('group', { name: 'Players', exact: true }).getByRole('button').first(),
  ).toBeDisabled();
  // The moves of all four computers are announced in one piece.
  const news = await page.locator('.marble-status .sr-only').textContent();
  for (const name of ['Yellow', 'Green', 'Purple', 'White']) expect(news).toContain(`${name}: `);
  // Undo goes back to the last person, past all the computers.
  await press(page, 'Undo');
  expect(await state(page)).toMatchObject({ turn: 2, people: 2 });
  expect((await state(page)).moves).toHaveLength(1);
  await press(page, 'New game');
  await page.reload();
  await expect.poll(async () => (await state(page)).players).toBe(6);
  expect(await state(page)).toMatchObject({ people: 2, rule: 'quick-6', moves: [] });
  expect(errors).toEqual([]);
});

test('three players finish a game on one phone', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, path);
  await choose(page, 'Players', 3);
  await choose(page, 'People on this phone', 3);
  await page.getByRole('combobox', { name: 'Rules' }).selectOption({ label: 'Short game, 6 marbles' });
  let game = createGame('quick-3');
  while (game.status === 'playing') {
    const move = chooseMove(game, 'medium', 4);
    game = playMove(game, move);
    await play(page, move);
  }
  expect((await state(page)).moves).toEqual(game.moves);
  await expect(status(page)).toContainText(/Wins: (Red|Blue|Yellow)/);
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    /^Chinese Checkers\n(Red|Blue|Yellow): 6 · .*\nhttp/,
  );
});

test('a chosen marble shows where it can go, and a tap beside a small hole still counts', async ({
  browser,
  baseURL,
}) => {
  const { context, page } = await newPhone(browser, baseURL!);
  try {
    await open(page, path);
    await press(page, 'One phone');
    const game = createGame('standard');
    const steps = legalMoves(game).map(readMove);
    const { from } = steps[0];
    await hole(page, from).scrollIntoViewIfNeeded();
    const box = (await hole(page, from).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await expect(hole(page, from)).toHaveAttribute('aria-pressed', 'true');
    const targets = steps.filter((step) => step.from === from).map(({ to }) => to);
    await expect(page.locator('.is-target')).toHaveCount(targets.length);
    // Just outside the hole, on the side away from the marbles.
    const goal = (await hole(page, targets[0]).boundingBox())!;
    await page.touchscreen.tap(goal.x + goal.width / 2, goal.y - goal.height * 0.2);
    expect((await state(page)).moves).toHaveLength(1);
    await expect(page.locator('.marble-track')).toHaveCount(1);
  } finally {
    await context.close();
  }
});

test('two phones finish a game by links, each with its own corner at the bottom', async ({
  browser,
  baseURL,
}) => {
  const phones = [await newPhone(browser, baseURL!), await newPhone(browser, baseURL!)];
  const errors = phones.map(({ page }) => collectErrors(page));
  const requests: string[] = [];
  for (const { page } of phones) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  try {
    const whole = wholeGame('leap');
    let game = replay('leap', whole.moves.slice(0, -4));
    let hash = moveFragment(game);
    while (game.status === 'playing') {
      const { turn } = game;
      const { page } = phones[turn - 1];
      await page.goto('about:blank');
      await open(page, path + hash);
      await expect(status(page)).toContainText('Turn: You');
      const top = (await hole(page, 0).boundingBox())!.y;
      const bottom = (await hole(page, 120).boundingBox())!.y;
      expect(top < bottom).toBe(turn === 1);
      // Rows are counted from the top of the board as this player sees it.
      await expect(hole(page, turn === 1 ? 0 : 120)).toHaveAccessibleName(/^1, 1/);
      const move = whole.moves[game.moves.length];
      await play(page, move);
      game = playMove(game, move);
      await page.getByRole('button', { name: 'Send move', exact: true }).tap();
      await expect(page.locator('.marble-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(hash).toBe(moveFragment(game));
    }
    const loser = phones[2 - game.winner!].page;
    await loser.goto('about:blank');
    await open(loser, path + hash);
    await expect(status(phones[game.winner! - 1].page)).toContainText('Wins: You');
    await expect(status(loser)).toContainText('Wins: Friend');
    // A game in a request. A script whose hashed name ends in v1 is not one.
    expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
    expect(errors.flat()).toEqual([]);
  } finally {
    for (const { context } of phones) await context.close();
  }
});

test('a link opens a game for two even when a larger table was set', async ({ page }) => {
  await open(page, path);
  await choose(page, 'Players', 4);
  await expect.poll(async () => (await state(page)).players).toBe(4);
  const game = replay('standard', wholeGame('standard').moves.slice(0, 7));
  await page.evaluate((hash) => void (window.location.hash = hash), moveFragment(game));
  await expect.poll(async () => (await state(page)).opponent).toBe('byLink');
  expect((await state(page)).moves).toEqual(game.moves);
  await page.goto('about:blank');
  await open(page, path + '#g=v1.broken');
  await expect.poll(async () => (await state(page)).players).toBe(4);
});

test('another number of players keeps the rules, the level and the focus', async ({ page }) => {
  await open(page, path);
  const rules = page.getByRole('combobox', { name: 'Rules' });
  await rules.selectOption({ label: '10 marbles, long hops' });
  await press(page, 'Hard');
  await choose(page, 'Players', 3);
  await expect.poll(async () => (await state(page)).rule).toBe('leap-3');
  expect((await state(page)).level).toBe('hard');
  await expect(page.locator(':focus')).toHaveText('3');
  await rules.selectOption({ label: 'Short game, 6 marbles' });
  await press(page, 'Medium');
  await choose(page, 'Players', 2);
  await expect(page.locator(':focus')).toHaveText('2');
  await expect.poll(async () => (await state(page)).rule).toBe('quick');
  expect(await state(page)).toMatchObject({ level: 'medium', opponent: 'computer' });
});

test('the keyboard walks across the star and plays', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  const { from, to } = readMove(legalMoves(createGame('standard'))[0]);
  await hole(page, 120).focus();
  for (let row = 0; row < 3; row++) await page.keyboard.press('ArrowUp');
  const at = Number(await page.locator(':focus').getAttribute('data-cell'));
  expect(at).toBeGreaterThanOrEqual(from);
  for (let step = at; step > from; step--) await page.keyboard.press('ArrowLeft');
  await expect(hole(page, from)).toBeFocused();
  await expect(hole(page, from)).toHaveAccessibleName('14, 1: Red');
  await page.keyboard.press('Enter');
  await expect(hole(page, from)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(hole(page, from)).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  const goal = Number(await page.locator(':focus').getAttribute('data-cell'));
  await page.keyboard.press('Enter');
  expect((await state(page)).moves).toEqual([from * 128 + goal]);
  expect(Math.abs(goal - to)).toBeLessThanOrEqual(1);
});

/** What is too small to tap or cut off, apart from the holes, which take taps beside them. */
const layoutProblems = (page: Page) =>
  page.locator('.marble-game').evaluate((element) => {
    const small = [...element.querySelectorAll<HTMLElement>('button:not(.marble-hole), select')]
      .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
      .map((control) => 'small: ' + (control.textContent || control.ariaLabel));
    const cut = [
      ...element.querySelectorAll<HTMLElement>(
        'button, label, p, legend:not(.sr-only), .marble-score > span',
      ),
    ]
      .filter((part) => part.scrollWidth > part.clientWidth + 1)
      .map((part) => 'cut: ' + (part.textContent || part.ariaLabel));
    const wide = document.documentElement.scrollWidth > innerWidth ? ['the page is too wide'] : [];
    return [...small, ...cut, ...wide];
  });
const chooseByPlace = (page: Page, place: number) =>
  page.locator('.marble-count').first().locator('button').nth(place).click();
const addressOf = (urlPrefix: string) => `${urlPrefix ? `/${urlPrefix}` : ''}${path}`;

test('everything fits larger screens', async ({ page }) => {
  const samples = ['en', 'de', 'ar', 'ml', 'my', 'ta'];
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const { urlPrefix, id } of locales.filter((locale) => samples.includes(locale.id))) {
      await page.goto('about:blank');
      await open(page, addressOf(urlPrefix));
      for (const [place, seats] of [2, 3, 4, 6].entries()) {
        await chooseByPlace(page, place);
        await expect(page.locator('.marble-hole .marble-ball')).toHaveCount(seats * 10);
        expect(await layoutProblems(page), `${id} at ${width}, ${seats} players`).toEqual([]);
      }
    }
  }
});

/** Where the board starts, with the fonts of this machine and with wider letters, as on other phones. */
const boardTops = (page: Page) =>
  page.locator('.marble-game').evaluate((element) => {
    const board = element.querySelector<HTMLElement>('.marble-board')!;
    const line = element.querySelector<HTMLElement>('.marble-status')!;
    return ['', '1px'].map((spacing) => {
      line.style.letterSpacing = spacing;
      const top = board.offsetTop;
      line.style.letterSpacing = '';
      return top;
    });
  });

// Four parts, so that a slow machine has time for every language.
for (const part of [0, 1, 2, 3]) {
  test(`every language fits a small phone and keeps the board still, part ${part + 1}`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const { urlPrefix, id } of locales.filter((_, index) => index % 4 === part)) {
      for (const [seats, style] of [
        [2, 'standard'],
        [6, 'leap'],
      ] as const) {
        const label = `${id}, ${seats} players`;
        await page.goto('about:blank');
        await open(page, addressOf(urlPrefix));
        // The table of the page before is remembered.
        await chooseByPlace(page, seats === 2 ? 0 : 3);
        await page.locator('.marble-rule select').selectOption(style);
        await expect(page.locator('.marble-hole .marble-ball')).toHaveCount(seats * 10);
        expect.soft(await layoutProblems(page), label).toEqual([]);
        const scores = page.locator('.marble-score');
        await scores.evaluate((element) => (element.style.letterSpacing = '1px'));
        expect.soft(await layoutProblems(page), `${label}, wider letters`).toEqual([]);
        await scores.evaluate((element) => (element.style.letterSpacing = ''));
        const tops = await boardTops(page);
        await expect(page.locator('.marble-hint')).toBeVisible();
        await play(page, (await state(page)).legalMoves[0]);
        // The computer is thinking, and the hint is gone.
        await expect(page.locator('.marble-hint')).toBeHidden();
        expect.soft(await boardTops(page), `${label}: the hint moves the board`).toEqual(tops);
      }
    }
  });
}

test('full screen shows the whole game and can be left again', async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('about:blank');
    await open(page, path);
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
    const box = (await hole(page, 0).boundingBox())!;
    expect(box.width, `${width} x ${height}`).toBeGreaterThanOrEqual(22);
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(false);
  }
});
