import { test, expect, type Page } from '@playwright/test';
import { rollOf } from '../src/apps/backgammon/rules.ts';
import { locales } from '../src/lib/i18n/locales.ts';
import { backgammonState as state, playBackgammonStep } from './backgammon-play.ts';

const root = '/webgames';
const path = '/backgammon';
const storageKey = 'lumi.webgames.backgammon.v1';
/** With these dice the player starts, and always taking the first step on offer wins the quick game. */
const WINNING_SEED = 10;

declare global {
  interface Window {
    copiedResult?: string;
  }
}

async function open(page: Page, target: string, seed: number) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript((fixed) => {
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array) values.fill(fixed);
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

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const place = (page: Page, id: string | number) => page.locator(`[data-place="${id}"]`);
const status = (page: Page) => page.locator('.backgammon-status');

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** Play the first side until the game ends or `stop` says so; the computer plays the second. */
async function playOn(page: Page, stop = async () => false) {
  for (;;) {
    const { mode, turn, ready } = await state(page);
    if (mode !== 'playing' || (await stop())) return;
    if (ready && turn === 1) {
      await playBackgammonStep(page);
      continue;
    }
    await page.waitForFunction(
      () => {
        const now = JSON.parse(window.render_game_to_text?.() ?? '{}');
        return now.mode !== 'playing' || (now.ready && now.turn === 1);
      },
      undefined,
      { timeout: 20_000 },
    );
  }
}

test('a win is recorded and shared as a challenge with the same dice', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000);
  const errors = collectErrors(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  await open(page, path, WINNING_SEED);
  await page.getByRole('combobox', { name: 'Rules' }).selectOption('quick');
  await playOn(page);
  await expect(status(page)).toContainText('Wins: You');
  const won = await state(page);
  expect(won.streak).toEqual({ now: 1, best: 1 });
  await press(page, 'Share result');
  const shared = await page.evaluate(() => window.copiedResult ?? '');
  expect(shared).toMatch(/^Backgammon\nComputer \(Easy\): 1–0\nTurns: \d+\nhttp.*#c=v1\./);

  const context = await browser.newContext({ baseURL, viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const { hash } = new URL(shared.split('\n').at(-1)!);
    // The friend's own random numbers are different; the link decides the dice.
    await open(friend, path + hash, 77);
    await expect(friend.locator('.backgammon-dare')).toHaveText(`Turns to beat: ${won.turns}`);
    expect(await state(friend)).toMatchObject({
      rule: 'quick',
      toBeat: won.turns,
      dice: rollOf('quick', WINNING_SEED, 0),
    });
    await playOn(friend);
    expect((await state(friend)).moves).toEqual(won.moves);
    // The link can be opened again with the dice known, so it does not count for the streak.
    expect((await state(friend)).streak).toEqual({ now: 0, best: 0 });
    await press(friend, 'New game');
    await expect(friend.locator('.backgammon-dare')).toHaveCount(0);
    expect(new URL(friend.url()).hash).toBe('');
    expect((await state(friend)).dice).toEqual(rollOf('quick', 77, 0));
  } finally {
    await context.close();
  }
  // A game in a request. A script whose hashed name ends in v1 is not one.
  expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
  expect(errors).toEqual([]);
});

test('leaving a game after five turns ends the streak', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript((key) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    const streaks = { easy: { now: 2, best: 4 }, medium: none, hard: none };
    localStorage.setItem(key, JSON.stringify({ rule: 'classic', level: 'easy', streaks }));
  }, storageKey);
  await open(page, path, 1);
  const streak = page.locator('.backgammon-streak');
  await expect(streak).toHaveText(/Win streak: 2\s*Best: 4/);
  await playOn(page, async () => (await state(page)).turns >= 4);
  await page.reload();
  await expect(streak).toContainText('Win streak: 2');
  await playOn(page, async () => (await state(page)).turns >= 5);
  // Another level is another game, so it leaves this one as well.
  await press(page, 'Hard');
  await press(page, 'Easy');
  await expect(streak).toHaveText(/Win streak: 0\s*Best: 4/);
});

test('steps can be undone until the turn is ended', async ({ page }) => {
  const errors = collectErrors(page);
  // Player 1 starts with 5 and 4.
  await open(page, path, 1);
  await press(page, 'One phone');
  await expect(status(page)).toContainText('Turn: Player 1');
  await expect(page.getByRole('img', { name: 'Dice: 5, 4' })).toBeVisible();
  const before = (await state(page)).board;
  const end = page.getByRole('button', { name: 'End turn', exact: true });
  await expect(end).toHaveAttribute('aria-disabled', 'true');

  await place(page, 13).click();
  await expect(place(page, 13)).toHaveAttribute('aria-pressed', 'true');
  // One die, the other, or both.
  await expect(page.locator('.is-target')).toHaveCount(3);
  await place(page, 4).click();
  await expect(end).toHaveAttribute('aria-disabled', 'false');
  await press(page, 'Undo');
  await press(page, 'Undo');
  expect((await state(page)).board).toEqual(before);

  await place(page, 13).click();
  await place(page, 13).click();
  await expect(page.locator('.is-target')).toHaveCount(0);
  await place(page, 13).click();
  await place(page, 9).click();
  await expect(place(page, 9)).toHaveAccessibleName('Point 9: Player 1 1');
  await playBackgammonStep(page);
  await end.click();
  await expect(status(page)).toContainText('Turn: Player 2');
  await expect(status(page)).toContainText('Player 1: 13 → 9');
  // The roll is read out with the turn, and the arrow keeps its direction in every language.
  await expect(status(page)).toContainText(/Player 2\. Dice: \d, \d/);
  await expect(status(page).locator('bdi').first()).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('button', { name: 'Undo', exact: true })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  expect(errors).toEqual([]);
});

test('the keyboard walks the board and plays', async ({ page }) => {
  for (const width of [375, 1024]) {
    await page.setViewportSize({ width, height: 800 });
    await open(page, path, 1);
    await press(page, 'One phone');
    await place(page, 1).focus();
    const [far, across] = width < 700 ? ['ArrowUp', 'ArrowLeft'] : ['ArrowLeft', 'ArrowUp'];
    for (let step = 0; step < 6; step++) await page.keyboard.press(far);
    // The bar lies between points 6 and 7.
    await expect(place(page, 'bar')).toBeFocused();
    await place(page, 8).focus();
    await page.keyboard.press(across);
    await expect(place(page, 17)).toBeFocused();
    await place(page, 8).focus();
    await page.keyboard.press('Enter');
    await place(page, 3).focus();
    await page.keyboard.press('Space');
    expect((await state(page)).moves).toEqual([85]);
  }
});

test('points are wide rows on a phone and flat on wide screens', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, path, 1);
  const phone = (await place(page, 6).boundingBox())!;
  expect(phone.width).toBeGreaterThanOrEqual(140);
  expect(phone.height).toBeGreaterThanOrEqual(30);
  // The roll is on the first screen, before any scrolling.
  const dice = (await page.locator('.backgammon-dice').boundingBox())!;
  expect(dice.y + dice.height).toBeLessThanOrEqual(640);
  // Fifteen checkers on one point stay inside it.
  await page.getByRole('combobox', { name: 'Rules' }).selectOption('long');
  await press(page, 'One phone');
  const head = (await place(page, 24).boundingBox())!;
  const last = (await place(page, 24).locator('.backgammon-checker').last().boundingBox())!;
  expect(last.x + last.width).toBeLessThanOrEqual(head.x + head.width + 0.5);
  await expect(place(page, 24)).toContainText('15');
  // A machine without the font of a language draws one full box per digit.
  const wide = await page.locator('.backgammon-number').evaluateAll(
    (numbers) =>
      numbers.filter((number) => {
        number.textContent = '口口';
        return number.scrollWidth > number.clientWidth;
      }).length,
  );
  expect(wide).toBe(0);
  const pushed = (await place(page, 24).locator('.backgammon-checker').last().boundingBox())!;
  expect(pushed.x + pushed.width).toBeLessThanOrEqual(head.x + head.width + 0.5);

  await page.setViewportSize({ width: 1024, height: 800 });
  const flat = (await place(page, 24).boundingBox())!;
  expect(flat.height).toBeGreaterThan(flat.width * 2);
  const tall = (await place(page, 24).locator('.backgammon-checker').last().boundingBox())!;
  expect(tall.y + tall.height).toBeLessThanOrEqual(flat.y + flat.height + 0.5);
});

test('labels stay inside their buttons in every language on a small phone', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const { id, urlPrefix } of locales) {
    await open(page, (urlPrefix ? `/${urlPrefix}` : '') + path, 1);
    const spilled = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.backgammon-game button, .backgammon-game p')]
        .filter((element) => element.scrollWidth > element.clientWidth + 1)
        .map((element) => element.className + ': ' + element.textContent),
    );
    expect(spilled, id).toEqual([]);
    const { rule } = await state(page);
    const isLong = ['ru', 'uk', 'be', 'kk', 'uz', 'az', 'hy'].includes(id);
    expect(rule, id).toBe(isLong ? 'long' : 'classic');
  }
});
