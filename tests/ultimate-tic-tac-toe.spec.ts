import { test, expect, type Browser, type Page } from '@playwright/test';
import { moveFragment } from '../src/apps/ultimate-tic-tac-toe/link.ts';
import { replay } from '../src/apps/ultimate-tic-tac-toe/rules.ts';

const root = '/webgames';
const path = '/ultimate-tic-tac-toe';
/** X wins the boards on the falling diagonal. */
const xWins = [80, 72, 4, 36, 5, 49, 42, 58, 43, 63, 3, 35, 79, 67, 44, 76, 78];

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
const square = (page: Page, cell: number) => page.locator(`[data-cell="${cell}"]`);
const board = (page: Page, index: number) => page.locator(`[data-board="${index}"]`);
const status = (page: Page) => page.locator('.uttt-status');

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
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const none = { now: 0, best: 0 };
    localStorage.setItem(
      'lumi.webgames.ultimate-tic-tac-toe.v1',
      JSON.stringify({
        rule: 'classic',
        level: 'hard',
        streaks: { easy: none, medium: none, hard: { now: 2, best: 4 } },
      }),
    );
  });
  await open(page, path);
  await expect(page.locator('.uttt-streak')).toContainText('Win streak: 2');
  await square(page, 40).click();
  await expect.poll(async () => (await state(page)).moves.length).toBe(2);
  await expect(page.getByRole('button', { name: 'One phone', exact: true })).toBeDisabled();
  await press(page, 'Undo');
  expect((await state(page)).moves).toEqual([]);

  // Always take the first open square. Hard punishes that.
  for (let turn = 0; turn < 41; turn++) {
    await expect
      .poll(async () => {
        const { mode, turn: next, mySide } = await state(page);
        return mode !== 'playing' || next === mySide;
      })
      .toBe(true);
    if ((await state(page)).mode !== 'playing') break;
    await page.locator('.uttt-cell[aria-disabled="false"]').first().click();
  }
  await expect(status(page)).toContainText('Wins: Computer');
  await expect(page.locator('.uttt-small.is-winning')).toHaveCount(3);
  await expect(page.locator('.uttt-streak')).toContainText('Win streak: 0');
  await expect(page.locator('.uttt-streak')).toContainText('Best: 4');
  await press(page, 'Share result');
  expect(await page.evaluate(() => window.copiedResult ?? '')).toMatch(
    /^Ultimate Tic-Tac-Toe\nComputer \(Hard\): 0–1\nhttp.*\/webgames\/ultimate-tic-tac-toe$/,
  );

  // The computer opens the next game.
  await press(page, 'New game');
  await expect.poll(async () => (await state(page)).moves.length).toBe(1);
  expect((await state(page)).mySide).toBe('O');
  await page.reload();
  await expect(page.locator('.uttt-streak')).toContainText('Best: 4');
  expect(errors).toEqual([]);
});

test('the board shows where to play and where each square leads', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await expect(status(page)).toContainText('Play in any open board.');
  await expect(page.locator('.uttt-small.is-open')).toHaveCount(9);

  await square(page, 2).hover();
  await expect(page.locator('.uttt-small.is-target')).toHaveCount(1);
  await expect(board(page, 2)).toHaveClass(/is-target/);
  await expect(page.locator('.uttt-route')).toHaveText('Next board: 3');
  await square(page, 2).click();
  await expect(status(page)).toContainText('Play in the lit board.');
  await expect(page.locator('.uttt-small.is-open')).toHaveCount(1);
  await expect(board(page, 2)).toHaveClass(/is-open/);

  // A square outside the lit board does nothing.
  await square(page, 0).click({ force: true });
  expect((await state(page)).moves).toEqual([2]);

  // A won board is sealed and says who won it.
  await press(page, 'New game');
  for (const cell of xWins.slice(0, 11)) await square(page, cell).click();
  await expect(board(page, 0)).toHaveClass(/won-1/);
  await expect(board(page, 0)).toHaveAccessibleName('1: X');
});

test('a square that points at a finished board offers every open board', async ({ page }) => {
  const moves = [18, 2, 19, 11];
  await open(page, path + moveFragment(replay('classic', moves)));
  await square(page, 20).hover();
  await expect(page.locator('.uttt-route')).toHaveText('Next: any open board');
  await square(page, 20).click();
  await expect(board(page, 2)).toHaveClass(/won-1/);
  await expect(page.locator('.uttt-small.is-open')).toHaveCount(8);
});

test('three boards in a row win on one phone and the tie rule is kept', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  const tieRule = page.getByRole('checkbox', { name: 'Most boards wins a tie' });
  await tieRule.check();
  await square(page, xWins[0]).click();
  await expect(tieRule).toBeDisabled();
  for (const cell of xWins.slice(1)) await square(page, cell).click();
  await expect(status(page)).toContainText('Wins: X');
  await expect(status(page)).toContainText('(1, 5, 9)');
  await expect(page.locator('.uttt-small.is-winning')).toHaveCount(3);
  await page.reload();
  await expect(tieRule).toBeChecked();
});

test('the majority rule can name the side that did not move last', async ({ page }) => {
  const moves = [
    58, 36, 4, 37, 15, 57, 31, 39, 29, 22, 40, 38, 24, 59, 52, 70, 65, 23, 47, 25, 67, 71, 76, 0, 8, 74,
    26, 79, 69, 61, 33, 55, 14, 45, 1, 12, 7, 53, 78, 62, 75, 49, 72, 16, 19, 17, 18, 20, 21, 13, 56, 60,
    10, 9,
  ];
  // O moves last, X holds more boards. The link opens for the player whose turn it would be: X.
  await open(page, path + moveFragment(replay('majority', moves)));
  await expect(status(page)).toContainText('Wins: You');
  await page.goto('about:blank');
  await open(page, path + moveFragment(replay('classic', moves)));
  await expect(status(page)).toContainText('The game is a tie.');
  await expect(status(page).locator('.uttt-mark')).toHaveCount(0);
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
    for (const [index, cell] of xWins.entries()) {
      const { page } = index % 2 ? second : first;
      if (hash) {
        await page.goto('about:blank');
        await open(page, path + hash);
        await expect(status(page)).toContainText('Turn: You');
        await expect(page.getByRole('button', { name: 'Undo', exact: true })).toBeDisabled();
      }
      await square(page, cell).tap();
      expect((await state(page)).moves, 'a first tap only aims').toHaveLength(index);
      await square(page, cell).tap();
      expect((await state(page)).moves).toHaveLength(index + 1);
      await page.getByRole('button', { name: 'Send move', exact: true }).tap();
      await expect(page.locator('.uttt-notice')).toBeVisible();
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

test('a damaged link starts a normal game', async ({ page }) => {
  await open(page, path + '#g=v1.broken');
  expect(await state(page)).toMatchObject({ opponent: 'computer', moves: [] });
});

test('arrow keys cross from one small board to the next', async ({ page }) => {
  await open(page, path);
  await press(page, 'One phone');
  await square(page, 40).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(square(page, 48)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(square(page, 24)).toBeFocused();
  await expect(page.locator('.uttt-route')).toHaveText('Next board: 7');
  await page.keyboard.press('Enter');
  expect((await state(page)).moves).toEqual([24]);
  await expect(square(page, 24)).toHaveAccessibleName('3, 7: X');
  await expect(page.locator('.uttt-board button[tabindex="0"]')).toHaveCount(1);
});

test('a finger sees and hears the target board before it plays', async ({ browser, baseURL }) => {
  const phone = await newPhone(browser, baseURL!);
  try {
    await open(phone.page, path);
    await square(phone.page, 40).tap();
    await expect(status(phone.page)).toContainText('Place: 5, 5. Next board: 5');
    await expect(phone.page.locator('.uttt-route')).toHaveText('Next board: 5');
    await expect(board(phone.page, 4)).toHaveClass(/is-target/);
    await phone.page.getByRole('button', { name: 'Place', exact: true }).tap();
    await expect(status(phone.page)).toContainText(/Turn: You.*O: 5, \d\. Next/);
  } finally {
    await phone.context.close();
  }
});

test('controls are large enough and the board fits every width', async ({ page }) => {
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 700 ? 640 : 900 });
    for (const locale of ['', '/de', '/ar', '/ml', '/my']) {
      await open(page, locale + path);
      const problems = await page.locator('.uttt-game').evaluate((game) => {
        const small = [...game.querySelectorAll<HTMLElement>('button:not(.uttt-cell)')]
          .filter((button) => button.offsetParent)
          .filter(({ offsetWidth, offsetHeight }) => offsetWidth < 44 || offsetHeight < 44)
          .map((button) => 'small: ' + button.textContent);
        const cut = [...game.querySelectorAll<HTMLElement>('button, label, p')]
          .filter((element) => element.scrollWidth > element.clientWidth + 1)
          .map((element) => 'cut: ' + element.textContent);
        const { width, height } = game.querySelector('.uttt-board')!.getBoundingClientRect();
        return [...small, ...cut, ...(Math.abs(width - height) > 1 ? ['not square'] : [])];
      });
      expect(problems, `${locale || '/en'} at ${width}`).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    }
  }
});
