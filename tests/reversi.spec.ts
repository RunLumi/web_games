import { test, expect, type Browser, type Page } from '@playwright/test';
import { chooseMove } from '../src/apps/reversi/computer.ts';
import { moveFragment, readMoves } from '../src/apps/reversi/link.ts';
import { createGame, playMove, replay, scoreOf, winnerOf } from '../src/apps/reversi/rules.ts';
import { turnOf } from '../src/lib/game/turns.ts';

const root = '/webgames';
const path = '/reversi';
const storageKey = 'lumi.webgames.reversi.v1';

declare global {
  interface Window {
    copiedResult?: string;
  }
}

async function open(page: Page, target: string) {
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

/** Start with streaks, once: a reload must read what the game stored itself. */
const seedStreak = (page: Page, level: string, now: number) =>
  page.addInitScript(
    ([key, chosen, streak]) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      const none = { now: 0, best: 0 };
      const streaks = { easy: none, medium: none, hard: none, [chosen]: { now: streak, best: 4 } };
      localStorage.setItem(key, JSON.stringify({ rule: 'standard', level: chosen, streaks }));
    },
    [storageKey, level, now] as const,
  );

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const square = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const status = (page: Page) => page.locator('.reversi-status');
const myTurnOrOver = (page: Page) =>
  expect
    .poll(async () => {
      const { mode, turn, mySide } = await state(page);
      return mode !== 'playing' || turn === mySide;
    })
    .toBe(true);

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

/** Dark takes every disc with its fifth move. */
const wipeout = [44, 29, 20, 45, 38, 43, 52, 37, 34];

/** Real touch input, held for a while before the finger lifts. */
async function hold(page: Page, cell: number, during: () => Promise<void>) {
  const box = (await square(page, cell).boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]);
  await page.waitForTimeout(600);
  await during();
  await send('touchEnd', []);
  await client.detach();
}

test('a round against the computer ends, is recorded and can be shared', async ({ page }) => {
  const errors = collectErrors(page);
  await seedStreak(page, 'hard', 2);
  await open(page, path);
  await expect(page.locator('.reversi-streak')).toContainText('Win streak: 2');
  await square(page, 19).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
  await expect(page.getByRole('button', { name: 'One phone', exact: true })).toBeDisabled();
  await press(page, 'Undo');
  expect((await state(page)).moves).toEqual([]);

  // Always take the first playable square. Hard punishes that.
  for (let turn = 0; turn < 60; turn++) {
    await myTurnOrOver(page);
    if ((await state(page)).mode !== 'playing') break;
    await page.locator('.reversi-square.is-legal').first().click();
  }
  const { scores } = await state(page);
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.reversi-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.reversi-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    new RegExp(`^Reversi\nComputer \\(Hard\\): ${scores[0]}–${scores[1]}\nhttp.*${path}$`),
  );

  // The computer opens the next game.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect((await state(page)).mySide).toBe('Light');
  expect(errors).toEqual([]);
});

test('pointing at a square outlines the discs it turns over', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await expect(page.locator('.reversi-square.is-legal')).toHaveCount(4);
  await square(page, 19).hover();
  await expect(page.locator('.will-turn')).toHaveCount(1);
  await expect(square(page, 27)).toHaveClass(/will-turn/);
  await square(page, 0).click({ force: true });
  expect((await state(page)).moves).toEqual([]);
  await square(page, 19).click();
  expect(await state(page)).toMatchObject({ moves: [19], scores: [4, 1], turn: 'Light' });
  await expect(square(page, 27)).toHaveAccessibleName('4, 4: Dark');
  await expect(status(page)).toContainText('Dark: 3, 4. Dark 4, Light 1.');
});

test('a tap plays, a near miss counts, and holding a finger only looks', async ({
  browser,
  baseURL,
}) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    const { page } = phone;
    await open(page, path);
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    await page.locator('.reversi-board').scrollIntoViewIfNeeded();
    await hold(page, 19, async () => {
      await expect(square(page, 27)).toHaveClass(/will-turn/);
    });
    await expect(page.locator('.will-turn')).toHaveCount(0);
    expect((await state(page)).moves).toEqual([]);

    // Just outside the square, inside the 44 px around its center.
    const box = (await square(page, 19).boundingBox())!;
    expect(box.width).toBeLessThan(44);
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2 - 21.5);
    expect((await state(page)).moves).toEqual([19]);
    // The middle of an empty square that turns nothing over.
    await square(page, 63).tap({ force: true });
    expect((await state(page)).moves).toEqual([19]);
  } finally {
    await phone.context.close();
  }
});

/** A small game that stops right after a missed turn. */
function gameWithMissedTurn() {
  for (let seed = 1; ; seed++) {
    let game = createGame('small');
    while (game.status === 'playing' && !game.passed) {
      game = playMove(game, chooseMove(game, 'easy', seed));
    }
    if (game.passed) return game;
  }
}

test('the longest missed-turn lines keep their height on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const game = gameWithMissedTurn();
  const line = page.locator('.reversi-pass');
  const height = () => line.evaluate((element) => element.getBoundingClientRect().height);
  for (const locale of ['om', 'so', 'is', 'mg', 'lb', 'bg']) {
    await open(page, `/${locale}${path}${moveFragment(game)}`);
    await expect(line).not.toHaveText('');
    const withText = await height();
    await page.locator('.reversi-square.is-legal').first().click();
    await expect(line).toHaveText('');
    expect(await height(), locale).toBe(withText);
    await page.goto('about:blank');
  }
});

test('reduced motion stops the discs from moving', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, path + moveFragment(replay('standard', [19])));
  const names = await page
    .locator('.reversi-square .reversi-disc')
    .evaluateAll((discs) => discs.map((disc) => getComputedStyle(disc).animationName));
  expect(names).toHaveLength(5);
  expect(new Set(names)).toEqual(new Set(['none']));
});

test('a missed turn is shown, and undo returns to the move before it', async ({ page }) => {
  const game = gameWithMissedTurn();
  await open(page, path);
  await press(page, 'One phone');
  await page.getByRole('checkbox', { name: 'Small board (6 × 6)' }).check();
  await expect(page.locator('.reversi-square')).toHaveCount(36);
  // Measured inside the game, because clicking may scroll the page.
  const boardTop = () =>
    page.locator('.reversi-board').evaluate((board) => (board as HTMLElement).offsetTop);
  const top = await boardTop();
  for (const move of game.moves) await square(page, move).click();
  const missed = game.passed === 1 ? 'Dark' : 'Light';
  await expect(page.locator('.reversi-pass')).toHaveText(`${missed}: no move, turn skipped`);
  await expect(status(page)).toContainText(`${missed}: no move, turn skipped.`);
  expect(await boardTop()).toBe(top);
  expect((await state(page)).turn).toBe(missed === 'Dark' ? 'Light' : 'Dark');
  await press(page, 'Undo');
  expect((await state(page)).moves).toEqual(game.moves.slice(0, -1));
  await expect(page.locator('.reversi-pass')).toHaveText('');
  await page.reload();
  await expect(page.locator('.reversi-square')).toHaveCount(36);
});

test('two phones finish a small game by sending links', async ({ browser, baseURL }) => {
  const phones = [await newPhone(browser, baseURL!), await newPhone(browser, baseURL!)];
  const errors = phones.map(({ page }) => collectErrors(page));
  const requests: string[] = [];
  for (const { page } of phones) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  const send = (page: Page) => page.getByRole('button', { name: 'Send move', exact: true });
  try {
    // The first moves arrive as one link, so the test plays only the end of the game.
    let game = createGame('small');
    while (game.moves.length < 24 && game.status === 'playing') {
      game = playMove(game, chooseMove(game, 'medium', 5));
    }
    let hash = moveFragment(game);
    expect(game.status).toBe('playing');
    while (game.status === 'playing') {
      const side = turnOf(game);
      const { page } = phones[side - 1];
      await page.goto('about:blank');
      await open(page, path + hash);
      await expect(status(page)).toContainText('Turn: You');
      await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
      while (game.status === 'playing' && turnOf(game) === side) {
        await expect(send(page)).toHaveCount(0);
        const move = chooseMove(game, 'medium', 5);
        await square(page, move).tap();
        game = playMove(game, move);
      }
      expect((await state(page)).moves).toEqual(game.moves);
      await send(page).tap();
      await expect(page.locator('.reversi-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(readMoves(hash)).toMatchObject({ rule: game.rule, moves: game.moves });
    }
    const last = game.movers.at(-1)!;
    const other = phones[2 - last].page;
    await other.goto('about:blank');
    await open(other, path + hash);
    const [dark, light] = scoreOf(game);
    const resultFor = (side: number) =>
      dark === light ? 'tie' : side === winnerOf(game) ? 'Wins: You' : 'Wins: Friend';
    await expect(status(phones[last - 1].page)).toContainText(resultFor(last));
    await expect(status(other)).toContainText(resultFor(3 - last));
    // A game in a request. A script whose hashed name ends in v1 is not one.
    expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
    expect(errors.flat()).toEqual([]);
  } finally {
    for (const { context } of phones) await context.close();
  }
});

test('a damaged link starts a normal game and a finished one shows its result', async ({ page }) => {
  await open(page, path + '#g=v1.broken');
  expect(await state(page)).toMatchObject({ opponent: 'computer', moves: [] });
  await page.goto('about:blank');
  await open(page, path + moveFragment(replay('standard', wipeout)));
  expect(await state(page)).toMatchObject({ opponent: 'byLink', mode: 'won', scores: [13, 0] });
  await expect(status(page)).toContainText('Wins: Friend');
});

test('the keyboard finds, previews and plays a square', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await square(page, 0).focus();
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight']) {
    await page.keyboard.press(key);
  }
  await expect(square(page, 19)).toBeFocused();
  await expect(square(page, 27)).toHaveClass(/will-turn/);
  await page.keyboard.press('Enter');
  expect((await state(page)).moves).toEqual([19]);
  await expect(square(page, 19)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  expect((await state(page)).moves, 'an unplayable square does nothing').toEqual([19]);
});

test('controls are large enough and the board fits every width', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const locale of ['', '/de', '/ar', '/ml', '/my']) {
      await open(page, locale + path);
      const problems = await page.locator('.reversi-game').evaluate((game) => {
        // A tap finds a playable square within 22 px of its center, so squares may be smaller.
        const small = [...game.querySelectorAll<HTMLElement>('button')]
          .filter((button) => button.offsetParent)
          .filter(({ dataset, offsetWidth, offsetHeight }) => {
            const least = dataset.cell ? 38 : 44;
            return offsetWidth < least || offsetHeight < least;
          })
          .map((button) => 'small: ' + (button.textContent || button.dataset.cell));
        const cut = [...game.querySelectorAll<HTMLElement>('button, label, p, .reversi-score > span')]
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => 'cut: ' + element.textContent);
        return [...small, ...cut];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
