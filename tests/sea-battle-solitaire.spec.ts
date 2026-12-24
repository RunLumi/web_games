import { test, expect, type Page } from '@playwright/test';
import { dailyPuzzleOf } from '../src/apps/sea-battle-solitaire/daily.ts';
import { challengeFragment } from '../src/apps/sea-battle-solitaire/link.ts';
import { createPuzzle, type Setup } from '../src/apps/sea-battle-solitaire/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const KEY = 'lumi.webgames.sea-battle-solitaire.v1';
/** A Thursday, at noon on the player's clock. */
const NOON = new Date(2026, 11, 24, 12);

async function open(page: Page, path = '') {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path || '/webgames/sea-battle-solitaire'))?.status()).toBe(200);
  await ready(page);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = async (page: Page) => {
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
};
const press = (page: Page, name: string) =>
  page.locator('.fleet-game').getByRole('button', { name, exact: true }).click();
const square = (page: Page, cell: number) => page.locator(`[data-square="${cell}"]`);

/** The answer, worked out from what the page itself says about its puzzle. */
async function answerOf(page: Page) {
  const { size, level, seed } = await state(page);
  return createPuzzle({ size, level } as Setup, seed).answer;
}

/** Tap every ship square that is not marked yet. */
async function solve(page: Page) {
  const answer = await answerOf(page);
  const { marks } = await state(page);
  for (const [cell, value] of answer.entries()) {
    if (value === 2 && marks[cell] === '0') await square(page, cell).click();
  }
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
}

async function openDaily(page: Page) {
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).not.toBeNull();
  await ready(page);
}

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

test('taps, a drag, a number and Undo change the marks', async ({ page }) => {
  await open(page);
  const start = (await state(page)).marks as string;
  const free = [...start].findIndex((mark, cell) => mark === '0' && start[cell + 1] === '0');
  for (const mark of ['2', '1', '0']) {
    await square(page, free).click();
    expect((await state(page)).marks[free]).toBe(mark);
  }
  // A square shown from the start keeps its mark.
  const given = [...start].findIndex((mark) => mark !== '0');
  await square(page, given).click({ force: true });
  expect((await state(page)).marks[given]).toBe(start[given]);

  // One drag over two squares is one step for Undo.
  const before = (await state(page)).marks;
  const from = (await square(page, free).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width * 1.5, from.y + from.height / 2, { steps: 5 });
  await page.mouse.up();
  expect((await state(page)).marks.slice(free, free + 2)).toBe('22');
  await press(page, 'Undo');
  expect((await state(page)).marks).toBe(before);

  // A number fills the open squares of its line with water.
  await page.locator('[data-place="1-0"]').click();
  expect((await state(page)).marks.slice(0, 6)).not.toContain('0');
  await press(page, 'Undo');
  expect((await state(page)).marks).toBe(before);
});

test('a hint gives its reason first and fills in second, without moving the buttons', async ({
  page,
}) => {
  await open(page);
  const { marks } = await state(page);
  const button = page.locator('.fleet-button.is-main');
  const top = (await button.boundingBox())!.y;
  await press(page, 'Hint');
  const first = await state(page);
  expect(first.marks).toBe(marks);
  expect(first.hints).toBe(1);
  await expect(page.locator('.fleet-news')).toHaveText(/line|Ships|shape|ship/);
  await expect(page.locator('.fleet-square.is-hint')).toHaveCount(first.hint.cells.length);
  expect((await button.boundingBox())!.y).toBe(top);
  await press(page, 'Fill it in');
  const second = await state(page);
  expect(second.hint).toBeNull();
  expect(second.marks).not.toBe(marks);

  // A wrong mark comes before everything else.
  const answer = await answerOf(page);
  const wrong = answer.findIndex((value, cell) => value === 1 && second.marks[cell] === '0');
  await square(page, wrong).click();
  await press(page, 'Hint');
  expect((await state(page)).hint).toEqual({ reason: 'wrong', cells: [wrong] });
  await expect(page.locator('.fleet-news')).toContainText('This mark is wrong.');
});

test('a solved puzzle keeps its time, and a link sends the same puzzle to a friend', async ({
  page,
  browser,
}) => {
  await open(page);
  await press(page, '8×8');
  await expect.poll(async () => (await state(page)).size).toBe(8);
  await ready(page);
  await square(page, (await state(page)).marks.indexOf('0')).click();
  await page.evaluate(() => window.advanceTime?.(83_000));
  await press(page, 'Undo');
  await solve(page);
  const { seed, time } = await state(page);
  expect(time).toBeGreaterThanOrEqual(8_300);
  await expect(page.locator('.fleet-result')).toBeFocused();
  await expect(page.locator('.fleet-result')).toContainText('New best time!');
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect(saved.best['8-easy']).toBe(time);

  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Sea Battle Solitaire\n8 × 8, Easy\nTime: 1:2\d\nHints used: 0\n/);

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    await open(friend, text.split('\n').at(-1)!);
    await expect.poll(async () => (await state(friend)).seed).toBe(seed);
    await expect(friend.locator('.fleet-rival')).toContainText('Friend: 1:2');
    await solve(friend);
    await expect(friend.locator('.fleet-result')).toContainText('<');
    await expect(friend.locator('.fleet-result')).not.toContainText('New best time!');
    await press(friend, 'New puzzle');
    await expect.poll(async () => (await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('the daily puzzle survives a reload and counts a run of days', async ({ page }) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await openDaily(page);
  const today = dailyPuzzleOf(dayNumber(NOON));
  expect(await state(page)).toMatchObject({ daily: 1, size: 8, level: 'medium', seed: today.seed });
  const cell = (await state(page)).marks.indexOf('0');
  await square(page, cell).click();
  await press(page, 'Hint');
  const { marks } = await state(page);
  await page.reload();
  await ready(page);
  await openDaily(page);
  expect(await state(page)).toMatchObject({ marks, hints: 1, mode: 'playing' });
  if ((await answerOf(page))[cell] !== 2) await square(page, cell).click();
  await solve(page);
  await expect(page.locator('.fleet-result')).toContainText('Days in a row: 1');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult)).toContain('Sea Battle Solitaire #1\n');

  // The solved puzzle is still there after a reload, and the next day brings a new one.
  await page.reload();
  await ready(page);
  await openDaily(page);
  expect(await state(page)).toMatchObject({ mode: 'solved', streak: 1 });
  await page.clock.setFixedTime(new Date(2026, 11, 25, 0, 5));
  await press(page, 'Daily puzzle');
  await expect.poll(async () => (await state(page)).daily).toBe(2);
  await ready(page);
  await solve(page);
  expect((await state(page)).streak).toBe(2);
  await page.clock.setFixedTime(new Date(2026, 11, 27, 9));
  expect((await state(page)).streak).toBe(0);
});

test('a friend’s link to today’s puzzle counts as the daily one', async ({ page }) => {
  await page.clock.install({ time: NOON });
  const today = dailyPuzzleOf(dayNumber(NOON));
  const link = challengeFragment({ ...today, time: 9_000, hints: 3 });
  await open(page, '/webgames/sea-battle-solitaire' + link);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await ready(page);
  await expect(page.locator('.fleet-rival')).toContainText('Friend: 1:30');
  await solve(page);
  expect((await state(page)).streak).toBe(1);
});

test('a damaged link opens a normal puzzle, and Back leaves a friend’s puzzle', async ({ page }) => {
  await open(page, '/webgames/sea-battle-solitaire#p=v1.broken');
  expect(await state(page)).toMatchObject({ mode: 'playing', size: 6, level: 'easy', rival: null });
  await page.goto('about:blank');
  await open(page);
  const link = challengeFragment({ size: 10, level: 'easy', seed: 5, time: 100, hints: 0 });
  await page.evaluate((hash) => void (location.hash = hash), link);
  await expect.poll(async () => (await state(page)).seed).toBe(5);
  await ready(page);
  await page.goBack();
  await expect.poll(async () => (await state(page)).rival).toBeNull();
  await ready(page);
  expect((await state(page)).size).toBe(6);
});

test('a puzzle can be solved with the keyboard alone', async ({ page }) => {
  await open(page);
  const { size, marks } = await state(page);
  const answer = await answerOf(page);
  await page.locator('[data-place="1-1"]').focus();
  let at = 0;
  for (const [cell, value] of answer.entries()) {
    if (value !== 2 || marks[cell] !== '0') continue;
    const down = Math.floor(cell / size) - Math.floor(at / size);
    const right = (cell % size) - (at % size);
    for (let n = 0; n < Math.abs(down); n++)
      await page.keyboard.press(down > 0 ? 'ArrowDown' : 'ArrowUp');
    for (let n = 0; n < Math.abs(right); n++)
      await page.keyboard.press(right > 0 ? 'ArrowRight' : 'ArrowLeft');
    await expect(square(page, cell)).toBeFocused();
    await page.keyboard.press('Enter');
    at = cell;
  }
  expect((await state(page)).mode).toBe('solved');
  // The numbers can be reached too: up from the first row.
  await press(page, 'New puzzle');
  await expect.poll(async () => (await state(page)).mode).toBe('playing');
  await page.locator('[data-place="1-1"]').focus();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('[data-place="0-1"]')).toBeFocused();
  await page.keyboard.press('Enter');
  const column = (await state(page)).marks.replace(/(.).{5}/g, '$1');
  expect(column).not.toContain('0');
});

test('ships that touch and lines with too many ships are shown', async ({ page }) => {
  await open(page);
  const { marks } = await state(page);
  const cell = Array.from({ length: 29 }, (_, index) => index).find(
    (index) => index % 6 < 5 && marks[index] === '0' && marks[index + 7] === '0',
  )!;
  await square(page, cell).click();
  await square(page, cell + 7).click();
  await expect(square(page, cell)).toHaveClass(/is-clash/);
  await expect(square(page, cell + 7)).toHaveClass(/is-clash/);
  for (let index = 0; index < 6; index++) {
    if ((await state(page)).marks[index] === '0') await square(page, index).click();
  }
  await expect(page.locator('[data-place="1-0"]')).toHaveClass(/is-over/);
});

test('the largest sea and the longest words fit a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['de', 'ta', 'ml', 'my', 'ar', 'el', 'hu']) {
    await open(page, `/webgames/${lang}/sea-battle-solitaire`);
    await page.locator('.fleet-choice').first().locator('button').last().click();
    await expect.poll(async () => (await state(page)).size, lang).toBe(10);
    await ready(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBeLessThanOrEqual(
      320,
    );
    const box = (await square(page, 99).boundingBox())!;
    expect(Math.min(box.width, box.height), lang).toBeGreaterThanOrEqual(27);
    const cut = await page
      .locator('.fleet-game button')
      .evaluateAll((buttons) =>
        buttons
          .filter((button) => button.scrollWidth > button.clientWidth + 1)
          .map((b) => b.textContent),
      );
    expect(cut, `${lang} cut labels`).toEqual([]);
  }
});

test('a drag that ends outside the sea stops there', async ({ page }) => {
  await open(page);
  const start = (await state(page)).marks as string;
  const cell = start.indexOf('0');
  const box = (await square(page, cell).boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.down();
  await page.mouse.move(2, box.y - 150, { steps: 4 });
  await page.mouse.up();
  const { marks } = await state(page);
  const far = (await square(page, 35).boundingBox())!;
  await page.mouse.move(box.x + 5, box.y + 5);
  await page.mouse.move(far.x + 5, far.y + 5, { steps: 12 });
  expect((await state(page)).marks).toBe(marks);
  const next = marks.indexOf('0');
  await square(page, next).click();
  expect((await state(page)).marks[next]).toBe('2');
});

test('another tab never loses today’s solved puzzle, and thinking time counts', async ({
  page,
  context,
}) => {
  await page.clock.install({ time: NOON });
  await open(page);
  await openDaily(page);
  const cell = (await answerOf(page)).findIndex((value) => value === 2);
  const open0 = (await state(page)).marks.indexOf('0');
  await square(page, open0).click();
  await page.evaluate(() => window.advanceTime?.(600_000));
  // The unfinished puzzle comes back by itself, with the ten minutes.
  await page.reload();
  await ready(page);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  await ready(page);
  expect((await state(page)).time).toBeGreaterThanOrEqual(60_000);

  const other = await context.newPage();
  await other.clock.install({ time: NOON });
  await open(other);
  await expect.poll(async () => (await state(other)).daily).toBe(1);
  await ready(other);
  if ((await answerOf(other))[open0] !== 2) await square(other, open0).click();
  await solve(other);
  const board = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).board, KEY);
  const solved = await board();
  expect(solved.done).toBe(true);
  await square(page, open0).click();
  await square(page, cell).click();
  expect(await board()).toEqual(solved);
});

test('names tell a screen reader what the pictures show', async ({ page }) => {
  await open(page);
  const { rows, hint } = await state(page);
  expect(hint).toBeNull();
  await expect(page.locator('[data-place="1-0"]')).toHaveAttribute(
    'aria-label',
    new RegExp(`^Row 1: \\d/${rows[0]}, water \\+\\d$`),
  );
  await expect(page.locator('.fleet-square.is-given').first()).toHaveAttribute('aria-disabled', 'true');
  const end = page.locator('.fleet-square.is-given:is(.is-up, .is-down, .is-left, .is-right)').first();
  await expect(end).toHaveAttribute('aria-label', /: ship\. Row \d, Column \d: ship$/);
  await press(page, 'Hint');
  await expect(page.locator('.fleet-news')).toContainText(/Row \d, Column \d.*: (ship|water)/);
});
