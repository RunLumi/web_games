import { test, expect, type Page } from '@playwright/test';
import { challengeFragment, readChallenge } from '../src/apps/mexican-train/link.ts';
import { dealOf } from '../src/apps/mexican-train/saves.ts';
import { tiles } from '../src/apps/mexican-train/rules.ts';

const root = '/webgames';
const path = '/mexican-train';
/** With this deal the player who always takes the first tile that fits goes out first. */
const SEED = 1;

declare global {
  interface Window {
    copiedResult?: string;
    printed?: boolean;
  }
}

/** The clock stands still until it is moved, so the computers answer at the test's pace. */
async function open(page: Page, target: string, seed = SEED) {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((value) => {
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array) values.fill(value);
      return values;
    };
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  }, seed);
  expect((await page.goto(root + target))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const held = (page: Page) => page.locator('.mt-held');

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** One move of the player: the first tile that fits, on the first train offered, or a draw or pass. */
async function move(page: Page) {
  const fitting = page.locator('.mt-held.is-playable').first();
  if (await fitting.count()) {
    await fitting.click();
    const train = page.locator('.mt-end.is-lit').first();
    if (await train.count()) await train.click();
  } else {
    await page.getByRole('button', { name: /^(Draw a tile|Pass)$/ }).click();
  }
}

/** Play until the round ends, moving the clock whenever the computers have the turn. */
async function playRound(page: Page) {
  for (let turns = 0; turns < 400; turns++) {
    const { mode, turn } = await state(page);
    if (mode === 'over' || mode === 'gameover') return;
    if (turn === 0) await move(page);
    else await page.clock.runFor(800);
  }
  throw new Error('The round did not end.');
}

test('a round against computers is played out, shared as a dare and kept for later', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  await open(page, path);
  await press(page, '1');
  await press(page, 'Double 9');
  const dealt = dealOf({ set: 9, players: 2, seed: SEED }, 0).hands[0].map((tile) =>
    tiles[tile].join('-'),
  );
  expect((await state(page)).hand).toEqual(dealt);
  await expect(held(page)).toHaveCount(12);
  await expect(page.locator('.mt-train')).toHaveCount(3);
  await playRound(page);

  const over = await state(page);
  expect(over.result).not.toBeNull();
  await expect(page.locator('.mt-hands li')).toHaveCount(2);
  await expect(page.locator('.mt-result')).toContainText('Lowest total wins');

  // A reload brings the finished round back.
  await page.reload();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect.poll(async () => (await state(page)).totals).toEqual(over.totals);

  await press(page, 'Share result');
  await expect(page.locator('.mt-notice')).toHaveText('Result ready to share.');
  const message = await page.evaluate(() => window.copiedResult);
  const link = new URL(message!.split('\n').at(-1)!);
  const dare = readChallenge(link.hash);

  // The next round keeps the totals and starts from the next station.
  await press(page, 'Next round');
  const next = await state(page);
  expect(next.round).toBe(1);
  expect(next.engine).toBe(8);
  expect(next.totals).toEqual(over.totals);

  if (over.result.winner === 0) {
    expect(dare).toMatchObject({ set: 9, players: 2, engine: 9, seed: SEED });
    const friend = await browser.newPage({ baseURL });
    await open(friend, path + link.hash);
    expect((await state(friend)).toBeat).toBe(dare!.points);
    expect((await state(friend)).hand).toEqual(dealt);
    await expect(friend.locator('.mt-dare')).toContainText(`Points to beat: ${dare!.points}`);
    await friend.close();
    // The dare travels only in the link: no request carries it.
    expect(requests.filter((url) => url.includes(link.hash.slice(3)))).toEqual([]);
  } else {
    expect(dare).toBeNull();
  }
  expect(errors).toEqual([]);
});

test('the hint names a tile, a train and why, and the keyboard keeps its place', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, path);
  await press(page, 'Hint');
  await expect(page.locator('.mt-status')).toContainText(/^Hint: \d+-\d+, [^:]+: [a-z]/);
  await expect(page.locator('.mt-held.is-hinted')).toHaveAccessibleName(/Hint$/);
  await page.locator('.mt-held.is-hinted').press('Enter');
  const lit = page.locator('.mt-end.is-lit.is-hinted');
  if (await lit.count()) await lit.press('Enter');
  await page.clock.runFor(4_000);
  await expect.poll(async () => (await state(page)).turn).toBe(0);
  // The pressed tile is gone; the focus is on another control of the game, not lost.
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.mt-game'))).toBe(true);
  expect(errors).toEqual([]);
});

test('the longest train is numbered in the hand', async ({ page }) => {
  await open(page, path);
  await press(page, 'Show my longest train');
  const places = await page.locator('.mt-place').allTextContents();
  expect(places.length).toBeGreaterThan(0);
  expect(places).toEqual(places.map((_, index) => String(index + 1)));
});

test('two people on one phone never see each other’s tiles', async ({ page }) => {
  const errors = collectErrors(page);
  await open(page, path);
  await press(page, '1');
  await press(page, 'One phone');
  await expect(held(page)).toHaveCount(0);
  expect((await state(page)).hand).toBeUndefined();
  await expect(page.locator('.mt-pass')).toContainText('Pass the phone to: Player 1');
  await press(page, 'Show my tiles');
  await expect(held(page)).toHaveCount(15);
  const first = (await state(page)).hand;
  // Play on until the phone changes hands: a double keeps the turn.
  for (let i = 0; i < 4 && (await state(page)).mode === 'play'; i++) await move(page);
  await expect(page.locator('.mt-pass')).toContainText('Pass the phone to: Player 2');
  await expect(held(page)).toHaveCount(0);
  // Nothing of the first hand is in the page while the phone changes hands.
  for (const tile of first) await expect(page.getByRole('button', { name: tile })).toHaveCount(0);
  await press(page, 'Show my tiles');
  expect((await state(page)).viewer).toBe(1);
  expect(errors).toEqual([]);
});

test('the score sheet adds up, is kept, and prints alone', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => (window.print = () => void (window.printed = true)));
  await open(page, `${path}#sheet`);
  await expect(page.locator('.mt-table')).toBeVisible();
  await page.getByRole('textbox', { name: 'Name 1' }).fill('Ana');
  await page.getByRole('textbox', { name: 'Ana, Station 12-12' }).fill('7');
  for (const player of [2, 3, 4]) {
    await page.getByRole('textbox', { name: `Player ${player}, Station 12-12` }).fill('20');
  }
  await expect(page.locator('.mt-leads')).toHaveText('In the lead: Ana');
  await page.getByRole('textbox', { name: 'Ana, Station 11-11' }).fill('30');
  await expect(page.locator('.mt-leads')).toHaveText('');
  await page.reload();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Ana, Station 11-11' })).toHaveValue('30');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Ana: 37');

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.mt-sheets')).toBeVisible();
  await expect(page.locator('.mt-sheets')).toContainText('Ana');
  await expect(page.locator('.mt-pad')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await press(page, 'Print');
  expect(await page.evaluate(() => window.printed)).toBe(true);

  await press(page, 'Clear');
  await press(page, 'Clear everything?');
  await expect(page.getByRole('textbox', { name: 'Player 1, Station 11-11' })).toHaveValue('');
  expect(errors).toEqual([]);
});

test('a phone 320 pixels wide has room for five trains, and every tile can be tapped', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, path);
  await expect(page.locator('.mt-train')).toHaveCount(5);
  await expect(held(page)).toHaveCount(15);
  const boxes = await held(page).evaluateAll((buttons) =>
    buttons.map((button) => {
      const box = button.getBoundingClientRect();
      return { width: box.width, height: box.height };
    }),
  );
  for (const { width, height } of boxes) {
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await press(page, 'Score sheet');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('a link that is not a dare opens an ordinary game', async ({ page }) => {
  await open(page, `${path}#c=v1.nonsense`);
  expect((await state(page)).toBeat).toBeNull();
  expect(
    challengeFragment({
      set: 12,
      players: 9,
      engine: 12,
      starter: 0,
      level: 'easy',
      seed: 1,
      points: 1,
    }),
  ).toBe('');
});
