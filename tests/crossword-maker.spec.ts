import { expect, test, type Page } from '@playwright/test';
import { LINK_PREFIX, OWN_PREFIX } from '../src/apps/crossword-maker/puzzle.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { url } from '../src/lib/model.ts';

const PATH = '/webgames/crossword-maker';
const KEY = 'lumi.webgames.crossword-maker.v1.en';
/** A Monday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 4, 12);

type Word = {
  text: string;
  clue: string;
  number: number;
  isDown: boolean;
  cells: number[];
  letters: string[];
};

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const button = (page: Page, name: string) =>
  page.locator('.pool-game').getByRole('button', { name, exact: true });
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);
const key = (page: Page, letter: string) => page.locator(`[data-key="${letter}"]`);
const clueOf = ({ number, isDown }: Word) => `[data-clue="${number}${isDown ? 'd' : 'a'}"]`;
const marksOf = async (page: Page): Promise<string[]> => (await state(page)).marks.split(' ');
const filled = async (page: Page) => (await marksOf(page)).filter((letter) => letter !== '.').length;
const hintsToEnd = async (page: Page) => {
  while ((await state(page)).mode === 'playing') await page.locator('.pool-round .is-main').click();
};

/** A key of a keyboard that Playwright does not have. */
const pressSign = (page: Page, key: string) =>
  page.evaluate(
    (sign) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: sign, bubbles: true })),
    key,
  );

async function open(page: Page, path = PATH) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
    window.print = () => void (document.documentElement.dataset.printed = 'yes');
  });
  expect((await page.goto(path))?.status()).toBe(200);
  await ready(page);
}

const sendTo = (page: Page, hash: string) => page.evaluate((hash) => void (location.hash = hash), hash);

/** Fill the form, one word and one clue in each row. */
async function fillRows(page: Page, rows: [string, string][]) {
  for (const [at, [word, clue]] of rows.entries()) {
    await page.locator(`[data-row="${at}"][data-part="word"]`).fill(word);
    await page.locator(`[data-row="${at}"][data-part="clue"]`).fill(clue);
  }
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

test('a picture crossword is solved by tapping letters, and the next word comes by itself', async ({
  page,
}) => {
  await open(page);
  const words: Word[] = (await state(page)).words;
  expect(words).toHaveLength(5);
  await expect(page.locator('.pool-now')).toContainText(words[0].clue);
  const { cells, letters } = words[0];
  for (const letter of letters) await key(page, letter).click();
  expect(cells.map((at) => at)).toHaveLength(letters.length);
  const marks = await marksOf(page);
  expect(cells.map((at) => marks[at])).toEqual(letters);
  // The word is full, so another one that is not takes its place.
  await expect(page.locator(clueOf(words[0]))).toHaveAttribute('aria-current', 'false');
  await expect(page.locator(clueOf(words[0]))).toHaveClass(/is-full/);
  for (const word of words.slice(1)) {
    await page.locator(clueOf(word)).click();
    for (const [at, square] of word.cells.entries()) {
      if ((await marksOf(page))[square] !== '.') continue;
      await cell(page, square).click();
      await key(page, word.letters[at]).click();
    }
  }
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await expect(page.locator('.pool-result')).toBeFocused();
  await expect(page.locator('.pool-result')).toContainText('New best time!');
  await expect(page.locator('.pool-pad')).toHaveCount(0);
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect([Object.keys(saved.free), Object.keys(saved.best)]).toEqual([[], ['0']]);
});

test('a keyboard types at once, erases, and moves with the arrows', async ({ page }) => {
  await open(page);
  const { words, width } = await state(page);
  const [first] = words as Word[];
  await page.keyboard.press(first.letters[0].toLowerCase());
  await page.keyboard.press(first.letters[1]);
  let marks = await marksOf(page);
  expect(first.cells.slice(0, 2).map((at) => marks[at])).toEqual(first.letters.slice(0, 2));
  await page.keyboard.press('Backspace');
  marks = await marksOf(page);
  expect([marks[first.cells[0]], marks[first.cells[1]]]).toEqual([first.letters[0], '.']);
  // Shortcuts of the browser and other signs are left alone.
  await page.keyboard.press('ControlOrMeta+b');
  await page.keyboard.press('7');
  await page.keyboard.press('?');
  await pressSign(page, 'ж');
  expect(await filled(page)).toBe(1);

  // The chosen square is the only one that Tab can reach.
  await cell(page, first.cells[1]).focus();
  const [back, step] = first.isDown ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  await page.keyboard.press(back);
  await expect(cell(page, first.cells[0])).toBeFocused();
  await page.keyboard.press(step);
  await expect(cell(page, first.cells[1])).toBeFocused();
  await expect(cell(page, first.cells[1])).toHaveAttribute('aria-pressed', 'true');
  // The focus goes along with the letters.
  await page.keyboard.press('q');
  await expect(cell(page, first.cells[2])).toBeFocused();
  expect(Math.abs(first.cells[1] - first.cells[0])).toBe(first.isDown ? width : 1);
});

test('a second tap on a square turns to the other word', async ({ page }) => {
  await open(page);
  const words: Word[] = (await state(page)).words;
  const across = words.find(({ isDown }) => !isDown)!;
  const down = words.find((word) => word.isDown && word.cells.some((at) => across.cells.includes(at)))!;
  const crossing = down.cells.find((at) => across.cells.includes(at))!;
  await page.locator(clueOf(across)).click();
  if (crossing === across.cells[0]) await cell(page, across.cells[1]).click();
  await cell(page, crossing).click();
  await expect(page.locator(clueOf(across))).toHaveAttribute('aria-current', 'true');
  await cell(page, crossing).click();
  await expect(page.locator(clueOf(down))).toHaveAttribute('aria-current', 'true');
  await expect(cell(page, crossing)).toHaveAccessibleName(/Across: .*Down: /);
});

test('a full board with a wrong letter says so, and a hint corrects that letter', async ({ page }) => {
  await open(page);
  const words: Word[] = (await state(page)).words;
  const [first] = words;
  for (const [at, square] of first.cells.entries()) {
    await cell(page, square).click();
    await page.keyboard.press(at === 1 ? 'Q' : first.letters[at]);
  }
  await expect(page.locator('.pool-now.is-wrong')).toHaveCount(0);
  const wrong = first.cells[1];
  for (const word of words) {
    for (const [at, square] of word.cells.entries()) {
      if ((await marksOf(page))[square] !== '.') continue;
      await cell(page, square).click();
      await page.keyboard.press(word.letters[at]);
    }
  }
  // The clue stays there to put it right.
  await expect(page.locator('.pool-now .pool-clue')).toBeVisible();
  await expect(page.locator('.pool-now.is-wrong')).toHaveText(
    'All squares are full, but some letters are wrong.',
  );
  await expect(page.locator('.pool-said')).toHaveText(
    'All squares are full, but some letters are wrong.',
  );
  await button(page, 'Hint').click();
  expect((await marksOf(page))[wrong]).toBe(first.letters[1]);
  expect(await state(page)).toMatchObject({ mode: 'solved', hints: 1 });
  await expect(page.locator('.pool-result')).not.toContainText('New best time!');
});

test('a hint helps in the chosen square first', async ({ page }) => {
  await open(page);
  const words: Word[] = (await state(page)).words;
  const word = words.at(-1)!;
  await page.locator(clueOf(word)).click();
  await cell(page, word.cells[1]).click();
  await button(page, 'Hint').click();
  expect((await marksOf(page))[word.cells[1]]).toBe(word.letters[1]);
  await expect(cell(page, word.cells[1])).toHaveClass(/is-given/);
  expect(await filled(page)).toBe(1);
});

test('levels have their own puzzles, and an unfinished one comes back', async ({ page }) => {
  await open(page);
  await button(page, 'Hint').click();
  const { marks, seed } = await state(page);
  await page.locator('[data-level-choice="hard"]').click();
  expect((await state(page)).words).toHaveLength(12);
  await expect(page.locator('.pool-title')).toHaveText('Hard');
  await page.locator('[data-level-choice="easy"]').click();
  expect(await state(page)).toMatchObject({ seed, marks });
  await page.reload();
  await ready(page);
  expect(await state(page)).toMatchObject({ seed, marks, hints: 1 });
});

test('own words make a crossword that a friend can open, solve and print', async ({ page, context }) => {
  await open(page);
  await button(page, 'Make your own crossword').click();
  await expect(page.locator('[data-row="0"][data-part="word"]')).toBeFocused();
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.pool-problem')).toHaveText('Enter at least two different words.');
  await fillRows(page, [
    ['Paris', 'Capital of France'],
    ['Spain', ''],
  ]);
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.pool-problem')).toHaveText('This word needs a clue: Spain');
  await expect(page.locator('[data-row="1"][data-part="clue"]')).toBeFocused();
  await fillRows(page, [
    ['Paris', 'Capital of France'],
    ['Spain', 'Madrid is its <b>capital</b>'],
    ['x', 'Too short'],
  ]);
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.pool-problem')).toHaveText('A word needs 2 to 15 letters. x');
  await fillRows(page, [
    ['Paris', 'Capital of France'],
    ['Spain', 'Madrid is its <b>capital</b>'],
    ['PARIS', 'Again'],
  ]);
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.pool-problem')).toHaveText('This word is there twice: PARIS');
  await fillRows(page, [
    ['Paris', 'Capital of France'],
    ['Spain', 'Madrid is its <b>capital</b>'],
    ['New York', 'The Big Apple'],
    ['Oslo', 'Capital of Norway'],
  ]);
  // A row for one more word is always there.
  await expect(page.locator('.pool-rows li')).toHaveCount(5);
  await page.getByLabel('Title (optional)').fill('Places');
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.pool-title')).toHaveText('Places');
  const made = await state(page);
  expect(made.words.map(({ text }: Word) => text).sort()).toEqual([
    'NEW YORK',
    'OSLO',
    'PARIS',
    'SPAIN',
  ]);
  await expect(page.locator('.pool-clues')).toContainText('Madrid is its <b>capital</b>');
  await button(page, 'Share this puzzle').click();
  await expect(page.locator('.pool-notice')).toHaveText('Link ready to share.');
  const [title, link] = (await page.evaluate(() => window.copiedResult))!.split('\n');
  expect(title).toBe('Places');
  expect(link).toContain(`${PATH}${OWN_PREFIX}`);

  const friend = await context.newPage();
  await friend.setViewportSize({ width: 375, height: 812 });
  const sentOut: string[] = [];
  friend.on('request', (request) => sentOut.push(request.url() + (request.postData() ?? '')));
  await open(friend, link);
  await expect.poll(async () => (await state(friend)).own).toBe(true);
  expect((await state(friend)).words).toEqual(made.words);
  await friend.locator('.pool-round .is-main').click();
  await friend.reload();
  await expect.poll(() => filled(friend)).toBe(1);
  await hintsToEnd(friend);
  await expect(friend.locator('.pool-result')).toBeFocused();
  // Solved it stays, until the next player clears it.
  await friend.reload();
  await expect.poll(async () => (await state(friend)).mode).toBe('solved');
  await button(friend, 'Clear').click();
  expect(await state(friend)).toMatchObject({ mode: 'playing', hints: 0, time: 0 });
  expect(await filled(friend)).toBe(0);
  // The words travel in the fragment only.
  const secret = link.split('#')[1];
  expect(sentOut.filter((text) => text.includes(secret) || /madrid|oslo/i.test(text))).toEqual([]);
  await friend.close();

  // Changing the words starts from the ones that are there, and Back leads to the puzzle again.
  await button(page, 'Change the words').click();
  await expect(page.locator('[data-part="clue"]').first()).toHaveValue(made.words[0].clue);
  expect(new URL(page.url()).hash).toBe('');
  await page.goBack();
  await expect.poll(async () => (await state(page)).own).toBe(true);
  await button(page, 'Play a puzzle').click();
  await expect.poll(async () => (await state(page)).kind).toBe(0);
});

test('a pasted list fills the form, and Enter goes from field to field', async ({ page }) => {
  await open(page);
  await button(page, 'Make your own crossword').click();
  await page.locator('[data-row="0"][data-part="word"]').evaluate((field) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'sun\tOur star\nmoon: It goes round us\nmars - The red planet');
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('[data-row="2"][data-part="clue"]')).toHaveValue('The red planet');
  await page.locator('[data-row="2"][data-part="clue"]').press('Enter');
  await expect(page.locator('[data-row="3"][data-part="word"]')).toBeFocused();
  await page.keyboard.type('comet');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Has a tail');
  // A reload keeps what was typed.
  await page.reload();
  await ready(page);
  await button(page, 'Make your own crossword').click();
  await expect(page.locator('[data-row="3"][data-part="clue"]')).toHaveValue('Has a tail');
  await button(page, 'Make the puzzle').click();
  await expect.poll(async () => (await state(page)).own).toBe(true);
  expect((await state(page)).words).toHaveLength(4);
});

test('a link pasted into an open page opens, and a damaged one says so', async ({ page }) => {
  await open(page);
  await sendTo(page, challengeFragment(LINK_PREFIX, { kind: 1, seed: 77, time: 4_200, hints: 1 }));
  await expect.poll(async () => (await state(page)).seed).toBe(77);
  await expect(page.locator('.pool-game')).toContainText('Friend: 0:42 · Hints used: 1');
  await hintsToEnd(page);
  await button(page, 'Share result').click();
  expect(await page.evaluate(() => window.copiedResult)).toMatch(
    /^Crossword Maker\nMedium\nTime: \d+:\d\d\nHints used: \d+\n.*#c=v1\./,
  );
  await sendTo(page, `${OWN_PREFIX}v1.broken`);
  await expect(page.locator('.pool-problem')).toHaveText('This puzzle link is damaged.');
  await expect(page.locator('.pool-board')).toBeVisible();
  await page.locator('[data-level-choice="hard"]').click();
  await expect(page.locator('.pool-problem')).toHaveCount(0);
});

test('the daily puzzle counts days and is the same for everyone', async ({ page }) => {
  await page.clock.setFixedTime(NOON);
  await open(page, `${PATH}#daily`);
  await expect.poll(async () => (await state(page)).daily).toBe(3);
  const { seed, kind, words } = await state(page);
  expect([kind, words.length]).toEqual([1, 8]);
  await hintsToEnd(page);
  await expect(page.locator('.pool-result')).toContainText('Days in a row: 1.');
  await page.reload();
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  expect(await state(page)).toMatchObject({ seed, kind, streak: 1 });
});

test('print gives the empty puzzle with its clues, and the answers', async ({ page }) => {
  await open(page);
  await button(page, 'Hint').click();
  await expect(page.locator('.pool-sheets')).toBeHidden();
  await button(page, 'Print').click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
  await page.emulateMedia({ media: 'print' });
  const sheets = page.locator('.pool-page');
  await expect(sheets).toHaveCount(2);
  const { words } = await state(page);
  const answers = new Set((words as Word[]).flatMap(({ cells }) => cells)).size;
  const letters = (sheet: number) =>
    sheets
      .nth(sheet)
      .locator('.pool-print-board > span')
      .evaluateAll((all) => all.filter((one) => /\p{L}/u.test(one.textContent)).length);
  expect([await letters(0), await letters(1)]).toEqual([0, answers]);
  await expect(sheets.nth(0).locator('.pool-print-clues p')).toHaveCount(words.length);
  await expect(page.locator('.pool-game')).toBeHidden();
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
});

test('a board of Arabic starts at the right, and the left arrow goes on', async ({ page }) => {
  await open(page, url('ar', 'crossword-maker'));
  const words: Word[] = (await state(page)).words;
  const across = words.find(({ isDown }) => !isDown)!;
  const [first, second] = await Promise.all(
    across.cells.slice(0, 2).map((at) => cell(page, at).boundingBox()),
  );
  expect(second!.x).toBeLessThan(first!.x);
  await page.locator(clueOf(across)).click();
  await cell(page, across.cells[0]).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(cell(page, across.cells[1])).toBeFocused();
});

test('a Hindi keyboard writes a consonant and then its vowel sign into one square', async ({ page }) => {
  await open(page, url('hi', 'crossword-maker'));
  const { words } = await state(page);
  for (const { cells, letters } of words as Word[]) {
    for (const [at, square] of cells.entries()) {
      if ((await marksOf(page))[square] !== '.') continue;
      await cell(page, square).click();
      for (const sign of letters[at]) {
        await pressSign(page, sign);
      }
    }
  }
  expect((await state(page)).mode).toBe('solved');
});

test('the largest boards fit the narrowest phone in scripts with wide letters', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['en', 'de', 'hi', 'ml', 'my', 'ta', 'ar', 'km', 'zh-hans'] as const) {
    await open(page, url(lang, 'crossword-maker'));
    await sendTo(page, challengeFragment(LINK_PREFIX, { kind: 2, seed: 5, time: 100, hints: 0 }));
    await expect.poll(async () => (await state(page)).seed, lang).toBe(5);
    await hintsToEnd(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBe(320);
    const wide = await page
      .locator('.pool-cell')
      .evaluateAll((cells) =>
        cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 3).map((cell) => cell.textContent),
      );
    expect(wide, lang).toEqual([]);
    await page.goto('about:blank');
  }
});

test('twenty long words scroll inside their own frame, and the chosen square stays in view', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await button(page, 'Make your own crossword').click();
  await page.locator('[data-row="0"][data-part="word"]').evaluate((field) => {
    const clipboardData = new DataTransfer();
    const words = Array.from({ length: 20 }, (_, at) => String.fromCharCode(65 + at).repeat(15));
    clipboardData.setData('text/plain', words.map((word) => `${word}: clue`).join('\n'));
    field.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  await button(page, 'Make the puzzle').click();
  await expect.poll(async () => (await state(page)).own).toBe(true);
  const last: Word = (await state(page)).words.at(-1);
  await page.locator(clueOf(last)).click();
  await cell(page, last.cells.at(-1)!).click();
  const box = (await cell(page, last.cells.at(-1)!).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
