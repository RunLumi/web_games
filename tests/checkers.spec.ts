import { test, expect, type Browser, type Page } from '@playwright/test';
import { chooseMove } from '../src/apps/checkers/computer.ts';
import { moveFragment } from '../src/apps/checkers/link.ts';
import {
  createGame,
  legalMoves,
  mustCapture,
  playMove,
  readStep,
  replay,
  rules,
  ruleSets,
  winnerOf,
  type GameState,
  type Rule,
} from '../src/apps/checkers/rules.ts';
import { turnOf } from '../src/lib/game/turns.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const root = '/webgames';
const path = '/checkers';
const storageKey = 'lumi.webgames.checkers.v1';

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
const square = (page: Page, cell: number) => page.locator(`[data-cell="${cell}"]`);
const status = (page: Page) => page.locator('.checkers-status');
const board = (page: Page) => page.locator('.checkers-board');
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

/** Tap the piece and then the square, as a player does. */
async function tapStep(page: Page, rule: Rule, step: number) {
  const { from, to } = readStep(rule, step);
  await square(page, from).tap();
  await square(page, to).tap();
}

/** A game played by the computer against itself. */
function wholeGame(rule: Rule, seed = 5): GameState {
  let game = createGame(rule);
  while (game.status === 'playing') game = playMove(game, chooseMove(game, 'medium', seed));
  return game;
}

test('a round against the computer ends, is recorded and can be shared', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    const streaks = { easy: none, medium: none, hard: { now: 2, best: 4 } };
    localStorage.setItem(key, JSON.stringify({ rule: 'american', level: 'hard', streaks }));
  }, storageKey);
  await open(page, path);
  await expect(page.locator('.checkers-streak')).toContainText('Win streak: 2');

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
    await square(page, moves[0].from).click();
    await square(page, moves[0].to).click();
  }
  const { scores } = await state(page);
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.checkers-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.checkers-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    new RegExp(`^Checkers\nComputer \\(Hard\\): ${scores[0]}–${scores[1]}\nhttp.*${path}$`),
  );

  // The computer opens the next game, and the player's own pieces are at the bottom again.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect((await state(page)).mySide).toBe('Light');
  const [own, other] = [await square(page, 1).boundingBox(), await square(page, 56).boundingBox()];
  expect(own!.y).toBeGreaterThan(other!.y);
  expect(errors).toEqual([]);
});

test('each language starts with its usual rules, and a choice is remembered', async ({ page }) => {
  for (const [locale, rule] of [
    ['', 'american'],
    ['/ru', 'russian'],
    ['/fr', 'international'],
    ['/pt-br', 'brazilian'],
    ['/es-es', 'spanish'],
    ['/tr', 'turkish'],
  ] as const) {
    await page.goto('about:blank');
    await open(page, locale + path);
    expect((await state(page)).rule, locale).toBe(rule);
  }
  await open(page, path);
  await expect(picker(page).locator('option')).toHaveCount(6);
  await picker(page).selectOption({ label: 'International (10 × 10)' });
  expect(await state(page)).toMatchObject({ rule: 'international', size: 10, moves: [] });
  await expect(page.locator('.checkers-square')).toHaveCount(100);
  await page.reload();
  await expect(picker(page)).toHaveValue('international');
});

test('a forced capture is shown, and a long one is played jump by jump', async ({ page }) => {
  // Find an early position in which one piece must jump twice.
  const found = (() => {
    for (let seed = 1; seed < 200; seed++) {
      const whole = wholeGame('russian', seed);
      let game = createGame('russian');
      for (const step of whole.moves) {
        if (game.chain === null && playMove(game, step).chain !== null) return { game, step };
        game = playMove(game, step);
      }
    }
    throw new Error('No double capture found.');
  })();
  await open(page, path + moveFragment(found.game));
  await expect(status(page)).toContainText('You must take a piece');
  const movable = new Set(legalMoves(found.game).map((step) => readStep('russian', step).from));
  await expect(page.locator('.is-movable')).toHaveCount(movable.size);
  const { from, to } = readStep('russian', found.step);
  await square(page, from).click();
  await expect(square(page, from)).toHaveAttribute('aria-pressed', 'true');
  await square(page, to).click();
  const halfway = await state(page);
  expect(halfway).toMatchObject({ chain: to, turn: halfway.mySide });
  await expect(page.locator('.is-taken')).toHaveCount(1);
  // The piece in the middle of a capture is already chosen, and the move cannot be sent yet.
  await expect(square(page, to)).toHaveClass(/is-chosen/);
  await expect(page.getByRole('button', { name: 'Send move', exact: true })).toHaveCount(0);
  while ((await state(page)).chain !== null) await page.locator('.is-target').first().click();
  await expect(page.locator('.is-taken')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Send move', exact: true })).toBeVisible();
  await press(page, 'Undo');
  expect((await state(page)).chain).not.toBeNull();
});

// Two halves, so that a slow machine has time for every language.
for (const half of [0, 1]) {
  test(`a forced capture does not move the board on a small phone, part ${half + 1}`, async ({
    page,
  }) => {
    let forced = createGame('american');
    const whole = wholeGame('american');
    while (!mustCapture(forced)) forced = playMove(forced, whole.moves[forced.moves.length]);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const { id, urlPrefix } of locales.filter((_, index) => index % 2 === half)) {
      await page.goto('about:blank');
      await open(page, `${urlPrefix ? `/${urlPrefix}` : ''}${path}${moveFragment(forced)}`);
      await expect(page.locator('.checkers-hint'), id).toBeVisible();
      const [withHint, without] = await board(page).evaluate((element) => {
        const top = () => (element as HTMLElement).offsetTop;
        const shown = top();
        document.querySelector<HTMLElement>('.checkers-hint')!.style.display = 'none';
        return [shown, top()];
      });
      expect(withHint, id).toBe(without);
    }
  });
}

test('a piece can be dragged with the mouse, and a bad drop puts it back', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await board(page).scrollIntoViewIfNeeded();
  const middle = async (cell: number) => {
    const box = (await square(page, cell).boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  await page.mouse.move(...(await middle(40)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(24)), { steps: 5 });
  await expect(square(page, 40)).toHaveClass(/is-dragged/);
  await page.mouse.up();
  expect((await state(page)).moves).toEqual([]);
  await expect(page.locator('.is-dragged')).toHaveCount(0);
  await page.mouse.move(...(await middle(40)));
  await page.mouse.down();
  await page.mouse.move(...(await middle(33)), { steps: 5 });
  await page.mouse.up();
  expect((await state(page)).moves).toEqual([40 * 64 + 33]);
  await expect(square(page, 33)).toHaveAccessibleName('5, 2: Dark');

  // Let go outside the board before the drag has begun: the piece must not follow the mouse later.
  const edge = (await square(page, 16).boundingBox())!;
  await page.mouse.move(edge.x + 3, edge.y + edge.height / 2);
  await page.mouse.down();
  await page.mouse.move(edge.x - 30, edge.y + edge.height / 2);
  await page.mouse.up();
  await page.mouse.move(...(await middle(19)), { steps: 5 });
  await expect(page.locator('.is-dragged')).toHaveCount(0);
  expect((await state(page)).moves).toHaveLength(1);
});

test('two phones finish a game by sending links', async ({ browser, baseURL }) => {
  const phones = [await newPhone(browser, baseURL!), await newPhone(browser, baseURL!)];
  const errors = phones.map(({ page }) => collectErrors(page));
  const requests: string[] = [];
  for (const { page } of phones) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  const send = (page: Page) => page.getByRole('button', { name: 'Send move', exact: true });
  try {
    // The first moves arrive as one link, so the test plays only the end of the game.
    const whole = [5, 6, 7, 8, 9]
      .map((seed) => wholeGame('international', seed))
      .find(({ status: end }) => end === 'won')!;
    let start = whole.moves.length - 6;
    while (replay('international', whole.moves.slice(0, start)).chain !== null) start--;
    let game = replay('international', whole.moves.slice(0, start));
    let hash = moveFragment(game);
    while (game.status === 'playing') {
      const side = turnOf(game);
      const { page } = phones[side - 1];
      await page.goto('about:blank');
      await open(page, path + hash);
      await expect(status(page)).toContainText('Turn: You');
      while (game.status === 'playing' && turnOf(game) === side) {
        const step = whole.moves[game.moves.length];
        await tapStep(page, 'international', step);
        game = playMove(game, step);
      }
      expect((await state(page)).moves).toEqual(game.moves);
      await send(page).tap();
      await expect(page.locator('.checkers-notice')).toBeVisible();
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

test('the keyboard chooses and plays a piece', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await square(page, 56).focus();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(square(page, 40)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(square(page, 40)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  expect((await state(page)).moves).toEqual([40 * 64 + 33]);
});

test('controls are large enough and the board fits every width', async ({ page }) => {
  const games = rules.map((rule) => {
    const whole = wholeGame(rule);
    return replay(rule, whole.moves.slice(0, 20));
  });
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const [index, locale] of ['', '/de', '/ar', '/ml', '/my', '/ta'].entries()) {
      const game = games[index];
      await page.goto('about:blank');
      await open(page, locale + path + moveFragment(game));
      expect((await state(page)).moves, locale).toEqual(game.moves);
      const problems = await page.locator('.checkers-game').evaluate((element) => {
        // The squares are smaller on a phone; a tap reaches the nearest playable one.
        const small = [...element.querySelectorAll<HTMLElement>('button:not([data-cell]), select')]
          .filter((control) => control.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((control) => 'small: ' + control.textContent);
        const cut = [
          ...element.querySelectorAll<HTMLElement>('button, label, p, .checkers-score > span'),
        ]
          .filter((part) => part.scrollWidth > part.clientWidth + 1)
          .map((part) => 'cut: ' + part.textContent);
        return [...small, ...cut];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      const side = (await square(page, 0).boundingBox())!.width;
      expect(side).toBeGreaterThan(300 / ruleSets[game.rule].size);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
