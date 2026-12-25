import { test, expect, type Browser, type Page } from '@playwright/test';
import { chooseMove } from '../src/apps/mancala/computer.ts';
import { moveFragment } from '../src/apps/mancala/link.ts';
import {
  createGame,
  landingOf,
  legalMoves,
  playMove,
  replay,
  scoreOf,
  winnerOf,
} from '../src/apps/mancala/rules.ts';
import { turnOf } from '../src/lib/game/turns.ts';

const root = '/webgames';
const path = '/mancala';
const storageKey = 'lumi.webgames.mancala.v1';

declare global {
  interface Window {
    copiedResult?: string;
  }
}

async function open(page: Page, target: string, motion: 'reduce' | 'no-preference' = 'reduce') {
  // Without motion a move is final at once, so tests do not wait for stones.
  await page.emulateMedia({ reducedMotion: motion });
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
const pit = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const status = (page: Page) => page.locator('.mancala-status');
const board = (page: Page) => page.locator('.mancala-board');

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

test('a round against the computer ends, is recorded and can be shared', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    const streaks = { easy: none, medium: none, hard: { now: 2, best: 4 } };
    localStorage.setItem(key, JSON.stringify({ rule: 'capture', level: 'hard', streaks }));
  }, storageKey);
  await open(page, path);
  await expect(page.locator('.mancala-streak')).toContainText('Win streak: 2');

  // Always play the first pit with stones. Hard punishes that.
  for (let turn = 0; turn < 90; turn++) {
    await expect
      .poll(async () => {
        const { mode, turn: side, mySide } = await state(page);
        return mode !== 'playing' || side === mySide;
      })
      .toBe(true);
    if ((await state(page)).mode !== 'playing') break;
    await page.locator('.mancala-pit.is-legal').first().click();
  }
  const { scores } = await state(page);
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.mancala-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.mancala-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    new RegExp(`^Mancala\nComputer \\(Hard\\): ${scores[0]}–${scores[1]}\nhttp.*${path}$`),
  );

  // The computer opens the next game, and the player's own pits are the near row again.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBeGreaterThan(0);
  expect((await state(page)).mySide).toBe('Player 2');
  // This opening has an extra turn. It must not lock the level before the player has moved.
  await expect.poll(async () => (await state(page)).turn).toBe('Player 2');
  expect((await state(page)).moves.length).toBeGreaterThan(1);
  await expect(page.getByRole('button', { name: 'Easy', exact: true })).toBeEnabled();
  const [own, other] = [await pit(page, 7).boundingBox(), await pit(page, 0).boundingBox()];
  expect(own!.y).toBeGreaterThan(other!.y);
  expect(errors).toEqual([]);
});

test('pointing at a pit outlines where the last stone lands', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await pit(page, 2).hover();
  await expect(page.locator('.will-land')).toHaveAttribute('data-store', '1');
  await pit(page, 0).hover();
  await expect(pit(page, 4)).toHaveClass(/will-land/);
  await pit(page, 9).click({ force: true });
  expect((await state(page)).moves, "the other player's pit does nothing").toEqual([]);
  await pit(page, 2).click();
  expect(await state(page)).toMatchObject({ moves: [2], scores: [1, 0], turn: 'Player 1' });
  await expect(page.locator('.mancala-again')).toHaveText('Player 1: one more turn');
  await expect(status(page)).toContainText(
    'Player 1: 3. Player 1 1, Player 2 0. Player 1: one more turn.',
  );
  await expect(pit(page, 3)).toHaveAccessibleName('Player 1, 4: 5');
});

test('stones are sown one by one, and a tap finishes the picture without playing', async ({ page }) => {
  await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
      new MutationObserver(() => {
        const counts = [...document.querySelectorAll('.mancala-count, .mancala-store strong')];
        const now = counts.map((element) => element.textContent).join(' ');
        if (now !== seen.at(-1)) seen.push(now);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    });
  });
  await open(page, path, 'no-preference');
  await press(page, 'One phone');
  await page.evaluate(() => void ((window as unknown as { seen: string[] }).seen.length = 0));
  await pit(page, 0).click();
  await expect(board(page)).toHaveAttribute('aria-busy', 'true');
  await expect(board(page)).toHaveAttribute('aria-busy', 'false');
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  // Picked up, then four stones. Nothing shows the finished board early.
  expect(seen).toHaveLength(5);

  await press(page, 'New game');
  await page.getByRole('checkbox', { name: 'Avalanche mode' }).check();
  await pit(page, 0).click();
  await expect(board(page)).toHaveAttribute('aria-busy', 'true');
  // Playwright would wait for the pit to be playable, which is after the stones have stopped.
  await pit(page, 10).click({ force: true });
  await expect(board(page)).toHaveAttribute('aria-busy', 'false', { timeout: 500 });
  expect(await state(page)).toMatchObject({ moves: [0], rule: 'avalanche', turn: 'Player 2' });
  await expect(pit(page, 3).locator('.mancala-count')).toHaveText('10');
});

test('a tap plays and holding a finger only looks', async ({ browser, baseURL }) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    const { page } = phone;
    await open(page, path);
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    await board(page).scrollIntoViewIfNeeded();
    const box = (await pit(page, 0).boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchEnd', touchPoints: { x: number; y: number }[]) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints });
    await send('touchStart', [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]);
    await page.waitForTimeout(600);
    await expect(pit(page, 4)).toHaveClass(/will-land/);
    await send('touchEnd', []);
    await expect(page.locator('.will-land')).toHaveCount(0);
    expect((await state(page)).moves).toEqual([]);
    await pit(page, 0).tap();
    expect((await state(page)).moves).toEqual([0]);
  } finally {
    await phone.context.close();
  }
});

test('the extra-turn line and undo do not move the board, and the mode is remembered', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const locale of ['', '/om', '/bg', '/my', '/ta']) {
    await open(page, locale + path);
    await page.locator('.mancala-choice button').nth(1).click();
    const top = () => board(page).evaluate((element) => (element as HTMLElement).offsetTop);
    const before = await top();
    await pit(page, 2).click();
    await expect(page.locator('.mancala-again')).not.toHaveText('');
    expect(await top(), locale).toBe(before);
  }
  await open(page, path);
  await press(page, 'One phone');
  await pit(page, 2).click();
  const top = () => board(page).evaluate((element) => (element as HTMLElement).offsetTop);
  const before = await top();
  await press(page, 'Undo');
  expect(await top()).toBe(before);
  expect((await state(page)).moves).toEqual([]);
  await expect(page.locator('.is-landed')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Avalanche mode' }).check();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Avalanche mode' })).toBeChecked();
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
    const whole = (() => {
      let game = createGame('capture');
      while (game.status === 'playing') game = playMove(game, chooseMove(game, 'medium', 5));
      return game;
    })();
    let game = replay('capture', whole.moves.slice(0, -8));
    let hash = moveFragment(game);
    while (game.status === 'playing') {
      const side = turnOf(game);
      const { page } = phones[side - 1];
      await page.goto('about:blank');
      await open(page, path + hash);
      await expect(status(page)).toContainText('Turn: You');
      while (game.status === 'playing' && turnOf(game) === side) {
        await expect(send(page)).toHaveCount(0);
        const move = whole.moves[game.moves.length];
        await pit(page, move).tap();
        game = playMove(game, move);
      }
      expect((await state(page)).moves).toEqual(game.moves);
      await send(page).tap();
      await expect(page.locator('.mancala-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(hash).toBe(moveFragment(game));
    }
    const last = game.movers.at(-1)!;
    const other = phones[2 - last].page;
    await other.goto('about:blank');
    await open(other, path + hash);
    const [first, second] = scoreOf(game);
    const resultFor = (side: number) =>
      first === second ? 'tie' : side === winnerOf(game) ? 'Wins: You' : 'Wins: Friend';
    await expect(status(phones[last - 1].page)).toContainText(resultFor(last));
    await expect(status(other)).toContainText(resultFor(3 - last));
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

test('the keyboard finds, previews and plays a pit', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await pit(page, 0).focus();
  await page.keyboard.press('ArrowRight');
  await expect(pit(page, 1)).toBeFocused();
  expect(landingOf(createGame('capture'), 1)).toBe(5);
  await expect(pit(page, 5)).toHaveClass(/will-land/);
  await page.keyboard.press('Enter');
  expect((await state(page)).moves).toEqual([1]);
  await page.keyboard.press('ArrowUp');
  await expect(pit(page, 11)).toBeFocused();
  await page.keyboard.press('Space');
  expect((await state(page)).moves).toEqual([1, 11]);
});

/** A late position with many stones in one pit and in the stores. */
function crowdedGame() {
  let game = createGame('avalanche');
  for (let turn = 0; turn < 14 && game.status === 'playing'; turn++) {
    game = playMove(game, legalMoves(game)[turn % legalMoves(game).length]);
  }
  return game;
}

test('controls are large enough and the board fits every width', async ({ page }) => {
  const game = crowdedGame();
  expect(game.status).toBe('playing');
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const locale of ['', '/de', '/ar', '/ml', '/my']) {
      await page.goto('about:blank');
      await open(page, locale + path + moveFragment(game));
      const problems = await page.locator('.mancala-game').evaluate((element) => {
        const small = [...element.querySelectorAll<HTMLElement>('button')]
          .filter((button) => button.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((button) => 'small: ' + (button.textContent || button.dataset.cell));
        const cut = [...element.querySelectorAll<HTMLElement>('button, label, p, .mancala-store')]
          .filter((part) => part.scrollWidth > part.clientWidth + 1)
          .map((part) => 'cut: ' + part.textContent);
        return [...small, ...cut];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
