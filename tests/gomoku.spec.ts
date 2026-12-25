import { test, expect, type Browser, type Page } from '@playwright/test';
import { moveFragment } from '../src/apps/gomoku/link.ts';
import { replay } from '../src/apps/gomoku/rules.ts';

const root = '/webgames';

declare global {
  interface Window {
    copiedResult?: string;
  }
}

async function open(page: Page, path: string) {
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
  expect((await page.goto(root + path))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const square = (page: Page, cell: number) => page.locator(`[data-cell="${cell}"]`);

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  return errors;
}

/** Fill the first open square until the game ends; the computer wins unless it is very unlucky. */
async function playToTheEnd(page: Page) {
  for (let turn = 0; turn < 60; turn++) {
    await expect
      .poll(async () => {
        const { mode, turn: next, mySide } = await state(page);
        return mode !== 'playing' || next === mySide;
      })
      .toBe(true);
    const { mode, moves } = await state(page);
    if (mode !== 'playing') return;
    const cell = [...Array(225).keys()].find((index) => index % 2 === 0 && !moves.includes(index))!;
    await square(page, cell).click();
  }
}

test('the computer answers, a round ends, and the streak survives a reload', async ({ page }) => {
  const errors = collectErrors(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'lumi.webgames.gomoku.v1',
      JSON.stringify({
        rule: 'free',
        level: 'hard',
        streaks: {
          easy: { now: 0, best: 0 },
          medium: { now: 0, best: 0 },
          hard: { now: 2, best: 4 },
        },
      }),
    );
  });
  await open(page, '/gomoku');
  await expect(page.getByRole('button', { name: 'Hard', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.gomoku-streak')).toContainText('Win streak: 2');
  await square(page, 0).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
  await expect(page.getByRole('button', { name: 'One phone', exact: true })).toBeDisabled();
  await press(page, 'Undo');
  expect((await state(page)).moves).toEqual([]);

  await playToTheEnd(page);
  await expect(page.locator('.gomoku-status')).toContainText('Wins: Computer');
  await expect(page.locator('.is-winning').nth(4)).toBeVisible();
  await expect(page.locator('.gomoku-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.gomoku-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  const text = await page.evaluate(() => window.copiedResult ?? '');
  expect(text).toMatch(/^Gomoku Five in a Row\nComputer \(Hard\): 0–1\nhttp.*\/webgames\/gomoku$/);

  // The computer opens the next game.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves).toEqual([112]);
  expect((await state(page)).mySide).toBe('O');
  await page.reload();
  await expect(page.locator('.gomoku-streak')).toContainText('Best: 4');
  expect(errors).toEqual([]);
});

test('the blocked rule changes who wins on one phone', async ({ page }) => {
  await open(page, '/gomoku');
  await press(page, 'One phone');
  const moves = [3, 2, 4, 8, 5, 210, 6, 212, 7];
  for (const cell of moves) await square(page, cell).click();
  await expect(page.locator('.gomoku-status')).toContainText('Wins: X');
  await expect(page.locator('.is-winning')).toHaveCount(5);
  await page.getByRole('checkbox', { name: "Blocked fives don't count" }).check();
  expect((await state(page)).moves).toEqual([]);
  for (const cell of moves) await square(page, cell).click();
  await expect(page.locator('.gomoku-status')).toContainText('Turn: O');
  expect((await state(page)).mode).toBe('playing');
  await press(page, 'Undo');
  expect((await state(page)).moves).toHaveLength(8);
});

test('Vietnamese pages start with the blocked rule', async ({ page }) => {
  await open(page, '/vi/gomoku');
  await expect(page.getByRole('checkbox')).toBeChecked();
  await expect(page.locator('h1')).toContainText('caro');
});

async function newPhone(browser: Browser, baseURL: string) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  return { context, page: await context.newPage() };
}

test('two phones finish a game by sending links', async ({ browser, baseURL }) => {
  const first = await newPhone(browser, baseURL!);
  const second = await newPhone(browser, baseURL!);
  const errors = [...[first, second].map(({ page }) => collectErrors(page))];
  const requests: string[] = [];
  for (const { page } of [first, second]) {
    page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  }
  try {
    await open(first.page, '/gomoku');
    await first.page.getByRole('button', { name: 'By link', exact: true }).tap();
    let hash = '';
    const moves = [0, 210, 1, 212, 2, 214, 3, 216, 4];
    for (const [index, cell] of moves.entries()) {
      const { page } = index % 2 ? second : first;
      if (hash) {
        await page.goto('about:blank');
        await open(page, '/gomoku' + hash);
        await expect(page.locator('.gomoku-status')).toContainText('Turn: You');
        await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
      }
      await square(page, cell).tap();
      expect((await state(page)).moves, 'a first tap only aims').toHaveLength(index);
      await square(page, cell).tap();
      expect((await state(page)).moves).toHaveLength(index + 1);
      await page.getByRole('button', { name: 'Send move', exact: true }).tap();
      await expect(page.locator('.gomoku-notice')).toBeVisible();
      hash = new URL((await page.evaluate(() => window.copiedResult ?? '')).split('\n').at(-1)!).hash;
      expect(hash).toMatch(/^#g=v1\./);
      // It is the friend's turn now, so another square does nothing.
      await square(page, 100).tap({ force: true });
      expect(await state(page)).toMatchObject({ aim: null });
    }
    await expect(first.page.locator('.gomoku-status')).toContainText('Wins: You');
    await second.page.goto('about:blank');
    await open(second.page, '/gomoku' + hash);
    await expect(second.page.locator('.gomoku-status')).toContainText('Wins: Friend');
    await second.page.getByRole('button', { name: 'New game', exact: true }).tap();
    expect(new URL(second.page.url()).hash).toBe('');
    // A game in a request. A script whose hashed name ends in v1 is not one.
    expect(requests.filter((sent) => /v1\.(?!js|css)/.test(sent))).toEqual([]);
    expect(errors.flat()).toEqual([]);
  } finally {
    await first.context.close();
    await second.context.close();
  }
});

test('a newer link opens in the same tab and a damaged one starts a normal game', async ({ page }) => {
  await open(page, '/gomoku#g=v1.broken');
  expect(await state(page)).toMatchObject({ opponent: 'computer', moves: [] });
  const hash = moveFragment(replay('blocked', [112, 113]));
  await page.evaluate((fragment) => (location.hash = fragment), hash);
  await expect.poll(async () => (await state(page)).moves).toEqual([112, 113]);
  expect(await state(page)).toMatchObject({ opponent: 'byLink', rule: 'blocked', mySide: 'X' });
});

test('the board can be played with the keyboard alone', async ({ page }) => {
  await open(page, '/gomoku');
  await square(page, 112).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(square(page, 128)).toBeFocused();
  await page.keyboard.press('Enter');
  expect((await state(page)).moves[0]).toBe(128);
  await expect(square(page, 128)).toBeFocused();
  await expect(square(page, 128)).toHaveAccessibleName('9, 9: X');
  await expect(page.locator('.gomoku-board button[tabindex="0"]')).toHaveCount(1);
});

test('the game still plays when workers are not available', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      constructor() {
        throw new Error('blocked');
      }
    } as unknown as typeof Worker;
  });
  await open(page, '/gomoku');
  await square(page, 112).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
});

test('controls are large enough and the board fits every width', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const path of ['/gomoku', '/de/gomoku', '/ar/gomoku', '/ml/gomoku', '/my/gomoku']) {
      await open(page, path);
      const problems = await page.locator('.gomoku-game').evaluate((game) => {
        const small = [...game.querySelectorAll<HTMLElement>('button:not(.gomoku-cell)')]
          .filter((button) => button.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((button) => 'small: ' + button.textContent);
        const cut = [...game.querySelectorAll<HTMLElement>('button, label, p')]
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => 'cut: ' + element.textContent);
        const { width, height } = game.querySelector('.gomoku-board')!.getBoundingClientRect();
        return [...small, ...cut, ...(Math.abs(width - height) > 1 ? ['not square'] : [])];
      });
      expect(problems, `${path} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});

test('full screen stacks the board and its controls without overlap', async ({ page }) => {
  for (const [width, height] of [
    [320, 568],
    [375, 740],
    [740, 360],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await open(page, '/gomoku');
    await press(page, 'Full screen');
    await expect(page.getByRole('button', { name: 'Full screen' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const overlaps = await page.locator('.gomoku-game').evaluate((game) => {
      const boxes = [...game.children].map((child) => child.getBoundingClientRect());
      return boxes.slice(1).filter((box, index) => box.top < boxes[index].bottom - 1).length;
    });
    expect(overlaps, `${width} × ${height}`).toBe(0);
    await page.locator('.gomoku-rule').scrollIntoViewIfNeeded();
    await expect(page.locator('.gomoku-rule')).toBeInViewport({ ratio: 1 });
    // The window cannot be resized while it is full screen.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Full screen' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  }
});

test('Place is offered to fingers, not to a mouse', async ({ page, browser, baseURL }) => {
  await open(page, '/gomoku');
  await expect(page.locator('.gomoku-place')).toBeHidden();
  const phone = await newPhone(browser, baseURL!);
  try {
    await open(phone.page, '/gomoku');
    await expect(phone.page.locator('.gomoku-place')).toBeVisible();
  } finally {
    await phone.context.close();
  }
});

test('leaving a started game ends the streak, and the players still take turns to open', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'lumi.webgames.gomoku.v1',
      JSON.stringify({
        rule: 'free',
        level: 'medium',
        streaks: {
          easy: { now: 0, best: 0 },
          medium: { now: 3, best: 3 },
          hard: { now: 0, best: 0 },
        },
      }),
    ),
  );
  await open(page, '/gomoku');
  const streak = page.locator('.gomoku-streak strong').first();
  await square(page, 0).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
  await press(page, 'New game');
  await expect(streak, 'a quick restart is free').toHaveText('3');
  // Scattered corners never threaten anything, so the round is still open after five moves.
  let own = 0;
  for (const cell of [0, 14, 210, 224, 7]) {
    if ((await state(page)).mode !== 'playing') break;
    await square(page, cell).click();
    own++;
    await expect
      .poll(async () => {
        const { mode, moves } = await state(page);
        return mode !== 'playing' || moves.length === own * 2;
      })
      .toBe(true);
  }
  expect(await state(page), 'the round is still open').toMatchObject({ mode: 'playing', mySide: 'X' });
  await press(page, 'New game');
  await expect(streak).toHaveText('0');
  expect((await state(page)).mySide, 'an abandoned round does not change who opens').toBe('X');

  await playToTheEnd(page);
  await press(page, 'Hard');
  await expect.poll(async () => (await state(page)).mySide).toBe('O');
});

test('a screen reader hears the aimed square, the reply and the winning row', async ({
  page,
  browser,
  baseURL,
}) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    await open(phone.page, '/gomoku');
    await square(phone.page, 112).tap();
    await expect(phone.page.locator('.gomoku-status')).toContainText('Place: 8, 8');
    await expect(square(phone.page, 112)).toHaveAttribute('aria-pressed', 'true');
    await square(phone.page, 112).tap();
    await expect(phone.page.locator('.gomoku-status')).toContainText(/Turn: YouO: \d+, \d+/);
  } finally {
    await phone.context.close();
  }
  await open(page, '/gomoku');
  await press(page, 'One phone');
  for (const cell of [0, 210, 1, 212, 2, 214, 3, 216, 4]) await square(page, cell).click();
  await expect(page.locator('.gomoku-status')).toContainText('X: 1, 5 (1, 1 – 1, 5)');
});

test('a link game keeps its unsent move and its rule', async ({ page }) => {
  const hash = moveFragment(replay('blocked', [112, 113]));
  await open(page, '/gomoku' + hash);
  await square(page, 98).click();
  await page.evaluate(() => (location.hash = '#main'));
  await page.goBack();
  await expect.poll(() => new URL(page.url()).hash).toBe(hash);
  expect((await state(page)).moves).toEqual([112, 113, 98]);
  await press(page, 'New game');
  expect(await state(page)).toMatchObject({ opponent: 'byLink', rule: 'blocked', moves: [] });
});

test('the link is shown when the browser can neither share nor copy', async ({ page }) => {
  await open(page, '/gomoku');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
  );
  await press(page, 'By link');
  await square(page, 112).click();
  await press(page, 'Send move');
  await expect(page.locator('.gomoku-link')).toHaveValue(/\/webgames\/gomoku#g=v1\./);
});
