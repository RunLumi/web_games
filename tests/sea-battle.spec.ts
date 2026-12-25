import { test, expect, type Page } from '@playwright/test';
import { challengeFragment } from '../src/apps/sea-battle/link.ts';
import { randomFleet, squaresAround } from '../src/apps/sea-battle/rules.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const root = '/webgames';
const path = '/sea-battle';
const storageKey = 'lumi.webgames.sea-battle.v1';
/** Every random seed in the page is this one, so both sides have the same ships. */
const SEED = 7;

declare global {
  interface Window {
    copiedResult?: string;
  }
}

async function open(page: Page, target: string) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((seed) => {
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array) values.fill(seed);
      return values;
    };
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  }, SEED);
  expect((await page.goto(root + target))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const square = (page: Page, cell: number) => page.locator(`[data-cell="${cell}"]`);
const status = (page: Page) => page.locator('.sea-status');

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** Wait until the computer has had its turn. */
const waitForTurn = (page: Page) =>
  expect
    .poll(
      async () => {
        const { mode, turn } = await state(page);
        return mode === 'won' || turn === 1;
      },
      { timeout: 30_000 },
    )
    .toBe(true);

test('a win against the computer is recorded and shared as a challenge that opens', async ({
  page,
  browser,
  baseURL,
}) => {
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  await open(page, path);
  await page.getByRole('combobox', { name: 'Rules' }).selectOption('small');
  await press(page, 'Start');
  const fleet = randomFleet('small', SEED);
  const water = Array.from({ length: 64 }, (_, cell) => cell).find(
    (cell) => !fleet.flat().includes(cell),
  )!;
  await square(page, water).click();
  await expect(square(page, water)).toHaveAccessibleName(/: Miss$/);
  await waitForTurn(page);
  for (const cell of fleet.flat()) await square(page, cell).click();
  await expect(status(page)).toContainText('Wins: You');
  await expect(status(page)).toContainText('You: Sunk! (2)');
  expect((await state(page)).streak).toEqual({ now: 1, best: 1 });
  await press(page, 'Share result');
  const shared = await page.evaluate(() => window.copiedResult ?? '');
  expect(shared).toMatch(/^Sea Battle\nComputer \(Easy\): 1–0\nShots: 13\nhttp.*#c=v1\./);

  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const { hash } = new URL(shared.split('\n').at(-1)!);
    await open(friend, path + hash);
    await expect(friend.locator('.sea-dare')).toHaveText('Shots to beat: 13');
    expect(await state(friend)).toMatchObject({ rule: 'small', toBeat: 13 });
    await press(friend, 'Start');
    for (const cell of fleet.flat()) await square(friend, cell).click();
    await expect(status(friend)).toContainText('Wins: You');
    await expect(friend.locator('.sea-count')).toHaveText('Shots: 12');
    // The link can be opened again with the fleet known, so it does not count for the streak.
    expect((await state(friend)).streak).toEqual({ now: 0, best: 0 });
    await friend.reload();
    await expect(friend.locator('.sea-dare')).toBeVisible();
    await expect(friend.locator('.sea-streak')).toHaveCount(0);
    await press(friend, 'Start');
    // The next game is a normal one, also after a reload.
    await press(friend, 'New game');
    await expect(friend.locator('.sea-dare')).toHaveCount(0);
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }

  // The computer opens the next game.
  await press(page, 'New game');
  await press(page, 'Start');
  await expect.poll(async () => (await state(page)).shots[1]).toBeGreaterThan(0);
  // A script can by chance have a hashed name that ends in "v1.js".
  expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
  expect(errors).toEqual([]);
});

test('leaving a game after five shots ends the streak', async ({ page }) => {
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    const streaks = { easy: { now: 2, best: 4 }, medium: none, hard: none };
    localStorage.setItem(key, JSON.stringify({ rule: 'salvo', level: 'easy', streaks }));
  }, storageKey);
  await open(page, path);
  await expect(page.locator('.sea-streak')).toHaveText(/Win streak: 2\s*Best: 4/);
  await press(page, 'Start');
  await expect(page.getByRole('img', { name: 'Shots left: 5' })).toBeVisible();
  const taken = randomFleet('salvo', SEED).flat();
  const water = Array.from({ length: 100 }, (_, cell) => cell).filter((cell) => !taken.includes(cell));
  for (const cell of water.slice(0, 4)) await square(page, cell).click();
  await page.reload();
  await expect(page.locator('.sea-streak')).toContainText('Win streak: 2');
  await press(page, 'Start');
  for (const cell of water.slice(0, 5)) await square(page, cell).click();
  await page.reload();
  await expect(page.locator('.sea-streak')).toHaveText(/Win streak: 0\s*Best: 4/);
});

test('two people on one phone never see the other ships', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, path);
  await press(page, 'One phone');
  const secret = async () => {
    await expect(page.locator('.sea-ship, .sea-square, .sea-fleet')).toHaveCount(0);
    const seen = await state(page);
    expect(seen).not.toHaveProperty('ships');
    expect(seen).not.toHaveProperty('mySea');
  };
  await expect(status(page)).toContainText('Player 1');
  await press(page, 'Start');
  await expect(page.getByText('Pass the phone to: Player 2')).toBeVisible();
  // White words need the dark cover behind them, not a light card.
  await expect(page.locator('.sea-pass .pass-handoff')).toHaveCSS(
    'background-color',
    'rgba(0, 0, 0, 0)',
  );
  // The cover used to borrow this from another game's styles, which are no longer on the page.
  await expect(page.locator('.sea-pass strong')).toHaveCSS('font-weight', '700');
  await secret();
  await press(page, 'Show my ships');
  await expect(status(page)).toContainText('Player 2');
  await press(page, 'Start');
  await expect(page.getByText('Pass the phone to: Player 1')).toBeVisible();
  await secret();
  await press(page, 'Show my ships');
  await expect(status(page)).toContainText('Turn: Player 1');
  // The other sea shows no ships, only the player's own small one does.
  await expect(page.locator('.sea-theirs .sea-ship')).toHaveCount(0);
  await expect(page.locator('.sea-mine .sea-ship')).toHaveCount(5);

  const target = randomFleet('classic', SEED)[0][0];
  await square(page, target).click();
  await expect(status(page)).toContainText('Player 1: Hit!');
  // The turn is over; another tap does nothing.
  await square(page, target === 0 ? 99 : 0).click({ force: true });
  expect((await state(page)).shots).toEqual([1, 0]);
  await press(page, 'Hide and pass');
  await secret();
  await press(page, 'Show my ships');
  expect((await state(page)).viewer).toBe(2);
  await expect(page.locator('.sea-mine .is-hit')).toHaveCount(1);

  // Putting the phone away covers the ships again.
  const putAway = () =>
    page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  await putAway();
  await expect(page.getByText('Pass the phone to: Player 2')).toBeVisible();
  await secret();
  // After the shot the turn is the other player's, so the cover asks for them.
  await press(page, 'Show my ships');
  await square(page, target).click();
  await putAway();
  await expect(page.getByText('Pass the phone to: Player 1')).toBeVisible();
  await secret();
  expect(errors).toEqual([]);
});

test('ships are dragged, turned and shuffled, and wrong places are refused', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await open(page, path);
  const ship = page.locator('[data-ship="4"]');
  const shipsNow = async (): Promise<number[][]> => (await state(page)).ships;
  const before = (await shipsNow())[4];

  await ship.click();
  const turned = (await shipsNow())[4];
  expect(turned[1] - turned[0]).not.toBe(before[1] - before[0]);

  // Drag it to every corner of the sea until one is free.
  const board = (await page.locator('.is-placing').boundingBox())!;
  const step = board.width / 10;
  const taken = (await shipsNow()).slice(0, 4).flat();
  const isDown = turned[1] - turned[0] === 10;
  const free = Array.from({ length: 100 }, (_, cell) => cell).find((cell) => {
    const other = cell + (isDown ? 10 : 1);
    const isOn = isDown ? cell < 90 : cell % 10 < 9;
    return isOn && cell !== turned[0] && !taken.includes(cell) && !taken.includes(other);
  })!;
  const center = (cell: number) =>
    [board.x + ((cell % 10) + 0.5) * step, board.y + (Math.floor(cell / 10) + 0.5) * step] as const;
  await page.mouse.move(...center(turned[0]));
  await page.mouse.down();
  await page.mouse.move(...center(free), { steps: 5 });
  await page.mouse.up();
  expect((await shipsNow())[4][0]).toBe(free);

  await page.mouse.move(...center(free));
  await page.mouse.down();
  await page.mouse.move(...center(taken[0]), { steps: 5 });
  await expect(ship).toHaveClass(/is-wrong/);
  await page.mouse.up();
  expect((await shipsNow())[4][0]).toBe(free);

  // The keyboard moves and turns the same ship.
  await ship.focus();
  // Other ships may fill one direction, so try them in order.
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowUp']) {
    if ((await shipsNow())[4][0] === free) await page.keyboard.press(key);
  }
  const moved = (await shipsNow())[4];
  expect(moved[0]).not.toBe(free);
  await page.keyboard.press('Enter');
  const again = (await shipsNow())[4];
  expect(again[1] - again[0]).not.toBe(moved[1] - moved[0]);
});

test('the keyboard walks along the sea and shoots', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  for (let player = 1; player <= 2; player++) {
    await press(page, 'Start');
    await press(page, 'Show my ships');
  }
  // Each new screen takes the keyboard along.
  await expect(square(page, 0)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(square(page, 0)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(square(page, 11)).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await state(page)).otherSea.marks[11]).not.toBe('unknown');
  await expect(page.locator('.sea-status .sr-only')).toHaveText('2, 2');
});

test('water around a sunk ship is marked where ships cannot touch', async ({ page }) => {
  await open(page, '/ru' + path);
  expect((await state(page)).rule).toBe('again');
  await page.locator('.sea-actions .sea-main').click();
  const single = randomFleet('again', SEED).at(-1)!;
  await square(page, single[0]).click();
  await expect(page.locator('.sea-theirs .is-clear')).toHaveCount(squaresAround('again', single).length);
});

test('the skip link and Back do not end a challenge that is being played', async ({ page }) => {
  await open(page, path + challengeFragment({ rule: 'classic', seed: 3, shots: 40 }));
  await press(page, 'Start');
  await square(page, 0).click();
  await page.evaluate(() => (window.location.hash = '#main'));
  await page.goBack();
  await expect.poll(() => new URL(page.url()).hash).toContain('#c=');
  expect(await state(page)).toMatchObject({ mode: 'battle', toBeat: 40 });
  expect((await state(page)).shots[0]).toBe(1);
});

test('losing to the computer shows its ships, ends the streak and shares no challenge', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.addInitScript((key) => {
    const none = { now: 0, best: 0 };
    const streaks = { easy: none, medium: none, hard: { now: 3, best: 3 } };
    localStorage.setItem(key, JSON.stringify({ rule: 'small', level: 'hard', streaks }));
    // The computer waits before each shot; the test does not have to.
    const { setTimeout } = window;
    window.setTimeout = ((run: () => void, wait = 0) =>
      setTimeout(run, wait / 50)) as typeof window.setTimeout;
  }, storageKey);
  await open(page, path);
  await press(page, 'Start');
  const taken = randomFleet('small', SEED).flat();
  for (const cell of Array.from({ length: 64 }, (_, index) => index)) {
    if (taken.includes(cell)) continue;
    await waitForTurn(page);
    if ((await state(page)).mode === 'won') break;
    await square(page, cell).click();
  }
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.sea-theirs .sea-ship')).toHaveCount(4);
  expect((await state(page)).streak).toEqual({ now: 0, best: 3 });
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    /^Sea Battle\nComputer \(Hard\): 0–1\nhttp[^#]*$/,
  );
});

test('a damaged challenge starts a normal game', async ({ page }) => {
  await open(page, path + '#c=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'place', opponent: 'computer', toBeat: null });
});

// Two halves, so that a slow machine has time for every language.
for (const half of [0, 1]) {
  test(`every language fits a small phone while placing and playing, part ${half + 1}`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 320, height: 640 });
    const dare = challengeFragment({ rule: 'salvo', seed: 3, shots: 40 });
    for (const { id, urlPrefix } of locales.filter((_, index) => index % 2 === half)) {
      await page.goto('about:blank');
      await open(page, `${urlPrefix ? `/${urlPrefix}` : ''}${path}${dare}`);
      const problems = () =>
        page.locator('.sea-game').evaluate((element) => {
          const cut = [
            ...element.querySelectorAll<HTMLElement>('button:not([data-cell]), p, span:not(.sr-only)'),
          ]
            .filter((part) => part.clientWidth && part.scrollWidth > part.clientWidth + 1)
            .map((part) => 'cut: ' + part.textContent);
          return document.documentElement.scrollWidth > innerWidth ? [...cut, 'page'] : cut;
        });
      expect(await problems(), `${id} placing`).toEqual([]);
      // Start is in reach without scrolling the game itself.
      const start = page.locator('.sea-actions .sea-main');
      await start.click();
      await expect(page.locator('.sea-seas')).toBeVisible();
      expect(await problems(), `${id} playing`).toEqual([]);
      expect(
        await page.locator('.sea-status').evaluate((element) => element.clientHeight),
        `${id}: the status is at most two lines`,
      ).toBeLessThanOrEqual(52);
    }
  });
}

test('controls are large enough and squares are as large as the width allows', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const locale of ['', '/de', '/ar', '/ml']) {
      await page.goto('about:blank');
      await open(page, locale + path);
      const small = () =>
        page
          .locator('.sea-game')
          .evaluate((element) =>
            [...element.querySelectorAll<HTMLElement>('button:not([data-cell], [data-ship]), select')]
              .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
              .map((control) => control.textContent),
          );
      expect(await small(), `${locale} at ${width}`).toEqual([]);
      await page.locator('.sea-actions .sea-main').click();
      expect(await small(), `${locale} at ${width}`).toEqual([]);
      const box = (await square(page, 0).boundingBox())!;
      expect(box.width, `${locale} at ${width}`).toBeGreaterThanOrEqual(width === 320 ? 30 : 35);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
