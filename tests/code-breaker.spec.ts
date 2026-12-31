import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf, LINK_PREFIX } from '../src/apps/code-breaker/puzzle.ts';
import {
  codesOf,
  createPuzzle,
  isSame,
  kindOf,
  type Code,
  type Level,
} from '../src/apps/code-breaker/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const KEY = 'lumi.webgames.code-breaker.v1';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2026, 11, 25, 12);

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/code-breaker'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const press = (page: Page, name: string) =>
  page.locator('.tin-game').getByRole('button', { name, exact: true }).click();
const key = (page: Page, symbol: number) => page.locator(`[data-key="${symbol}"]`);
const place = (page: Page, at: number) => page.locator(`[data-place="${at}"]`);
const marks = async (page: Page): Promise<string> => (await state(page)).marks;
const copied = (page: Page) => page.evaluate(() => window.copiedResult ?? '');

async function secret(page: Page): Promise<Code> {
  const { kind, seed } = await state(page);
  return createPuzzle(kind, seed).code;
}
async function choose(page: Page, level: Level) {
  await page.locator(`[data-level-choice="${level}"]`).click();
  await expect.poll(async () => (await state(page)).kind).toBe(kindOf(level));
}
async function guess(page: Page, code: Code) {
  for (const symbol of code) await key(page, symbol).click();
  await press(page, 'Check');
}
/** A code that is not the secret one. */
async function wrongCode(page: Page, skip = 0): Promise<Code> {
  const code = await secret(page);
  return codesOf((await state(page)).kind).filter((other) => !isSame(other, code))[skip];
}

// A click that cannot work should not take the whole minute of a test.
test.use({ actionTimeout: 10_000 });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 375, height: 812 });
});
test.afterEach(() => expect(errors).toEqual([]));

test('keys fill the row, a used colour moves, and only a full row is checked', async ({ page }) => {
  await open(page);
  await expect(page.locator('.tin-news')).toHaveText('Fill every place, then press “Check”.');
  // It does nothing yet, so the click must not wait until the button is ready.
  await page.locator('.tin-actions .is-main').click({ force: true });
  expect(await marks(page)).toBe('.----');
  await key(page, 0).click();
  await key(page, 1).click();
  expect(await marks(page)).toBe('.01--');
  // Every colour is at most once in an easy code.
  await key(page, 0).click();
  expect(await marks(page)).toBe('.-10-');
  await press(page, 'Erase');
  expect(await marks(page)).toBe('.-1--');
  await place(page, 3).click();
  await key(page, 5).click();
  expect(await marks(page)).toBe('.-1-5');
  await key(page, 2).click();
  await key(page, 3).click();
  expect(await marks(page)).toBe('.2135');
  await press(page, 'Check');
  const now = await state(page);
  expect(now.marks).toBe('2135.----');
  const { placed, misplaced } = now.answers[0];
  const first = page.locator('.tin-rows li').first();
  await expect(first.locator('.is-placed')).toHaveCount(placed);
  await expect(first.locator('.is-misplaced')).toHaveCount(misplaced);
  await expect(first.locator('.sr-only')).toHaveText(
    `Yellow, Blue, Green, Orange. Right place: ${placed}. Wrong place: ${misplaced}.`,
  );
  await expect(page.locator('.tin-news')).toHaveText(`Codes still possible: ${now.possible}`);
  await expect(page.locator('.tin-said')).toHaveText(
    `Right place: ${placed}. Wrong place: ${misplaced}.`,
  );
});

test('a broken code keeps the fewest guesses, and a link sends it to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await choose(page, 'medium');
  await guess(page, await wrongCode(page));
  await guess(page, await wrongCode(page, 9));
  await guess(page, await secret(page));
  const { seed, mode, best } = await state(page);
  expect({ mode, best }).toEqual({ mode: 'solved', best: 3 });
  await expect(page.locator('.tin-result')).toBeFocused();
  await expect(page.locator('.tin-result')).toContainText('New best!');
  const saved = JSON.parse((await page.evaluate((name) => localStorage.getItem(name), KEY))!);
  expect(saved.best).toEqual({ [kindOf('medium')]: 3 });
  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await copied(page);
  // The dots of each guess, but no colour.
  expect(text).toMatch(
    /^Code Breaker\nGuesses: 3 · Medium\n([⚫⚪]+|➖)\n([⚫⚪]+|➖)\n⚫⚫⚫⚫\nhttp/u,
  );

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    const requests: string[] = [];
    friend.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
    const link = text.split('\n').at(-1)!;
    await open(friend, link);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.tin-rival')).toHaveText('Friend: Guesses 3 · Hints used 0');
    await guess(friend, await secret(friend));
    await expect(friend.locator('.tin-result')).toContainText('You 1 < 3 Friend');
    await expect(friend.locator('.tin-result')).not.toContainText('New best!');
    const hidden = new URL(link).hash.slice(LINK_PREFIX.length);
    expect(requests.filter((request) => request.includes(hidden))).toEqual([]);
    await press(friend, 'New code');
    await expect.poll(async () => (await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('a player makes a code, and a friend breaks exactly that one', async ({ page, browser }) => {
  await open(page);
  await choose(page, 'hard');
  await key(page, 6).click();
  await page.locator('[data-make]').click();
  expect((await state(page)).mode).toBe('making');
  await page.locator('.tin-actions .is-main').click({ force: true });
  expect(await copied(page)).toBe('');
  const mine = [7, 7, 0, 3, 6];
  for (const symbol of mine) await key(page, symbol).click();
  await press(page, 'Send link');
  await expect(page.getByText('Link ready to send.')).toBeVisible();
  const text = await copied(page);
  expect(text).toMatch(/^Code Breaker\nI made a secret code\. Can you crack it\?\nhttp/);
  // The game that was begun before is still there.
  await press(page, 'Cancel');
  expect(await state(page)).toMatchObject({ mode: 'playing', marks: '.6----' });

  const context = await browser.newContext({ viewport: { width: 375, height: 700 } });
  try {
    const friend = await context.newPage();
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).kind).toBe(kindOf('hard'));
    await expect(friend.locator('.tin-rival')).toHaveText('A friend made this code for you.');
    expect(await secret(friend)).toEqual(mine);
    await guess(friend, [7, 7, 0, 3, 5]);
    expect((await state(friend)).answers).toEqual([{ placed: 4, misplaced: 0 }]);
    // Half finished, it comes back after a reload, still as a friend's.
    await friend.reload();
    await ready(friend);
    await expect(friend.locator('.tin-rival')).toHaveText('A friend made this code for you.');
    expect(await marks(friend)).toBe('77035.-----');
    await guess(friend, mine);
    expect((await state(friend)).mode).toBe('solved');
    await expect(friend.locator('.tin-result')).toContainText('Guesses: 2');
    await expect(friend.locator('.tin-result')).not.toContainText('Friend');
  } finally {
    await context.close();
  }
});

test('hints show a code that fits, judge a full row and ring the answer it breaks', async ({ page }) => {
  await open(page);
  await choose(page, 'medium');
  const height = async () => (await page.locator('.tin-bar').boundingBox())!.height;
  const before = await height();
  await press(page, 'Hint');
  let now = await state(page);
  expect(now.hint).toMatchObject({ reason: 'code', row: null });
  expect(now.marks).toBe('.----');
  await expect(page.locator('.tin-draft .tin-piece')).toHaveCount(4);
  await expect(page.locator('.tin-said')).toContainText('This code fits every answer so far.');
  expect(await height()).toBe(before);
  await press(page, 'Do it');
  now = await state(page);
  expect(now.marks).toMatch(/^\d{4}\.----$/);
  if (now.mode === 'solved') throw new Error('A test needs a code that is not the first hint.');

  // The same guess once more cannot be the code.
  const tried = [...now.marks.slice(0, 4)].map(Number);
  for (const symbol of tried) await key(page, symbol).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'clash', row: 0 });
  await expect(page.locator('.tin-rows li').first()).toHaveClass(/is-marked/);
  await expect(page.locator('.tin-news')).toContainText('This cannot be the code');
  expect(await height()).toBe(before);
  await press(page, 'Do it');
  expect(await marks(page)).toBe(`${tried.join('')}.----`);

  for (const symbol of await secret(page)) await key(page, symbol).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toMatchObject({ reason: 'fits' });
  await press(page, 'Do it');
  expect(await state(page)).toMatchObject({ mode: 'solved', hints: 3, best: null });
  await expect(page.locator('.tin-result')).not.toContainText('New best!');
});

test('a code that a hint shows can be checked and changed like an own one', async ({ page }) => {
  await open(page);
  await key(page, 5).click();
  await press(page, 'Hint');
  const { code } = (await state(page)).hint;
  await place(page, 3).click();
  // Another colour in the last place; a used one leaves its old place.
  const other = [0, 1, 2, 3, 4, 5].find((symbol) => !code.includes(symbol))!;
  await key(page, other).click();
  expect(await marks(page)).toBe(`.${code.slice(0, 3).join('')}${other}`);
  await press(page, 'Check');
  expect(await marks(page)).toBe(`${code.slice(0, 3).join('')}${other}.----`);
  await press(page, 'Hint');
  const next = (await state(page)).hint.code;
  await press(page, 'Check');
  expect((await marks(page)).split('.')[0].split(',')[1]).toBe(next.join(''));
});

test('the keyboard keeps its place when a code is made and when that is cancelled', async ({ page }) => {
  await open(page);
  await page.locator('[data-make]').focus();
  await page.keyboard.press('Enter');
  await expect(place(page, 0)).toBeFocused();
  await expect(page.locator('.tin-said')).toHaveText('Fill in your secret code, then send the link.');
  await page.keyboard.type('1234');
  await expect(page.locator('.tin-draft .tin-piece')).toHaveCount(4);
  // In a full row the arrows still go one place at a time.
  await page.keyboard.press('ArrowRight');
  await expect(place(page, 1)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Link ready to send.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-make]')).toBeFocused();
  await expect(page.locator('.tin-said')).toHaveText('');
  await expect(page.getByText('Link ready to send.')).toHaveCount(0);
  expect(await marks(page)).toBe('.----');
});

test('an unfinished code of each level comes back after a reload', async ({ page }) => {
  await open(page);
  await choose(page, 'digits');
  await expect(page.locator('.tin-keys button')).toHaveCount(10);
  await guess(page, await wrongCode(page));
  await key(page, 9).click();
  await page.evaluate(() => window.advanceTime?.(60_000));
  const kept = await state(page);
  await choose(page, 'easy');
  await key(page, 2).click();
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ kind: kindOf('easy'), marks: '.2---' });
  await choose(page, 'digits');
  expect(await state(page)).toMatchObject({ seed: kept.seed, marks: kept.marks });
  expect((await state(page)).time).toBeGreaterThanOrEqual(6_000);
  await press(page, 'New code');
  await expect.poll(async () => (await state(page)).seed).not.toBe(kept.seed);
  expect(await marks(page)).toBe('.----');
});

test('the daily code survives a reload and counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await press(page, 'Daily code');
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await state(page)).toMatchObject(dailyPuzzleOf(dayNumber(NOON)));
  await guess(page, await wrongCode(page));
  const before = await marks(page);
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  expect(await marks(page)).toBe(before);
  await guess(page, await secret(page));
  await expect(page.locator('.tin-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await copied(page)).toContain('Code Breaker #1\nGuesses: 2 · Medium\n');

  await page.clock.setFixedTime(new Date(2026, 11, 26, 0, 5));
  await press(page, 'Daily code');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  expect((await state(page)).kind).toBe(kindOf('hard'));
  await guess(page, await secret(page));
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 2 });
});

test('a damaged link and damaged storage open a normal game', async ({ page }) => {
  await open(page, '/webgames/code-breaker#c=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', kind: 0, rival: null });
  await page.goto('about:blank');
  // A link of a game that counts no turns.
  const old = challengeFragment(LINK_PREFIX, { kind: 1, seed: 5, time: 1, hints: 0 });
  await page.addInitScript(
    ([name, text]) => localStorage.setItem(name, text),
    [
      KEY,
      JSON.stringify({
        kind: 0,
        last: 'free',
        free: { 0: { kind: 0, seed: 1, marks: '0099.----', time: 5, hints: 0, rival: null } },
      }),
    ],
  );
  await open(page, `/webgames/code-breaker${old}`);
  expect(await state(page)).toMatchObject({ kind: 0, rival: null, marks: '.----' });
});

test('a code can be broken with the keyboard alone', async ({ page }) => {
  await open(page);
  await choose(page, 'medium');
  await place(page, 0).focus();
  await page.keyboard.press('1');
  await page.keyboard.press('1');
  await page.keyboard.press('9');
  expect(await marks(page)).toBe('.00--');
  await page.keyboard.press('Backspace');
  expect(await marks(page)).toBe('.0---');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(place(page, 3)).toBeFocused();
  await page.keyboard.press('6');
  expect(await marks(page)).toBe('.0--5');
  // Digits go into the ringed place wherever the focus is in the game.
  for (const [at, symbol] of (await secret(page)).entries()) {
    await place(page, at).click();
    await page.keyboard.press(String(symbol + 1));
  }
  await page.keyboard.press('Enter');
  expect((await state(page)).mode).toBe('solved');
  await expect(page.locator('.tin-result')).toBeFocused();
});

test('many guesses scroll, and the last answer and the keys stay on the screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await choose(page, 'hard');
  for (let count = 0; count < 14; count++) await guess(page, await wrongCode(page, count * 700));
  const last = (await page.locator('[data-row="13"]').boundingBox())!;
  const bar = (await page.locator('.tin-bar').boundingBox())!;
  expect(last.y).toBeGreaterThanOrEqual(0);
  expect(last.y + last.height).toBeLessThanOrEqual(bar.y + 1);
  expect(bar.y + bar.height).toBeLessThanOrEqual(641);
});

// Three parts, so that they can run side by side.
for (const part of [0, 1, 2]) {
  test(`everything fits a narrow phone in every language, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    // Every language starts afresh, with the same codes: now and then a hint guesses a random one,
    // and a finished round has no keys to measure.
    await page.addInitScript(() => {
      localStorage.clear();
      Object.defineProperty(crypto, 'getRandomValues', {
        configurable: true,
        value: (values: Uint32Array) => values.fill(7),
      });
    });
    for (const { id } of locales.filter((_, index) => index % 3 === part)) {
      await open(page, `/webgames/${id === 'en' ? '' : `${id}/`}code-breaker`);
      const found = await page.evaluate(async () => {
        const find = <Item extends Element>(selector: string) => document.querySelector<Item>(selector)!;
        const click = (selector: string) => find<HTMLElement>(selector).click();
        const drawn = () =>
          new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const game = find<HTMLElement>('.tin-game');
        const problems: string[] = [];
        const bar = () => find('.tin-bar').getBoundingClientRect().height;
        const look = (when: string) => {
          for (const button of game.querySelectorAll('button')) {
            if (button.scrollWidth > button.clientWidth + 1) {
              problems.push(`${when}: ${button.textContent} is cut`);
            }
          }
          if (document.documentElement.scrollWidth > 320) problems.push(`${when}: too wide`);
        };
        // Other systems have wider fonts, so everything is also tried with wider letters.
        for (const spacing of ['0px', '1px']) {
          game.style.letterSpacing = spacing;
          for (const level of ['digits', 'hard']) {
            click(`[data-level-choice="${level}"]`);
            await drawn();
            const before = bar();
            if (before > 330) problems.push(`${spacing} ${level}: the bar is ${before} px high`);
            click('.tin-bar .is-hint');
            await drawn();
            if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the hint moved the keys`);
            click('.tin-bar .is-hint');
            await drawn();
            if (Math.abs(bar() - before) > 1) problems.push(`${spacing}: the answer moved the keys`);
            look(`${spacing} ${level}`);
            for (const row of document.querySelectorAll('.tin-rows li')) {
              if (row.scrollWidth > row.clientWidth + 1) problems.push(`${spacing} ${level}: row cut`);
            }
          }
          click('[data-make]');
          await drawn();
          look(`${spacing} making`);
          click('.tin-actions .tin-button:nth-child(2)');
          await drawn();
        }
        return problems;
      });
      expect.soft(found, id).toEqual([]);
    }
  });
}

test('the game fits a computer screen, also in full screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page);
  await choose(page, 'hard');
  await page.locator('[data-fullscreen-toggle]').click();
  await expect.poll(async () => (await state(page)).fullScreen).toBe(true);
  const bar = (await page.locator('.tin-bar').boundingBox())!;
  expect(bar.y + bar.height).toBeLessThanOrEqual(900);
  await page.keyboard.press('Escape');
});
