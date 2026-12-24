import { test, expect, type Page } from '@playwright/test';
import { challengeFragment } from '../src/apps/sequence-memory/link.ts';
import { sequenceOf } from '../src/apps/sequence-memory/rules.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const KEY = 'lumi.webgames.sequence-memory.v1';
const PATH = '/webgames/sequence-memory';

async function open(page: Page, path = PATH) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const pane = (page: Page, tile: number) => page.locator(`[data-pane="${tile}"]`);

/** Let the playback end at once. */
async function watch(page: Page) {
  await expect.poll(async () => (await state(page)).mode).toBe('watching');
  await page.evaluate(() => window.advanceTime?.(60_000));
  await expect.poll(async () => (await state(page)).mode).toBe('input');
}

/** Repeat sequences without a mistake until this many steps are done. */
async function reach(page: Page, score: number) {
  while ((await state(page)).score < score) {
    await watch(page);
    const { steps, order } = await state(page);
    for (const tile of order === 'forward' ? steps : steps.toReversed()) await pane(page, tile).click();
  }
}

/** The lights of the playback that is running, in the order they are seen. */
async function watched(page: Page) {
  const seen: number[] = [];
  let last: number | null = null;
  await expect
    .poll(
      async () => {
        const { lit, mode } = await state(page);
        if (lit !== null && lit !== last) seen.push(lit);
        last = lit;
        return mode;
      },
      { intervals: [40], timeout: 15_000 },
    )
    .not.toMatch(/watching|review/);
  return seen;
}

async function slip(page: Page) {
  await watch(page);
  const { steps, order, board } = await state(page);
  const right = order === 'forward' ? steps[0] : steps.at(-1);
  await pane(page, (right + 1) % board).click();
  await expect.poll(async () => (await state(page)).mode).toBe('finished');
  return right;
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a sequence grows until a mistake, which shows the right light and keeps the best', async ({
  page,
}) => {
  await open(page);
  expect((await state(page)).steps).toBeNull();
  const start = (await page.getByRole('button', { name: 'Start', exact: true }).boundingBox())!;
  expect(start.y + start.height).toBeLessThanOrEqual(640);
  await press(page, 'Start');
  await expect(page.locator('.sequence-task')).toContainText('Watch');
  await expect(pane(page, 0)).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('button', { name: '4×4' })).toBeDisabled();
  await reach(page, 3);
  await expect(page.locator('.sequence-score')).toHaveText('4Steps');
  const right = await slip(page);
  await expect(pane(page, right)).toHaveText('✓');
  await expect(pane(page, (right + 1) % 9)).toHaveText('✕');
  await expect(page.locator('.sequence-task')).toContainText('New best!');
  await expect(page.locator('.sequence-score')).toHaveText('3Steps');
  await expect(page.locator('.sequence-score')).toBeFocused();

  // The score is the one to beat after a reload, and a worse game does not replace it.
  await page.reload();
  await expect(page.locator('.sequence-rival')).toHaveText('3Best');
  await press(page, 'Start');
  await reach(page, 1);
  await slip(page);
  await expect(page.locator('.sequence-task')).toContainText('You 1 < 3 Best');
  const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(JSON.parse(saved!).best).toEqual({ '9-forward': 3 });
});

test('the lights follow the sequence, and it can be watched again after the end', async ({ page }) => {
  await open(page);
  await press(page, 'Start');
  await reach(page, 2);
  // The light of the last tap goes out first.
  await expect.poll(async () => (await state(page)).lit).toBeNull();
  expect(await watched(page)).toEqual((await state(page)).steps);
  const { steps, board } = await state(page);
  await pane(page, (steps[0] + 1) % board).click();
  await press(page, 'Watch again');
  expect((await state(page)).mode).toBe('review');
  expect(await watched(page)).toEqual(steps);
  expect(await state(page)).toMatchObject({ mode: 'finished', score: 2 });
});

test('backwards starts with the last light', async ({ page }) => {
  await open(page);
  await press(page, 'Backwards');
  await press(page, '2×2');
  await press(page, 'Start');
  await reach(page, 3);
  await watch(page);
  await expect(page.locator('.sequence-task')).toContainText('Repeat it backwards');
  const { steps } = await state(page);
  await pane(page, steps.at(-1)).click();
  expect(await state(page)).toMatchObject({ mode: 'input', entered: 1 });
});

test('a shared link gives a friend the same sequence and the score to beat', async ({
  page,
  browser,
}) => {
  await open(page);
  await press(page, '4×4');
  await press(page, 'Start');
  await reach(page, 2);
  await slip(page);
  const { steps } = await state(page);
  await press(page, 'Share result');
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toContain('Sequence Memory 4 × 4\nSteps: 2\n');

  const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const friend = await context.newPage();
    await open(friend, text.split('\n').at(-1)!);
    await expect(friend.locator('.sequence-rival')).toHaveText('2Friend');
    await press(friend, 'Start');
    await reach(friend, 3);
    expect((await state(friend)).steps.slice(0, 3)).toEqual(steps);
    await slip(friend);
    await expect(friend.locator('.sequence-task')).toContainText('You 3 > 2 Friend');
    // It can be learnt by opening the link again, so it is not a best score.
    expect(await friend.evaluate((key) => localStorage.getItem(key), KEY)).toBeNull();
    await press(friend, 'New game');
    expect((await state(friend)).rival).toBeNull();
    expect(new URL(friend.url()).hash).toBe('');
  } finally {
    await context.close();
  }
});

test('two players repeat and add one light, and the first mistake loses', async ({ page }) => {
  await open(page);
  await press(page, 'Two players');
  await expect(page.getByRole('button', { name: 'Backwards' })).toHaveCount(0);
  await press(page, 'Start');
  const task = page.locator('.sequence-task');
  await expect(task).toContainText('Player 1: Add one step');
  await pane(page, 4).click();
  await expect(task).toContainText('Player 2: Repeat it');
  await pane(page, 4).click();
  await expect(task).toContainText('Player 2: Add one step');
  await pane(page, 4).click();
  await expect(task).toContainText('Player 1: Repeat it');
  await pane(page, 0).click();
  await expect(task).toContainText('Wins: Player 2');
  await expect(page.getByRole('button', { name: 'Share result' })).toHaveCount(0);
  expect(await state(page)).toMatchObject({ winner: 2, steps: [4, 4] });
  await page.reload();
  await expect.poll(async () => (await state(page)).players).toBe(2);
});

test('arrow keys and digits play the game, and a repeated Enter keeps the result', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(pane(page, 0)).toBeFocused();
  await watch(page);
  await page.keyboard.press(String((await state(page)).steps[0] + 1));
  expect((await state(page)).score).toBe(1);
  await watch(page);
  // What a screen reader hears instead of the lights.
  const { steps } = await state(page);
  const spoken = steps.map((tile: number) => tile + 1).join(', ');
  await expect(page.locator('.sequence-game > [role="status"]')).toHaveText(`${spoken}. Repeat it`);
  let at = 0;
  for (const tile of steps) {
    const down = Math.floor(tile / 3) - Math.floor(at / 3);
    const right = (tile % 3) - (at % 3);
    for (let n = 0; n < Math.abs(down); n++)
      await page.keyboard.press(down > 0 ? 'ArrowDown' : 'ArrowUp');
    for (let n = 0; n < Math.abs(right); n++)
      await page.keyboard.press(right > 0 ? 'ArrowRight' : 'ArrowLeft');
    await page.keyboard.press('Enter');
    at = tile;
  }
  expect((await state(page)).score).toBe(2);
  await watch(page);
  const first = (await state(page)).steps[0];
  const wrong = (first + 1) % 9;
  await page.keyboard.press(String(wrong + 1));
  await expect.poll(async () => (await state(page)).mode).toBe('finished');
  await page.keyboard.press('Enter');
  expect((await state(page)).mode).toBe('finished');
  const news = page.locator('.sequence-game > [role="status"]');
  await expect(news).toHaveText(`Wrong: ${wrong + 1}. Correct: ${first + 1}. Steps: 2. New best!`);
  await expect(pane(page, first)).toHaveAccessibleName(`${first + 1}, Correct`);
  // Watching again keeps the focus on its button and then reads the sequence out.
  const again = page.getByRole('button', { name: 'Watch again', exact: true });
  await again.focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).mode).toBe('review');
  await expect(again).toBeFocused();
  await page.evaluate(() => window.advanceTime?.(60_000));
  await expect.poll(async () => (await state(page)).mode).toBe('finished');
  await expect(again).toBeFocused();
  const full = (await state(page)).steps.map((tile: number) => tile + 1).join(', ');
  await expect(news).toContainText(`${full}.`);
});

test('a page hidden during the playback shows the sequence again from the start', async ({ page }) => {
  await open(page);
  await press(page, 'Start');
  await reach(page, 3);
  const show = (value: 'hidden' | 'visible') =>
    page.evaluate((visibility) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibility });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
  const { steps } = await state(page);
  await expect.poll(async () => (await state(page)).lit, { intervals: [40] }).toBe(steps[1]);
  await show('hidden');
  await page.waitForTimeout(60);
  const { lit } = await state(page);
  await page.waitForTimeout(700);
  expect(await state(page)).toMatchObject({ mode: 'watching', lit });
  await show('visible');
  // The light that stood still goes out before the first one comes.
  await expect.poll(async () => (await state(page)).lit, { intervals: [40] }).toBeNull();
  expect(await watched(page)).toEqual(steps);
});

test('a damaged link opens a normal game, and Back leaves a friend’s sequence', async ({ page }) => {
  await open(page, `${PATH}#s=v1.broken`);
  expect(await state(page)).toMatchObject({ mode: 'ready', board: 9, order: 'forward', rival: null });
  const link = challengeFragment({ board: 4, order: 'backward', seed: 9, score: 12 });
  await page.evaluate((hash) => void (location.hash = hash), link);
  await expect.poll(async () => (await state(page)).rival).toEqual({ friend: true, score: 12 });
  // A tap on the current choice keeps it.
  await press(page, '2×2');
  expect((await state(page)).rival).toEqual({ friend: true, score: 12 });
  await page.goBack();
  await expect.poll(async () => await state(page)).toMatchObject({ board: 9, rival: null });
  await page.goForward();
  await expect.poll(async () => (await state(page)).board).toBe(4);
  await press(page, 'Start');
  expect((await state(page)).steps).toEqual(sequenceOf(4, 9, 1));
});

test('sound is off until it is turned on, and the choice is kept', async ({ page }) => {
  await open(page);
  const sound = page.getByRole('button', { name: 'Sound', exact: true });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await press(page, 'Start');
  await reach(page, 2);
  await page.reload();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
});

test('each light has one note, in the playback and for a tap', async ({ page }) => {
  await page.addInitScript(() => {
    const { start } = OscillatorNode.prototype;
    Object.assign(window, { notes: 0 });
    OscillatorNode.prototype.start = function (when) {
      (window as unknown as { notes: number }).notes++;
      start.call(this, when);
    };
  });
  const notes = () => page.evaluate(() => (window as unknown as { notes: number }).notes);
  await open(page);
  await press(page, 'Sound');
  await press(page, 'Start');
  await expect.poll(async () => (await state(page)).mode).toBe('input');
  expect(await notes()).toBe(1);
  await pane(page, (await state(page)).steps[0]).click();
  expect(await notes()).toBe(2);
  await expect.poll(async () => (await state(page)).mode).toBe('input');
  expect(await notes()).toBe(4);
});

test('a held Enter taps once, and a new game during another gives the window the focus', async ({
  page,
}) => {
  await open(page);
  await press(page, 'Two players');
  await page.getByRole('button', { name: 'Start', exact: true }).focus();
  await page.keyboard.down('Enter');
  for (let n = 0; n < 4; n++) await page.keyboard.down('Enter');
  await expect(pane(page, 0)).toBeFocused();
  expect((await state(page)).steps).toEqual([]);
  await page.keyboard.up('Enter');
  await page.keyboard.down('Enter');
  for (let n = 0; n < 4; n++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await state(page)).toMatchObject({ steps: [0], entered: 0, turn: 2 });
  await press(page, 'New game');
  await expect(pane(page, 0)).toBeFocused();
  expect((await state(page)).steps).toEqual([]);
});

test('two quick taps on one light show as two', async ({ page }) => {
  await open(page);
  await press(page, 'Two players');
  await press(page, 'Start');
  await page.evaluate(() => {
    const light = document.querySelector<HTMLElement>('[data-pane="4"]')!;
    const seen: boolean[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const isLit = light.classList.contains('is-lit');
      if (seen.at(-1) !== isLit) seen.push(isLit);
    }).observe(light, { attributes: true, attributeFilter: ['class'] });
    light.click();
    setTimeout(() => light.click(), 100);
  });
  const seen = () => page.evaluate(() => (window as unknown as { seen: boolean[] }).seen);
  await expect.poll(seen).toEqual([true, false, true, false]);
});

test('a second tab does not erase a best score', async ({ page, context }) => {
  await open(page);
  const other = await context.newPage();
  await open(other);
  await press(page, 'Start');
  await reach(page, 1);
  await slip(page);
  await press(other, '2×2');
  await press(other, 'Start');
  await reach(other, 1);
  await slip(other);
  const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(Object.keys(JSON.parse(saved!).best).sort()).toEqual(['4-forward', '9-forward']);
});

// Every language, in two halves: the task and the labels must fit, and the window must not move.
for (const half of [0, 1]) {
  test(`the whole window is in sight and never moves in every language, part ${half + 1}`, async ({
    page,
  }) => {
    for (const [index, { id }] of locales.entries()) {
      if (index % 2 !== half) continue;
      await open(page, id === 'en' ? PATH : `/webgames/${id}/sequence-memory`);
      const start = (await page.locator('.sequence-start').boundingBox())!;
      expect(start.y + start.height, `${id} Start on the first screen`).toBeLessThanOrEqual(640);
      // Backwards has the longest task.
      await page.locator('.sequence-choice').nth(2).locator('button').nth(1).click();
      await page.locator('.sequence-start').click();
      const top = () =>
        page.locator('.sequence-stage').evaluate((stage) => {
          const { top, bottom } = stage.getBoundingClientRect();
          return { inPage: top + scrollY, top, bottom };
        });
      const before = await top();
      expect(before.top, `${id} top of the window`).toBeGreaterThanOrEqual(0);
      expect(before.bottom, `${id} bottom of the window`).toBeLessThanOrEqual(640);
      await watch(page);
      expect((await top()).inPage, `${id} while repeating`).toBe(before.inPage);
      const task = await page.locator('.sequence-task').evaluate((row) => {
        const text = row.querySelector('p')!;
        const bar = row.querySelector('.sequence-track')!.getBoundingClientRect();
        return { text: text.getBoundingClientRect().bottom, bar: bar.top };
      });
      expect(task.text, `${id} task fits above the bar`).toBeLessThanOrEqual(task.bar + 0.5);
      const cut = await page
        .locator('.sequence-choice button')
        .evaluateAll((buttons) =>
          buttons
            .filter((button) => button.scrollWidth > button.clientWidth + 1)
            .map((b) => b.textContent),
        );
      expect(cut, `${id} labels fit`).toEqual([]);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${id} overflow`,
      ).toBeLessThanOrEqual(320);
    }
  });
}
