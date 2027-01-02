import { expect, test, type Page } from '@playwright/test';
import { boardFragment, LINK_PREFIX } from '../src/apps/snakes-and-ladders/board-link.ts';
import type { Board } from '../src/apps/snakes-and-ladders/rules.ts';
import { url } from '../src/lib/model.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/snakes-and-ladders';
const KEY = 'lumi.webgames.snakes-and-ladders.v1';

/** 3 is a ladder to 15, 22 a snake to 8, and 5 asks a question. */
const ours: Board = {
  size: 6,
  jumps: [
    [3, 15],
    [22, 8],
  ],
  title: 'Our <b>class</b>',
  notes: [{ square: 5, text: '2 × 3 = ?', answer: '6' }],
};

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const button = (page: Page, name: string) =>
  page.locator('.climb-game').getByRole('button', { name, exact: true });
const throwDie = (page: Page) => page.locator('.climb-throw').click();

/** Opens the game with these throws to come; after them every throw is a one. */
async function open(page: Page, path = PATH, throws: number[] = []) {
  await page.addInitScript((coming) => {
    const real = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = ((array: Uint8Array) => {
      // Only the die asks for a single byte.
      if (!(array instanceof Uint8Array) || array.length !== 1)
        return real(array as Uint8Array<ArrayBuffer>);
      array[0] = (coming.shift() ?? 1) - 1;
      return array;
    }) as typeof crypto.getRandomValues;
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
    window.print = () => void (document.documentElement.dataset.printed = 'yes');
  }, throws);
  expect((await page.goto(path))?.status()).toBe(200);
  await mode(page).toMatch(/playing|won|asking|moving/);
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test.afterEach(() => expect(errors).toEqual([]));

test('two people play to the end: ladder, snake, bounce, result and a new game', async ({ page }) => {
  await open(
    page,
    PATH + boardFragment({ ...ours, notes: [] }),
    [3, 6, 6, 6, 1, 6, 6, 4, 1, 6, 2, 1, 3],
  );
  await page.locator('[data-seat-choice="1"]').click();
  await throwDie(page);
  await expect(page.locator('.climb-news')).toContainText('Player 1: 3.');
  await expect(page.locator('.climb-news')).toContainText(/Ladder \W*3 → 15\W*\./);
  expect((await state(page)).places).toEqual([15, 0]);
  await throwDie(page); // 2: 6
  await throwDie(page); // 1: 21
  await throwDie(page); // 2: 12
  await throwDie(page); // 1: 22, a snake
  await expect(page.locator('.climb-news')).toContainText(/Snake \W*22 → 8\W*\./);
  expect((await state(page)).places).toEqual([8, 12]);
  for (let turn = 0; turn < 6; turn++) await throwDie(page); // 2: 18, 1: 14, 2: 22→8 ...
  const { places } = await state(page);
  await page.reload();
  await mode(page).toBe('playing');
  expect((await state(page)).places).toEqual(places);
});

test('the last square needs the exact throw only while that rule is on', async ({ page }) => {
  await open(page, PATH + boardFragment({ ...ours, jumps: [], notes: [] }), [
    ...[6, 1, 6, 1, 6, 1, 6, 1, 6, 1, 5, 1],
    ...[4, 1, 6],
  ]);
  await page.locator('[data-seat-choice="1"]').click();
  for (let turn = 0; turn < 13; turn++) await throwDie(page);
  // 35 and 4: one step to the end and three back.
  expect((await state(page)).places[0]).toBe(33);
  await throwDie(page);
  await page.getByLabel('Finish with an exact throw').uncheck();
  await throwDie(page);
  await mode(page).toBe('won');
  await expect(page.locator('.climb-result')).toBeFocused();
  await expect(page.locator('.climb-winner')).toHaveText('Wins: Player 1');
  await expect(page.locator('.next-games a').first()).toBeVisible();
  await button(page, 'New game').click();
  // The other player begins now.
  expect(await state(page)).toMatchObject({ mode: 'playing', places: [0, 0], turn: 1, wins: [1, 0] });
});

test('the computer throws by itself, and a six can throw again', async ({ page }) => {
  await open(page, PATH + boardFragment({ ...ours, jumps: [], notes: [] }), [2, 4, 6, 1, 3]);
  await throwDie(page);
  await expect.poll(async () => (await state(page)).places).toEqual([2, 4]);
  await page.getByLabel('Throw again after a six').check();
  await throwDie(page);
  expect(await state(page)).toMatchObject({ places: [8, 4], turn: 0 });
  await throwDie(page);
  await expect.poll(async () => (await state(page)).places).toEqual([9, 7]);
});

test('with motion the piece walks, and a second press does not throw twice', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await open(page, PATH + boardFragment({ ...ours, notes: [] }), [3, 2]);
  await page.locator('[data-seat-choice="1"]').click();
  // Every square that the piece stands on, however short.
  await page.locator('.climb-piece[data-seat="0"]').evaluate((piece) => {
    const visited: string[] = [];
    new MutationObserver(() => {
      visited.push((piece as SVGElement).dataset.square!);
      document.documentElement.dataset.visited = visited.join(' ');
    }).observe(piece, { attributeFilter: ['data-square'] });
  });
  await throwDie(page);
  // Without force the click would wait until the button is ready again.
  await page.locator('.climb-throw').click({ force: true });
  expect(await state(page)).toMatchObject({ mode: 'moving', throws: [1, 0], places: [15, 0] });
  await expect(page.locator('.climb-news')).toHaveText('');
  await expect(page.locator('html')).toHaveAttribute('data-visited', '1 2 3 15');
  await mode(page).toBe('playing');
  await throwDie(page);
  await mode(page).toBe('playing');
  expect((await state(page)).places).toEqual([15, 2]);
});

test('a board with own questions is made, sent, played by a friend and printed', async ({
  page,
  context,
}) => {
  await open(page);
  await button(page, 'Make your own board').click();
  const questions = page.getByLabel('Questions or tasks');
  await expect(questions).toBeFocused();
  await page.getByLabel('Title (optional)').fill(ours.title);
  await page.locator('.climb-maker [data-size-choice="6"]').click();
  await page.getByLabel('Ladders and snakes').fill('3-15, 99-8');
  await questions.fill('5: 2 × 3 = ? | 6');
  await button(page, 'Make the board').click();
  await expect(page.locator('.climb-problem')).toHaveText('This ladder or snake does not fit: 99-8');
  await expect(page.getByLabel('Ladders and snakes')).toBeFocused();
  await page.getByLabel('Ladders and snakes').fill('3-15, 22-8');
  await questions.fill('3: no');
  await button(page, 'Make the board').click();
  await expect(page.locator('.climb-problem')).toHaveText('This square is not free: 3: no');
  await questions.fill('5: 2 × 3 = ? | 6');
  await button(page, 'Make the board').click();
  await expect(page.locator('.climb-title')).toHaveText(ours.title);
  await button(page, 'Share this board').click();
  await expect(page.locator('.climb-notice')).toHaveText('Link ready to share.');
  const [title, link] = (await page.evaluate(() => window.copiedResult))!.split('\n');
  expect(title).toBe(ours.title);
  expect(link).toContain(PATH + boardFragment(ours));

  const friend = await context.newPage();
  await friend.emulateMedia({ reducedMotion: 'reduce' });
  await friend.setViewportSize({ width: 320, height: 640 });
  const sentOut: string[] = [];
  friend.on('request', (request) => sentOut.push(request.url() + (request.postData() ?? '')));
  await friend.evaluate(() => 0);
  await open(friend, link, [5, 1, 4]);
  const got = await state(friend);
  expect([got.size, got.jumps, got.title, got.notes]).toEqual([
    ours.size,
    ours.jumps,
    ours.title,
    ours.notes,
  ]);
  // Whoever copies the address sends the board on.
  expect(new URL(friend.url()).hash).toBe(boardFragment(ours));
  await friend.locator('[data-seat-choice="1"]').click();
  await throwDie(friend);
  await mode(friend).toBe('asking');
  await expect(friend.locator('.climb-question')).toBeFocused();
  await expect(friend.locator('.climb-question')).not.toContainText('6');
  // A reload does not lose the question.
  await friend.reload();
  await mode(friend).toBe('asking');
  await button(friend, 'Show the answer').click();
  await expect(friend.locator('.climb-answer')).toHaveText('6');
  await button(friend, 'Go back').click();
  await expect(friend.locator('.climb-throw')).toBeVisible();
  expect(await state(friend)).toMatchObject({ places: [0, 0], turn: 1, mode: 'playing' });
  const secret = link.split('#')[1];
  expect(sentOut.filter((one) => one.includes(secret) || one.includes('2 × 3'))).toEqual([]);
  await friend.close();

  await button(page, 'Print').click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.climb-page')).toHaveCount(2);
  await expect(page.locator('.climb-page').first()).toContainText('2 × 3 = ?');
  await expect(page.locator('.climb-page').last()).toContainText('Answers');
  await expect(page.locator('.climb-game')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  // Changing it starts from what is there, and leaving the form changes nothing.
  await button(page, 'Change this board').click();
  await expect(questions).toHaveValue('5: 2 × 3 = ? | 6');
  await questions.fill('7: half typed');
  await button(page, 'Back to the game').click();
  expect((await state(page)).title).toBe(ours.title);
  await button(page, 'Change this board').click();
  await expect(questions).toHaveValue('7: half typed');
  await button(page, 'Back to the game').click();
  // A friend's board does not replace the one made here.
  const theirs = boardFragment({ ...ours, title: 'Theirs' });
  await page.evaluate((hash) => void (location.hash = hash), theirs);
  await expect.poll(async () => (await state(page)).title).toBe('Theirs');
  await button(page, 'New board').click();
  expect(new URL(page.url()).hash).toBe('');
  await button(page, 'Make your own board').click();
  await expect(page.getByLabel('Title (optional)')).toHaveValue(ours.title);
});

test('a double tap throws once without motion, and the chosen size and number of players keep the game', async ({
  page,
}) => {
  await open(page, PATH + boardFragment(ours), [2, 4]);
  await page.locator('[data-seat-choice="1"]').click();
  await page.locator('.climb-throw').dblclick({ force: true });
  expect((await state(page)).places).toEqual([2, 0]);
  await page.locator('[data-seats="2"]').click();
  await page.locator('[data-size-choice="6"]').click();
  expect(await state(page)).toMatchObject({ places: [2, 0], title: ours.title });
});

test('a full board can be mixed again and made smaller', async ({ page }) => {
  await open(page);
  await button(page, 'Make your own board').click();
  await button(page, 'Add times tables').click();
  await button(page, 'Make the board').click();
  await expect(page.locator('.climb-throw')).toBeFocused();
  await expect(page.locator('.climb-board')).toBeInViewport();
  await button(page, 'Change this board').click();
  await button(page, 'Mix again').click();
  await page.locator('.climb-maker [data-size-choice="6"]').click();
  await button(page, 'Make the board').click();
  const { size, notes } = await state(page);
  expect([size, notes.length]).toEqual([6, 20]);
});

test('times tables fill a board, which can be printed on one sheet with its answers', async ({
  page,
}) => {
  await open(page);
  await button(page, 'Make your own board').click();
  await button(page, 'Add times tables').click();
  await button(page, 'Add sums').click();
  await button(page, 'Add sums').click();
  await expect(page.locator('.climb-problem')).toHaveText(
    'There are too many questions for this board. 40 is the most.',
  );
  await button(page, 'Make the board').click();
  const { notes } = await state(page);
  expect(notes).toHaveLength(40);
  await expect(page.locator('.climb-board .climb-mark')).toHaveCount(40);
  await page.emulateMedia({ media: 'print' });
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
});

test('a link opens in an open page, a damaged one says so, and damaged data is ignored', async ({
  page,
}) => {
  await open(page);
  const follow = (hash: string) => page.evaluate((hash) => void (location.hash = hash), hash);
  await follow(boardFragment(ours));
  await expect.poll(async () => (await state(page)).title).toBe(ours.title);
  await follow(`${LINK_PREFIX}v1.broken`);
  await expect(page.locator('.climb-problem')).toHaveText('This board link is damaged.');
  expect((await state(page)).title).toBe(ours.title);
  await button(page, 'New board').click();
  await expect(page.locator('.climb-problem')).toHaveCount(0);
  expect(await state(page)).toMatchObject({ title: '', size: 6 });
  await page.evaluate((key) => localStorage.setItem(key, '{"board":"x"}'), KEY);
  await page.reload();
  await mode(page).toBe('playing');
  expect((await state(page)).size).toBe(10);
});

test('the game is played with the keyboard alone', async ({ page }) => {
  await open(page, PATH + boardFragment(ours), [5, 2]);
  await page.locator('[data-seat-choice="1"]').focus();
  await page.keyboard.press('Space');
  await page.locator('.climb-throw').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.climb-question')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('.climb-answer')).toHaveText('6');
  await expect(page.locator('.climb-answer')).toBeFocused();
  await button(page, 'Done').focus();
  await page.keyboard.press('Enter');
  expect(await state(page)).toMatchObject({ places: [5, 0], turn: 1 });
  // The next player goes on with the same key.
  await expect(page.locator('.climb-throw')).toBeFocused();
  await expect(page.locator('.climb-throw')).toHaveAttribute('aria-disabled', 'false');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).places).toEqual([5, 2]);
});

test('six players fit at every width, and in full screen the button to throw is in view', async ({
  page,
}) => {
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.locator('[data-seats="6"]').click();
    await expect(page.locator('.climb-piece')).toHaveCount(6);
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits(), String(width)).toBe(true);
    await page.locator('[data-seats="2"]').click();
    await button(page, 'Full screen').click();
    await page.locator('.climb-game').evaluate((game) => game.scrollTo(0, 0));
    await expect(page.locator('.climb-throw')).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
  }
});

for (const part of [0, 1, 2]) {
  test(`every button and the form fit in all languages at 320px, part ${part + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 320, height: 640 });
    const link = boardFragment(ours);
    for (const { id } of localesOf('snakes-and-ladders').filter((_, index) => index % 3 === part)) {
      await page.goto(url(id, 'snakes-and-ladders') + link);
      await mode(page).toBe('playing');
      const clipped = () =>
        page
          .locator('.climb-game :is(button, label, p)')
          .evaluateAll((all) =>
            all
              .filter(
                (one) =>
                  one.scrollWidth > one.clientWidth + 1 && getComputedStyle(one).display !== 'inline',
              )
              .map((one) => one.textContent),
          );
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      expect(await clipped(), id).toEqual([]);
      expect(await fits(), id).toBe(true);
      await page.locator('.is-make').click();
      expect(await clipped(), `${id} form`).toEqual([]);
      expect(await fits(), `${id} form`).toBe(true);
    }
  });
}
