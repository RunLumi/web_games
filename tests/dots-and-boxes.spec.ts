import { test, expect, type Browser, type Page } from '@playwright/test';
import { chooseMove } from '../src/apps/dots-and-boxes/computer.ts';
import { moveFragment } from '../src/apps/dots-and-boxes/link.ts';
import { replay } from '../src/apps/dots-and-boxes/match.ts';
import { turnOf } from '../src/lib/game/turns.ts';

const root = '/webgames';
const path = '/dots-and-boxes';
const storageKey = 'lumi.webgames.dots-and-boxes.v1';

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
const line = (page: Page, index: number) => page.locator(`[data-line="${index}"]`);
const status = (page: Page) => page.locator('.dots-status');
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

test('a round against the computer ends, is recorded and can be shared', async ({ page }) => {
  const errors = collectErrors(page);
  await seedStreak(page, 'hard', 2);
  await open(page, path);
  await expect(page.locator('.dots-streak')).toContainText('Win streak: 2');
  await line(page, 0).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
  await myTurnOrOver(page);
  await expect(page.getByRole('button', { name: 'One phone', exact: true })).toBeDisabled();
  await press(page, 'Undo');
  expect((await state(page)).moves).toEqual([]);

  // Always draw the first open line. Hard punishes that.
  for (let turn = 0; turn < 24; turn++) {
    await myTurnOrOver(page);
    if ((await state(page)).mode !== 'playing') break;
    await page.locator('.dots-edge[aria-disabled="false"]').first().click();
  }
  const { scores, moves } = await state(page);
  expect(moves).toHaveLength(24);
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.dots-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.dots-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    new RegExp(`^Dots and Boxes\nComputer \\(Hard\\): ${scores[0]}–${scores[1]}\nhttp.*${path}$`),
  );

  // The computer opens the next game.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect((await state(page)).mySide).toBe('Player 2');
  expect(errors).toEqual([]);
});

test('reloading after five of your own lines ends the streak, but not before', async ({ page }) => {
  await seedStreak(page, 'easy', 3);
  await open(page, path);
  const streak = page.locator('.dots-streak');
  const drawOwnLines = async (count: number) => {
    for (let own = 0; own < count; own++) {
      await myTurnOrOver(page);
      await page.locator('.dots-edge[aria-disabled="false"]').first().click();
    }
    await myTurnOrOver(page);
    expect((await state(page)).mode).toBe('playing');
  };
  await drawOwnLines(4);
  await page.reload();
  await expect(streak, 'four lines do not count yet').toContainText('Win streak: 3');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await drawOwnLines(5);
  await page.reload();
  await expect(streak).toContainText('Win streak: 0');
  await expect(streak).toContainText('Best: 4');
});

test('undo takes back one line of a longer turn', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  for (const index of [0, 3, 12, 13, 1]) await line(page, index).click();
  expect((await state(page)).turn).toBe('Player 1');
  // Both lines of the long turn are marked and read out.
  await expect(page.locator('.dots-edge.is-last')).toHaveCount(2);
  await expect(status(page)).toContainText('Draw vertical edge 1, 2; Draw horizontal edge 1, 2.');
  await press(page, 'Undo');
  expect(await state(page)).toMatchObject({ moves: [0, 3, 12, 13], turn: 'Player 2', scores: [0, 1] });
  await press(page, 'Undo');
  expect(await state(page)).toMatchObject({ moves: [0, 3, 12], turn: 'Player 2', scores: [0, 0] });
});

test('two phones finish a game by sending links, one per turn', async ({ browser, baseURL }) => {
  const phones = [await newPhone(browser, baseURL!), await newPhone(browser, baseURL!)];
  const errors = phones.map(({ page }) => collectErrors(page));
  const requests: string[] = [];
  for (const { page } of phones) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  const send = (page: Page) => page.getByRole('button', { name: 'Send move', exact: true });
  try {
    await open(phones[0].page, path);
    await phones[0].page.getByRole('button', { name: 'By link', exact: true }).tap();
    let game = replay('standard', []);
    let hash = '';
    let longTurns = 0;
    while (game.status === 'playing') {
      const side = turnOf(game);
      const { page } = phones[side - 1];
      if (hash) {
        await page.goto('about:blank');
        await open(page, path + hash);
        await expect(status(page)).toContainText('Turn: You');
        await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
      }
      let drawn = 0;
      while (game.status === 'playing' && turnOf(game) === side) {
        // Nothing to send while the turn goes on.
        await expect(send(page)).toHaveCount(0);
        const move = chooseMove(game, 'medium', 5);
        await line(page, move).tap();
        game = replay('standard', [...game.moves, move]);
        drawn++;
      }
      if (drawn > 1) longTurns++;
      expect((await state(page)).moves).toEqual(game.moves);
      await send(page).tap();
      await expect(page.locator('.dots-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(hash).toMatch(/^#g=v1\./);
    }
    expect(longTurns).toBeGreaterThan(0);
    const last = game.movers.at(-1)!;
    const winner = game.board.scores[0] > game.board.scores[1] ? 1 : 2;
    const nameFor = (side: number) => (side === winner ? 'Wins: You' : 'Wins: Friend');
    await expect(status(phones[last - 1].page)).toContainText(nameFor(last));
    const other = phones[2 - last].page;
    await other.goto('about:blank');
    await open(other, path + hash);
    await expect(status(other)).toContainText(nameFor(3 - last));
    // A game in a request. A script whose hashed name ends in v1 is not one.
    expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
    expect(errors.flat()).toEqual([]);
  } finally {
    for (const { context } of phones) await context.close();
  }
});

test('a damaged link starts a normal game and a large one opens large', async ({ page }) => {
  await open(page, path + '#g=v1.broken');
  expect(await state(page)).toMatchObject({ opponent: 'computer', moves: [] });
  await page.goto('about:blank');
  await open(page, path + moveFragment(replay('large', [39])));
  expect(await state(page)).toMatchObject({ opponent: 'byLink', rule: 'large', moves: [39] });
  await expect(page.locator('.dots-edge')).toHaveCount(40);
});

test('the large board is kept and scrolls inside its frame on a small phone', async ({
  browser,
  baseURL,
}) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    const { page } = phone;
    await open(page, path);
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    const large = page.getByRole('checkbox', { name: 'Large board (4 × 4)' });
    await large.check();
    await line(page, 39).tap();
    expect((await state(page)).moves).toEqual([39]);
    await expect(large).toBeDisabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const widths = await page
      .locator('.dots-board-scroll')
      .evaluate((frame) => [frame.scrollWidth, frame.clientWidth]);
    expect(widths[0]).toBeGreaterThan(widths[1]);
    await page.reload();
    await expect(large).toBeChecked();
    await expect(page.locator('.dots-edge')).toHaveCount(40);
  } finally {
    await phone.context.close();
  }
});

test('the keyboard draws lines and keeps its place', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await line(page, 0).focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect((await state(page)).moves).toEqual([0]);
  await expect(line(page, 0)).toBeFocused();
  await expect(status(page)).toContainText(
    'Player 1: Draw horizontal edge 1, 1. Player 1 0, Player 2 0',
  );
  await page.keyboard.press('Tab');
  await expect(line(page, 1)).toBeFocused();
  await page.keyboard.press('Space');
  expect((await state(page)).moves).toEqual([0, 1]);
});

test('controls are large enough and the board fits every width', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const locale of ['', '/de', '/ar', '/ml', '/my']) {
      await open(page, locale + path);
      const problems = await page.locator('.dots-game').evaluate((game) => {
        const small = [...game.querySelectorAll<HTMLElement>('button')]
          .filter((button) => button.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((button) => 'small: ' + (button.textContent || button.dataset.line));
        const cut = [...game.querySelectorAll<HTMLElement>('button, label, p, .dots-score > span')]
          .concat([...game.querySelectorAll<HTMLElement>('.dots-board-scroll')])
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => 'cut: ' + element.textContent);
        return [...small, ...cut];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
