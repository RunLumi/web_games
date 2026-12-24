import { test, expect, type Browser, type Page } from '@playwright/test';
import { chooseMove } from '../src/apps/nine-mens-morris/computer.ts';
import { moveFragment } from '../src/apps/nine-mens-morris/link.ts';
import {
  createGame,
  legalMoves,
  phaseOf,
  playMove,
  readStep,
  replay,
  rules,
  winnerOf,
  type GameState,
  type Phase,
  type Rule,
} from '../src/apps/nine-mens-morris/rules.ts';
import { turnOf } from '../src/lib/game/turns.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const root = '/webgames';
const path = '/nine-mens-morris';
const storageKey = 'lumi.webgames.nine-mens-morris.v1';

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
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const point = (page: Page, cell: number) => page.locator(`[data-cell="${cell}"]`);
const status = (page: Page) => page.locator('.morris-status');
const picker = (page: Page) => page.getByRole('combobox', { name: 'Rules' });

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

/** Tap what a player taps for one step: a point, or a piece and then a point. */
async function tapStep(page: Page, step: number) {
  const { from, to } = readStep(step);
  if (from !== null) await point(page, from).tap();
  if (to !== null) await point(page, to).tap();
}

/** Every position of a game the computer plays against itself. */
function gameStates(rule: Rule, seed = 5): GameState[] {
  const states = [createGame(rule)];
  while (states.at(-1)!.status === 'playing') {
    const game = states.at(-1)!;
    states.push(playMove(game, chooseMove(game, 'medium', seed)));
  }
  return states;
}

function stateIn(phase: Phase): GameState {
  for (let seed = 1; seed < 50; seed++) {
    const found = gameStates('nine', seed).find(
      (game) => game.moves.length > 0 && game.status === 'playing' && phaseOf(game) === phase,
    );
    if (found) return found;
  }
  throw new Error(`No game reaches the phase ${phase}.`);
}

test('a round against the computer ends, is recorded and can be shared', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    const streaks = { easy: none, medium: none, hard: { now: 2, best: 4 } };
    localStorage.setItem(key, JSON.stringify({ rule: 'six', level: 'hard', streaks }));
  }, storageKey);
  await open(page, path);
  await expect(page.locator('.morris-streak')).toContainText('Win streak: 2');

  // Always play the first legal move. Hard punishes that.
  for (let turn = 0; turn < 120; turn++) {
    await expect
      .poll(async () => {
        const { mode, turn: side, mySide } = await state(page);
        return mode !== 'playing' || side === mySide;
      })
      .toBe(true);
    const { mode, legalMoves: moves } = await state(page);
    if (mode !== 'playing') break;
    const [{ from, to }] = moves;
    if (from !== null) await point(page, from).click();
    if (to !== null) await point(page, to).click();
  }
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.morris-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.morris-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    new RegExp(`^Nine Men's Morris\nComputer \\(Hard\\): 0–1\nhttp.*${path}$`),
  );

  // The computer opens the next game.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect((await state(page)).mySide).toBe('Dark');
  expect(errors).toEqual([]);
});

test('each phase tells the player what to do and marks what can be played', async ({ page }) => {
  for (const [phase, hint] of [
    ['place', 'Place a piece on an empty point'],
    ['move', 'Move a piece along a line'],
    ['fly', 'Move a piece to any empty point'],
    ['take', 'Three in a row! Take a piece'],
  ] as const) {
    const game = stateIn(phase);
    await page.goto('about:blank');
    await open(page, path + moveFragment(game));
    await expect(page.locator('.morris-hint')).toHaveText(hint);
    const steps = legalMoves(game).map(readStep);
    if (phase === 'place') {
      await expect(page.locator('.is-target')).toHaveCount(steps.length);
      continue;
    }
    const pieces = new Set(steps.map(({ from }) => from));
    const mark = phase === 'take' ? '.is-takeable' : '.is-movable';
    await expect(page.locator(mark)).toHaveCount(pieces.size);
    if (phase === 'take') {
      await expect(page.locator('.is-mill').first()).toBeAttached();
      // The move is not over, so it cannot be sent yet.
      await expect(page.getByRole('button', { name: 'Send move', exact: true })).toHaveCount(0);
      await page.locator(mark).first().click();
      await expect(page.locator('.morris-ghost')).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Send move', exact: true })).toBeVisible();
      await press(page, 'Undo');
      expect((await state(page)).phase).toBe('take');
      continue;
    }
    const [{ from }] = steps;
    await point(page, from!).click();
    await expect(point(page, from!)).toHaveAttribute('aria-pressed', 'true');
    const open_ = steps.filter((step) => step.from === from).length;
    await expect(page.locator('.is-target')).toHaveCount(open_);
  }
});

test('the four sets of rules can be chosen, and the choice is remembered', async ({ page }) => {
  await open(page, path);
  await expect(picker(page).locator('option')).toHaveCount(4);
  await picker(page).selectOption({ label: '6 pieces, small board' });
  await expect(page.locator('.morris-point')).toHaveCount(16);
  await picker(page).selectOption({ label: '12 pieces, with diagonals' });
  await expect(page.locator('.morris-point')).toHaveCount(24);
  await expect(page.locator('.morris-lines line')).toHaveCount(20);
  expect(await state(page)).toMatchObject({ rule: 'twelve', inHand: [12, 12] });
  await page.reload();
  await expect(picker(page)).toHaveValue('twelve');
  await page.evaluate(() => localStorage.clear());
  await open(page, '/zu' + path);
  expect((await state(page)).rule).toBe('twelve');
});

// Two halves, so that a slow machine has time for every language.
for (const half of [0, 1]) {
  test(`changing instructions do not move the board on a small phone, part ${half + 1}`, async ({
    page,
  }) => {
    const taking = moveFragment(stateIn('take'));
    await page.setViewportSize({ width: 320, height: 640 });
    for (const { id, urlPrefix } of locales.filter((_, index) => index % 2 === half)) {
      await page.goto('about:blank');
      await open(page, `${urlPrefix ? `/${urlPrefix}` : ''}${path}${taking}`);
      const tops = await page.locator('.morris-board').evaluate((element) => {
        const hint = document.querySelector<HTMLElement>('.morris-hint')!;
        const top = () => (element as HTMLElement).offsetTop;
        const shown = top();
        hint.style.display = 'none';
        return [shown, top()];
      });
      expect(tops[0], id).toBe(tops[1]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), id).toBe(
        false,
      );
    }
  });
}

test('two phones finish a game by sending links', async ({ browser, baseURL }) => {
  const phones = [await newPhone(browser, baseURL!), await newPhone(browser, baseURL!)];
  const errors = phones.map(({ page }) => collectErrors(page));
  const requests: string[] = [];
  for (const { page } of phones) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  try {
    // The first moves arrive as one link, so the test plays only the end of the game.
    const whole = [5, 6, 7, 8, 9]
      .map((seed) => gameStates('twelve', seed))
      .find((states) => states.at(-1)!.status === 'won')!;
    const moves = whole.at(-1)!.moves;
    let start = moves.length - 6;
    while (whole[start].isTaking) start--;
    let game = whole[start];
    let hash = moveFragment(game);
    while (game.status === 'playing') {
      const side = turnOf(game);
      const { page } = phones[side - 1];
      await page.goto('about:blank');
      await open(page, path + hash);
      await expect(status(page)).toContainText('Turn: You');
      while (game.status === 'playing' && turnOf(game) === side) {
        const step = moves[game.moves.length];
        await tapStep(page, step);
        game = playMove(game, step);
      }
      expect((await state(page)).moves).toEqual(game.moves);
      await page.getByRole('button', { name: 'Send move', exact: true }).tap();
      await expect(page.locator('.morris-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(hash).toBe(moveFragment(game));
    }
    const winner = winnerOf(game);
    const loser = phones[2 - winner].page;
    await loser.goto('about:blank');
    await open(loser, path + hash);
    await expect(status(phones[winner - 1].page)).toContainText('Wins: You');
    await expect(status(loser)).toContainText('Wins: Friend');
    // A game in a request. A script whose hashed name ends in v1 is not one.
    expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
    expect(errors.flat()).toEqual([]);
  } finally {
    for (const { context } of phones) await context.close();
  }
});

test('a damaged link starts a normal game', async ({ page }) => {
  await open(page, path + '#g=v1.broken');
  expect(await state(page)).toMatchObject({ opponent: 'computer', moves: [] });
});

test('the keyboard walks along the board and plays', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await point(page, 0).focus();
  // From the top left corner to the middle of the top side, then down the center line.
  await page.keyboard.press('ArrowRight');
  await expect(point(page, 1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(point(page, 9)).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  expect((await state(page)).moves).toEqual([9, 17]);
  await expect(point(page, 9)).toHaveAccessibleName('2, 4: Light');
  await expect(point(page, 17)).toHaveAccessibleName('3, 4: Dark');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(point(page, 1)).toBeFocused();
});

test('controls and points are large enough and the board fits every width', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const [index, locale] of ['', '/de', '/ar', '/ml', '/my', '/ta'].entries()) {
      const rule = rules[index % rules.length];
      const game = replay(rule, gameStates(rule).at(-1)!.moves.slice(0, 15));
      await page.goto('about:blank');
      await open(page, locale + path + moveFragment(game));
      expect((await state(page)).moves, locale).toEqual(game.moves);
      const problems = await page.locator('.morris-game').evaluate((element) => {
        const small = [...element.querySelectorAll<HTMLElement>('button, select')]
          .filter((control) => control.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((control) => 'small: ' + (control.textContent || control.ariaLabel));
        const cut = [...element.querySelectorAll<HTMLElement>('button, label, p, .morris-score > span')]
          .filter((part) => part.scrollWidth > part.clientWidth + 1)
          .map((part) => 'cut: ' + (part.textContent || part.ariaLabel));
        return [...small, ...cut];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});

test('the points stay large enough in full screen on a short phone', async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('about:blank');
    await open(page, path);
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
    const box = (await point(page, 0).boundingBox())!;
    expect(Math.min(box.width, box.height), `${width} x ${height}`).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    // The window cannot be resized while it is in full screen.
    await page.locator('[data-fullscreen-toggle]').click();
    await expect.poll(async () => (await state(page)).fullScreen).toBe(false);
  }
});

test('the move that made a mill is announced together with the piece it took', async ({ page }) => {
  const taking = stateIn('take');
  const { from, to } = readStep(taking.moves.at(-1)!);
  await open(page, path + moveFragment(taking));
  await page.locator('.is-takeable').first().click();
  const news = await page.locator('.morris-status .sr-only').textContent();
  const nameOf = async (cell: number) =>
    (await point(page, cell).getAttribute('aria-label'))!.split(':')[0];
  expect(news).toContain(
    `${from === null ? '' : `${await nameOf(from)} → `}${await nameOf(to!)}; taken:`,
  );
});
