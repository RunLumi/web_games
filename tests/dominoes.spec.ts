import { test, expect, type Page } from '@playwright/test';
import { challengeFragment, readChallenge } from '../src/apps/dominoes/link.ts';
import { dealRound, tiles } from '../src/apps/dominoes/rules.ts';

const root = '/webgames';
const path = '/dominoes';
const storageKey = 'lumi.webgames.dominoes.v1';
/** With this deal the player who always takes the first tile that fits wins the round. */
const SEED = 2;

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
const held = (page: Page) => page.locator('.dom-held');

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** One move of the player: the first tile that fits, at the first place offered, or a draw or pass. */
async function move(page: Page) {
  const fitting = page.locator('.dom-held.is-playable').first();
  if (await fitting.count()) {
    await fitting.click();
    const place = page.getByRole('button', { name: /^(Left|Right|Top|Bottom) end \(\d\)$/ }).first();
    if (await place.count()) await place.click();
  } else {
    await page.getByRole('button', { name: /^(Draw a tile|Pass)$/ }).click();
  }
}

async function playRound(page: Page) {
  for (let turns = 0; turns < 40; turns++) {
    await expect
      .poll(
        async () => {
          const { mode, turn } = await state(page);
          return mode === 'over' || turn === 0;
        },
        { timeout: 20_000 },
      )
      .toBe(true);
    if ((await state(page)).mode === 'over') return;
    await move(page);
  }
  throw new Error('The round did not end.');
}

test('a round against the computer is won, shared as a dare and opened by a friend', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  await open(page, path);
  const dealt = dealRound('draw', 2, SEED).hands[0].map((tile) => tiles[tile].join('-'));
  expect((await state(page)).hand).toEqual(dealt);
  await expect(held(page)).toHaveCount(7);
  await playRound(page);

  const over = await state(page);
  expect(over.result.winner).toBe(0);
  await expect(page.locator('.dom-status')).toContainText(`Round goes to: You +${over.result.points}`);
  await expect(page.locator('.dom-hands li')).toHaveCount(2);
  expect(over.streak.now).toBe(1);
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toContain('"now":1');

  await press(page, 'Share result');
  await expect(page.locator('.dom-notice')).toHaveText('Result ready to share.');
  const message = await page.evaluate(() => window.copiedResult);
  const link = new URL(message!.split('\n').at(-1)!);
  const dare = readChallenge(link.hash)!;
  expect(dare).toMatchObject({ rule: 'draw', players: 2, seed: SEED, points: over.scores[0] });

  // The next round keeps the scores.
  await press(page, 'Next round');
  expect((await state(page)).scores).toEqual(over.scores);
  await expect(held(page)).not.toHaveCount(0);
  // The dare travels only in the link: no request carries it.
  expect(requests.filter((url) => url.includes(link.hash.slice(3)))).toEqual([]);
  expect(errors).toEqual([]);

  const friend = await browser.newPage({ baseURL });
  await open(friend, path + link.hash);
  expect((await state(friend)).toBeat).toBe(dare.points);
  expect((await state(friend)).hand).toEqual(dealt);
  await expect(friend.locator('.dom-dare')).toContainText(`Points to beat: ${dare.points}`);
  await friend.close();
});

test('two people on one phone never see each other’s tiles', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, path);
  await press(page, 'One phone');
  await expect(held(page)).toHaveCount(0);
  expect((await state(page)).hand).toBeUndefined();
  await expect(page.locator('.dom-pass')).toContainText('Pass the phone to: Player 1');
  await press(page, 'Show my tiles');
  await expect(held(page)).toHaveCount(7);
  const first = (await state(page)).hand;
  await move(page);
  await expect(page.locator('.dom-pass')).toContainText('Pass the phone to: Player 2');
  await expect(held(page)).toHaveCount(0);
  // Nothing of either hand is in the page while the phone changes hands.
  for (const tile of first) await expect(page.getByRole('button', { name: tile })).toHaveCount(0);
  await press(page, 'Show my tiles');
  expect((await state(page)).viewer).toBe(1);
  await expect(held(page)).toHaveCount(7);
  expect(errors).toEqual([]);
});

test('All Fives counts the ends and shows what a tile would score', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, path);
  await page.getByRole('combobox', { name: 'Rules' }).selectOption('fives');
  await expect(page.locator('.dom-caption').last()).toContainText('Play to: 150');
  await move(page);
  await expect(page.locator('.dom-sum')).toContainText('Ends add up to:');
  const now = await state(page);
  expect(now.rule).toBe('fives');
  expect(now.endTotal).toBeGreaterThanOrEqual(0);
  expect(errors).toEqual([]);
});

test('a phone 320 pixels wide has room for the table, and every tile can be tapped', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, path);
  await press(page, '3');
  await expect(page.locator('.dom-players li')).toHaveCount(4);
  const boxes = await held(page).evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return { width: box.width, height: box.height };
    }),
  );
  // Five each when four draw, so that there is a boneyard.
  expect(boxes).toHaveLength(5);
  for (const { width, height } of boxes) {
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a link that is not a dare opens an ordinary game', async ({ page }) => {
  await open(page, `${path}#c=v1.nonsense`);
  expect((await state(page)).toBeat).toBeNull();
  expect(
    challengeFragment({ rule: 'draw', players: 9, starter: 0, level: 'easy', seed: 1, points: 1 }),
  ).toBe('');
});

test('the hint names its tile and the keyboard keeps its place after a move', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, path);
  await press(page, 'Hint');
  await expect(page.locator('.dom-status')).toContainText(/^Hint: \d-\d/);
  await expect(page.locator('.dom-held.is-hinted')).toHaveAccessibleName(/Hint$/);
  await page.locator('.dom-held.is-hinted').press('Enter');
  await expect.poll(async () => (await state(page)).turn, { timeout: 20_000 }).toBe(0);
  // The pressed tile is gone; the focus is on another control of the game, not lost.
  await expect
    .poll(() => page.evaluate(() => !!document.activeElement?.closest('.dom-game')))
    .toBe(true);
  expect(errors).toEqual([]);
});
