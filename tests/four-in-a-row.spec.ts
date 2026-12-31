import { test, expect, type Browser, type Page } from '@playwright/test';
import { moveFragment } from '../src/apps/four-in-a-row/link.ts';
import { replay } from '../src/apps/four-in-a-row/rules.ts';

const root = '/webgames';
const path = '/four-in-a-row';
const xWins = [3, 0, 3, 0, 3, 0, 3];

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

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const column = (page: Page, index: number) => page.locator(`[data-column="${index}"]`);
const status = (page: Page) => page.locator('.fourrow-status');
const landing = (page: Page) => page.locator('.fourrow-disc.is-landing');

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

/** Real touch input, so the browser also decides about scrolling and the click that follows. */
async function drag(page: Page, from: number, to: number, rise = 0) {
  const centre = async (index: number) => {
    const box = (await column(page, index).boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const [start, end] = [await centre(from), await centre(to)];
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [start]);
  for (let step = 1; step <= 6; step++) {
    await send('touchMove', [
      { x: start.x + ((end.x - start.x) * step) / 6, y: start.y - (rise * step) / 6 },
    ]);
  }
  return async () => {
    await send('touchEnd', []);
    await client.detach();
  };
}

async function scrollBoardLeft(page: Page) {
  const scroller = page.locator('.fourrow-board-scroll');
  const board = page.locator('.fourrow-board');
  const frame = (await scroller.boundingBox())!;
  const grid = (await board.boundingBox())!;
  const start = { x: frame.x + frame.width - 18, y: grid.y + grid.height / 2 };
  const end = { x: frame.x + 18, y: start.y };
  const client = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number }[]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await send('touchStart', [start]);
  for (let step = 1; step <= 6; step++) {
    await send('touchMove', [{ x: start.x + ((end.x - start.x) * step) / 6, y: start.y }]);
  }
  await send('touchEnd', []);
  await client.detach();
}

test('a round against the computer ends, is recorded and can be shared', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    localStorage.setItem(
      'lumi.webgames.four-in-a-row.v1',
      JSON.stringify({
        rule: 'standard',
        level: 'hard',
        streaks: { easy: none, medium: none, hard: { now: 2, best: 4 } },
      }),
    );
  });
  await open(page, path);
  await expect(page.locator('.fourrow-streak')).toContainText('Win streak: 2');
  await column(page, 0).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
  await expect(page.getByRole('button', { name: 'One phone', exact: true })).toBeDisabled();
  await press(page, 'Undo');
  expect((await state(page)).moves).toEqual([]);

  // Always take the first open column. Hard punishes that.
  for (let turn = 0; turn < 21; turn++) {
    await expect
      .poll(async () => {
        const { mode, turn: next, mySide } = await state(page);
        return mode !== 'playing' || next === mySide;
      })
      .toBe(true);
    if ((await state(page)).mode !== 'playing') break;
    await page.locator('.fourrow-column[aria-disabled="false"]').first().click();
  }
  await expect(status(page)).toContainText('Wins: Computer');
  expect(await page.locator('.fourrow-disc.is-winning').count()).toBeGreaterThanOrEqual(4);
  await expect(page.locator('.fourrow-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.fourrow-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    /^Four in a Row\nComputer \(Hard\): 0–1\nhttp.*\/webgames\/four-in-a-row$/,
  );

  // The computer opens the next game.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect((await state(page)).mySide).toBe('O');
  await page.reload();
  await expect(page.locator('.fourrow-streak')).toContainText('Best: 4');
  expect(errors).toEqual([]);
});

test('reloading a losing game does not save the streak', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    localStorage.setItem(
      'lumi.webgames.four-in-a-row.v1',
      JSON.stringify({
        rule: 'standard',
        level: 'easy',
        streaks: { easy: { now: 3, best: 3 }, medium: none, hard: none },
      }),
    );
  });
  await open(page, path);
  const streak = page.locator('.fourrow-streak');
  const myTurnAfter = (moves: number) =>
    expect.poll(async () => (await state(page)).moves.length).toBe(moves);
  for (const [index, choice] of [0, 6, 0, 6].entries()) {
    await column(page, choice).click();
    await myTurnAfter(index * 2 + 2);
  }
  await page.reload();
  await expect(streak, 'four moves do not count yet').toContainText('Win streak: 3');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  for (const [index, choice] of [0, 6, 0, 6, 1].entries()) {
    await column(page, choice).click();
    await myTurnAfter(index * 2 + 2);
  }
  expect((await state(page)).mode).toBe('playing');
  await expect(streak, 'the page still shows the streak at stake').toContainText('Win streak: 3');
  await press(page, 'Undo');
  await page.reload();
  await expect(streak, 'undoing the fifth move takes it back').toContainText('Win streak: 3');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);

  for (const [index, choice] of [0, 6, 0, 6, 1].entries()) {
    await column(page, choice).click();
    await myTurnAfter(index * 2 + 2);
  }
  await page.reload();
  await expect(streak).toContainText('Win streak: 0');
  await expect(streak).toContainText('Best: 3');
});

test('a mouse sees where the disc lands before it drops', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await column(page, 2).hover();
  await expect(landing(page)).toHaveCount(1);
  await expect(page.locator('[data-space="37"] .is-landing.disc-1')).toHaveCount(1);
  await column(page, 2).click();
  await expect(page.locator('[data-space="37"] .is-last.disc-1')).toHaveCount(1);
  await expect(page.locator('[data-space="30"] .is-landing.disc-2')).toHaveCount(1);
  for (let disc = 0; disc < 5; disc++) await column(page, 2).click();
  await expect(landing(page)).toHaveCount(0);
  await column(page, 2).click({ force: true });
  expect((await state(page)).moves).toEqual([2, 2, 2, 2, 2, 2]);
  await expect(column(page, 2)).toHaveAccessibleName('Column 3: X, O, X, O, X, O');
});

test('a finger slides to choose a column, and one touch drops one disc', async ({
  browser,
  baseURL,
}) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    const { page } = phone;
    await open(page, path);
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    await column(page, 0).scrollIntoViewIfNeeded();
    const release = await drag(page, 1, 5);
    await expect(page.locator('[data-space="40"] .is-landing')).toHaveCount(1);
    expect((await state(page)).moves).toEqual([]);
    await release();
    await expect.poll(async () => (await state(page)).moves).toEqual([5]);
    await column(page, 5).tap();
    await column(page, 4).tap();
    expect((await state(page)).moves).toEqual([5, 5, 4]);

    // An upward swipe scrolls the page and plays nothing.
    const before = await page.evaluate(() => window.scrollY);
    await (
      await drag(page, 3, 3, 160)
    )();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    expect((await state(page)).moves).toEqual([5, 5, 4]);
    await expect(landing(page)).toHaveCount(0);
  } finally {
    await phone.context.close();
  }
});

test('the large board is kept and wins at its edge', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  const large = page.getByRole('checkbox', { name: 'Large board (9 × 7)' });
  await large.check();
  await expect(page.locator('.fourrow-column')).toHaveCount(9);
  await column(page, 8).click();
  await expect(large).toBeDisabled();
  for (const index of [0, 7, 0, 6, 0, 5]) await column(page, index).click();
  await expect(status(page)).toContainText('Wins: X');
  await expect(status(page)).toContainText('X: Column 6 (6, 7, 8, 9)');
  await expect(page.locator('.fourrow-disc.is-winning')).toHaveCount(4);
  await page.reload();
  await expect(large).toBeChecked();
  await expect(page.locator('.fourrow-column')).toHaveCount(9);
});

test('the large board scrolls inside its frame without shrinking touch targets', async ({
  browser,
  baseURL,
}) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    const { page } = phone;
    await open(page, path);
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    await page.getByRole('checkbox', { name: 'Large board (9 × 7)' }).check();

    const sizes = await page.locator('.fourrow-board-scroll').evaluate((frame) => {
      const columns = [...frame.querySelectorAll<HTMLElement>('.fourrow-column')];
      const bounds = columns.map(({ offsetWidth, offsetHeight }) => [offsetWidth, offsetHeight]);
      return {
        scrollWidth: frame.scrollWidth,
        clientWidth: frame.clientWidth,
        bounds,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
      };
    });
    expect(sizes.bounds).toHaveLength(9);
    expect(sizes.bounds.every(([width, height]) => width >= 44 && height >= 44)).toBe(true);
    expect(sizes.scrollWidth).toBeGreaterThan(sizes.clientWidth);
    expect(sizes.documentWidth).toBeLessThanOrEqual(sizes.viewportWidth);

    await scrollBoardLeft(page);
    await expect
      .poll(() => page.locator('.fourrow-board-scroll').evaluate((frame) => frame.scrollLeft))
      .toBeGreaterThan(0);
    expect((await state(page)).moves).toEqual([]);

    await column(page, 8).tap();
    await expect.poll(async () => (await state(page)).moves).toEqual([8]);
  } finally {
    await phone.context.close();
  }
});

test('the large board keeps its 44 px columns in fullscreen on a short phone', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 400 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await open(page, path);
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    await page.getByRole('checkbox', { name: 'Large board (9 × 7)' }).check();
    const fullScreen = page.locator('[data-fullscreen-toggle]');
    await fullScreen.click();
    await expect(fullScreen).toHaveAttribute('aria-pressed', 'true');

    const layout = await page.locator('.fourrow-board-scroll').evaluate((frame) => {
      const column = frame.querySelector<HTMLElement>('.fourrow-column')!;
      const space = frame.querySelector<HTMLElement>('.fourrow-space')!;
      return {
        columnWidth: column.getBoundingClientRect().width,
        spaceWidth: space.getBoundingClientRect().width,
        spaceHeight: space.getBoundingClientRect().height,
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: innerWidth,
      };
    });
    expect(layout.columnWidth).toBeGreaterThanOrEqual(44);
    expect(layout.spaceWidth).toBeGreaterThanOrEqual(44);
    expect(Math.abs(layout.spaceWidth - layout.spaceHeight)).toBeLessThan(1);
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
    await fullScreen.click();
    await expect(fullScreen).toHaveAttribute('aria-pressed', 'false');
  } finally {
    await context.close();
  }
});

test('two phones finish a game by sending links', async ({ browser, baseURL }) => {
  const first = await newPhone(browser, baseURL!);
  const second = await newPhone(browser, baseURL!);
  const errors = [first, second].map(({ page }) => collectErrors(page));
  const requests: string[] = [];
  for (const { page } of [first, second]) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  try {
    await open(first.page, path);
    await first.page.getByRole('button', { name: 'By link', exact: true }).tap();
    let hash = '';
    for (const [index, choice] of xWins.entries()) {
      const { page } = index % 2 ? second : first;
      if (hash) {
        await page.goto('about:blank');
        await open(page, path + hash);
        await expect(status(page)).toContainText('Turn: You');
        await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
      }
      await column(page, choice).tap();
      expect((await state(page)).moves).toHaveLength(index + 1);
      await page.getByRole('button', { name: 'Send move', exact: true }).tap();
      await expect(page.locator('.fourrow-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(hash).toMatch(/^#g=v1\./);
    }
    await expect(status(first.page)).toContainText('Wins: You');
    await second.page.goto('about:blank');
    await open(second.page, path + hash);
    await expect(status(second.page)).toContainText('Wins: Friend');
    // A game in a request. A script whose hashed name ends in v1 is not one.
    expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
    expect(errors.flat()).toEqual([]);
  } finally {
    await first.context.close();
    await second.context.close();
  }
});

test('a damaged link starts a normal game and a large one opens large', async ({ page }) => {
  await open(page, path + '#g=v1.broken');
  expect(await state(page)).toMatchObject({ opponent: 'computer', moves: [] });
  await page.goto('about:blank');
  await open(page, path + moveFragment(replay('large', [8])));
  expect(await state(page)).toMatchObject({ opponent: 'byLink', rule: 'large', moves: [8] });
});

test('arrow keys choose a column and Enter drops', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  // Focus can scroll the page, and a mouse that then lies over the board points at a column itself.
  await page.mouse.move(0, 0);
  // Past “By link”, the board is one stop.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(column(page, 3)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(column(page, 4)).toBeFocused();
  await expect(page.locator('[data-space="39"] .is-landing')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  expect((await state(page)).moves).toEqual([4, 4]);
  await expect(column(page, 4)).toHaveAccessibleName('Column 5: X, O');
  await expect(status(page)).toContainText('O: Column 5');
  await expect(page.locator('.fourrow-board button[tabindex="0"]')).toHaveCount(1);

  // A held key drops one disc.
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect((await state(page)).moves).toEqual([4, 4, 4]);
});

test('controls are large enough and the board fits every width', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const locale of ['', '/de', '/ar', '/ml', '/my']) {
      await open(page, locale + path);
      const problems = await page.locator('.fourrow-game').evaluate((game) => {
        const small = [...game.querySelectorAll<HTMLElement>('button:not(.fourrow-column)')]
          .filter((button) => button.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((button) => 'small: ' + button.textContent);
        const cut = [...game.querySelectorAll<HTMLElement>('button:not(.fourrow-column), label, p')]
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => 'cut: ' + element.textContent);
        const targets = [...game.querySelectorAll<HTMLElement>('.fourrow-column')].map(
          ({ offsetWidth, offsetHeight }) => [offsetWidth, offsetHeight],
        );
        const smallTargets = targets
          .filter(([width, height]) => width < 44 || height < 44)
          .map(([width, height]) => `column ${width} × ${height}`);
        const { width, height } = game.querySelector('.fourrow-space')!.getBoundingClientRect();
        const round = Math.abs(width - height) < 1 && width >= 44;
        return [...small, ...smallTargets, ...cut, ...(round ? [] : [`space ${width} × ${height}`])];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
