import { expect, test, type Page } from '@playwright/test';
import { OWN_PREFIX, LINK_PREFIX } from '../src/apps/word-search/puzzle.ts';
import { kindOf, MIXED } from '../src/apps/word-search/rules.ts';
import { challengeFragment } from '../src/lib/game/solo-saves.ts';
import { url } from '../src/lib/model.ts';

const PATH = '/webgames/word-search';
const KEY = 'lumi.webgames.word-search.v1.en';
/** A Friday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 1, 12);

type Word = { text: string; line: [number, number] };

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const ready = (page: Page) =>
  expect.poll(async () => (await state(page)).mode).toMatch(/playing|solved/);
const button = (page: Page, name: string) =>
  page.locator('.seek-game').getByRole('button', { name, exact: true });
const cell = (page: Page, index: number) => page.locator(`[data-cell="${index}"]`);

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

/** Drag from one square to another, ending a little beside its middle. */
async function drag(page: Page, [from, to]: readonly [number, number], off = 0.25) {
  await page.locator('.seek-board').scrollIntoViewIfNeeded();
  const start = (await cell(page, from).boundingBox())!;
  const end = (await cell(page, to).boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width * (0.5 + off * 0.9), end.y + end.height * (0.5 - off * 0.9), {
    steps: 5,
  });
  await page.mouse.up();
}

const sendTo = (page: Page, hash: string) => page.evaluate((hash) => void (location.hash = hash), hash);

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

test('words are found by a drag, from either end, and by two taps, to the end', async ({ page }) => {
  await open(page);
  await expect(page.locator('.seek-line')).toHaveText(
    'Drag across a word, or tap its first and last letter.',
  );
  const words: Word[] = (await state(page)).words;
  expect(words).toHaveLength(6);
  await drag(page, words[0].line);
  await expect(page.locator('.seek-words li').nth(0)).toHaveClass(/is-found/);
  await expect(page.locator('.seek-said')).toHaveText(`${words[0].text}. Words found: 1/6`);
  await drag(page, [words[1].line[1], words[1].line[0]], 0);
  for (const at of words[2].line) await cell(page, at).click();
  expect((await state(page)).marks.split('-')).toHaveLength(3);
  // The same word again is no second find.
  await drag(page, words[0].line);
  expect((await state(page)).marks.split('-')).toHaveLength(3);
  for (const { line } of words.slice(3)) await drag(page, line, 0);
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  await expect(page.locator('.seek-result')).toBeFocused();
  await expect(page.locator('.seek-result')).toContainText('New best time!');
  await expect(page.locator('.seek-stroke')).toHaveCount(6 + 6); // on the board and on the sheet;
  // Its first puzzle is gone from the device, and the best time stays.
  const saved = JSON.parse((await page.evaluate((key) => localStorage.getItem(key), KEY))!);
  expect([Object.keys(saved.free), Object.keys(saved.best)]).toEqual([[], ['0']]);
});

test('the letters under the finger are shown, and a wrong line says so', async ({ page }) => {
  await open(page);
  const { cells } = await state(page);
  const letters = cells.split(' ');
  await page.locator('.seek-board').scrollIntoViewIfNeeded();
  const box = (await cell(page, 0).boundingBox())!;
  const height = (await page.locator('.seek-line').boundingBox())!.height;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 2.6, box.y + box.height * 2.3, { steps: 4 });
  // Two and a bit to the right and a little less down snaps to the diagonal.
  await expect(page.locator('.seek-line')).toHaveText([0, 9, 18].map((at) => letters[at]).join(' '));
  expect((await page.locator('.seek-line').boundingBox())!.height).toBe(height);
  await page.mouse.up();
  await expect(page.locator('.seek-line')).toHaveText('That is not a word from the list.');
  await expect(page.locator('.seek-said')).toHaveText('That is not a word from the list.');
  expect((await state(page)).marks).toBe('');
});

test('a hint rings the first letter, then marks the word', async ({ page }) => {
  await open(page);
  const [first] = (await state(page)).words as Word[];
  await button(page, 'Hint').click();
  await expect(page.locator('.seek-start')).toHaveCount(1);
  await expect(page.locator('.seek-line')).toHaveText(`${first.text}: It starts in the marked square.`);
  await expect(cell(page, first.line[0])).toHaveAttribute('aria-label', /Hint$/);
  await button(page, 'Show the word').click();
  await expect(page.locator('.seek-start')).toHaveCount(0);
  const { marks, hints } = await state(page);
  expect([marks, hints]).toEqual([`0.${first.line.join('.')}`, 1]);
});

test('the board can be played with the keyboard alone', async ({ page }) => {
  await open(page);
  const { words, size } = await state(page);
  const [from, to] = (words as Word[])[0].line;
  await cell(page, 0).focus();
  const go = async (at: number, goal: number) => {
    const down = Math.floor(goal / size) - Math.floor(at / size);
    const along = (goal % size) - (at % size);
    for (let step = 0; step < Math.abs(down); step++) {
      await page.keyboard.press(down > 0 ? 'ArrowDown' : 'ArrowUp');
    }
    for (let step = 0; step < Math.abs(along); step++) {
      await page.keyboard.press(along > 0 ? 'ArrowRight' : 'ArrowLeft');
    }
  };
  await go(0, from);
  await expect(cell(page, from)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cell(page, from)).toHaveAttribute('aria-pressed', 'true');
  await go(from, to);
  await page.keyboard.press('Space');
  expect((await state(page)).marks).toBe(`0.${from}.${to}`);
});

test('themes and levels open their own puzzles, and an unfinished one comes back', async ({ page }) => {
  await open(page);
  await button(page, 'Hint').click();
  await button(page, 'Show the word').click();
  const { marks, seed } = await state(page);
  await page.locator('[data-theme-choice="4"]').click();
  await page.locator('[data-level-choice="hard"]').click();
  let now = await state(page);
  expect([now.kind, now.size, now.words.length]).toEqual([kindOf(4, 2), 12, 12]);
  await expect(page.locator('.seek-title strong')).toHaveText('Nature');
  await page.locator('[data-level-choice="easy"]').click();
  await page.locator('[data-theme-choice="0"]').click();
  now = await state(page);
  expect([now.seed, now.marks]).toEqual([seed, marks]);
  await page.reload();
  await ready(page);
  expect((await state(page)).marks).toBe(marks);
});

test('own words make a puzzle that a friend can open, play and print', async ({ page, context }) => {
  await open(page);
  await button(page, 'Make your own puzzle').click();
  await expect(page.getByLabel('Words', { exact: true })).toBeFocused();
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.seek-problem')).toHaveText('Enter at least two different words.');
  await page.getByLabel('Words', { exact: true }).fill('beach\nx\nice cream');
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.seek-problem')).toHaveText('A word needs 2 to 15 letters. x');
  await page.getByLabel('Title (optional)').fill('Our <b>summer</b>');
  await page.getByLabel('Words', { exact: true }).fill('beach\nice cream, holiday\n\nBeach');
  await button(page, 'Easy').click();
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.seek-title strong')).toHaveText('Our <b>summer</b>');
  const made = await state(page);
  expect(made.words.map(({ text }: Word) => text)).toEqual(['BEACH', 'ICE CREAM', 'HOLIDAY']);
  await button(page, 'Share this puzzle').click();
  await expect(page.locator('.seek-notice')).toHaveText('Link ready to share.');
  const sent = (await page.evaluate(() => window.copiedResult))!;
  const [title, link] = sent.split('\n');
  expect(title).toBe('Our <b>summer</b>');
  expect(link).toContain(`${PATH}${OWN_PREFIX}`);

  const friend = await context.newPage();
  await friend.setViewportSize({ width: 375, height: 812 });
  const sentOut: string[] = [];
  friend.on('request', (request) => sentOut.push(request.url() + (request.postData() ?? '')));
  await open(friend, link);
  await expect.poll(async () => (await state(friend)).own).toBe(true);
  const got = await state(friend);
  expect([got.cells, got.words]).toEqual([made.cells, made.words]);
  await drag(friend, got.words[0].line, 0);
  await friend.reload();
  await expect.poll(async () => (await state(friend)).marks).not.toBe('');
  for (const { line } of got.words.slice(1)) await drag(friend, line, 0);
  await expect.poll(async () => (await state(friend)).mode).toBe('solved');
  // Solved it stays, without taking the focus, until the next player clears it.
  await friend.reload();
  await expect.poll(async () => (await state(friend)).mode).toBe('solved');
  await expect(friend.locator('.seek-result')).not.toBeFocused();
  const other = await context.newPage();
  await open(other, link);
  await expect.poll(async () => (await state(other)).mode).toBe('solved');
  await button(friend, 'Clear').click();
  await expect.poll(async () => (await state(other)).mode).toBe('playing');
  await other.close();
  expect(await state(friend)).toMatchObject({ mode: 'playing', marks: '', time: 0 });
  // The words travel in the fragment only.
  const secret = link.split('#')[1];
  expect(sentOut.filter((request) => request.includes(secret) || /holiday/i.test(request))).toEqual([]);
  await friend.close();

  // Changing the words starts from the ones that are there.
  await button(page, 'Change the words').click();
  await expect(page.getByLabel('Words', { exact: true })).toHaveValue('BEACH\nICE CREAM\nHOLIDAY');
  expect(new URL(page.url()).hash).toBe('');
  await page.goBack();
  await expect.poll(async () => (await state(page)).own).toBe(true);
  // One more step back is the form, with the words as they were.
  await page.goBack();
  await expect(page.getByLabel('Words', { exact: true })).toHaveValue(/HOLIDAY/);
  await page.goForward();
  await expect.poll(async () => (await state(page)).own).toBe(true);
  await button(page, 'Play a puzzle').click();
  await expect.poll(async () => (await state(page)).kind).toBe(0);
});

test('a link pasted into an open page opens, and a damaged one says so', async ({ page }) => {
  await open(page);
  await sendTo(page, challengeFragment(LINK_PREFIX, { kind: 5, seed: 77, time: 4_200, hints: 1 }));
  await expect.poll(async () => (await state(page)).seed).toBe(77);
  await expect(page.locator('.seek-game')).toContainText('Friend: 0:42 · Hints used: 1');
  while ((await state(page)).mode === 'playing') await page.locator('.seek-side .is-main').click();
  await button(page, 'Share result').click();
  expect(await page.evaluate(() => window.copiedResult)).toMatch(
    /^Word Search\nFood · Hard\nTime: \d+:\d\d\nHints used: 12\n.*#w=v1\./,
  );
  await sendTo(page, `${OWN_PREFIX}v1.broken`);
  await expect(page.locator('.seek-problem')).toHaveText('This puzzle link is damaged.');
  await expect(page.locator('.seek-board')).toBeVisible();
  await page.locator('[data-theme-choice="3"]').click();
  await expect(page.locator('.seek-problem')).toHaveCount(0);
  await sendTo(page, `${LINK_PREFIX}v1.broken`);
  await expect(page.locator('.seek-problem')).toHaveText('This puzzle link is damaged.');
});

test('a list with words of both directions follows most of them', async ({ page }) => {
  await open(page);
  await button(page, 'Make your own puzzle').click();
  await page.getByLabel('Words', { exact: true }).fill('dna\nשלום\nתודה');
  await button(page, 'Make the puzzle').click();
  await expect(page.locator('.seek-board')).toHaveAttribute('dir', 'rtl');
});

test('the daily puzzle counts days and is the same for everyone', async ({ page }) => {
  await page.clock.setFixedTime(NOON);
  await open(page, `${PATH}#daily`);
  await expect.poll(async () => (await state(page)).daily).toBe(1);
  const { seed, kind } = await state(page);
  while ((await state(page)).mode === 'playing') await page.locator('.seek-side .is-main').click();
  await expect(page.locator('.seek-result')).toContainText('Days in a row: 1.');
  await page.reload();
  await expect.poll(async () => (await state(page)).mode).toBe('solved');
  expect(await state(page)).toMatchObject({ seed, kind, streak: 1 });
});

test('print gives the puzzle and the answers, and nothing else of the page', async ({ page }) => {
  await open(page);
  await expect(page.locator('.seek-sheets')).toBeHidden();
  await button(page, 'Print').click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.seek-page')).toHaveCount(2);
  await expect(page.locator('.seek-page').nth(0)).toBeVisible();
  await expect(page.locator('.seek-page h1').nth(1)).toHaveText('Animals – Answers');
  await expect(page.locator('.seek-page').nth(0).locator('.seek-stroke')).toHaveCount(0);
  await expect(page.locator('.seek-page').nth(1).locator('.seek-stroke')).toHaveCount(6);
  await expect(page.locator('.seek-game')).toBeHidden();
  const visible = await page.evaluate(
    () => [...document.body.children].filter((part) => part.getClientRects().length).length,
  );
  expect(visible).toBe(1);
  const pdf = await page.pdf({ format: 'A4' });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
});

test('words of Arabic start at the right, and a drag to the left reads them', async ({ page }) => {
  await open(page, url('ar', 'word-search'));
  const first = (await cell(page, 0).boundingBox())!;
  const second = (await cell(page, 1).boundingBox())!;
  expect(second.x).toBeLessThan(first.x);
  const words: Word[] = (await state(page)).words;
  for (const { line } of words) await drag(page, line, 0);
  expect((await state(page)).mode).toBe('solved');
});

test('the largest board fits the narrowest phone in scripts with wide letters', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['en', 'de', 'hi', 'ml', 'my', 'ta', 'ar', 'km', 'ru'] as const) {
    await open(page, url(lang, 'word-search'));
    await sendTo(
      page,
      challengeFragment(LINK_PREFIX, { kind: kindOf(MIXED, 2), seed: 5, time: 100, hints: 0 }),
    );
    await expect.poll(async () => (await state(page)).size, lang).toBe(12);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), lang).toBe(320);
    const wide = await page
      .locator('.seek-cell')
      .evaluateAll((cells) =>
        cells.filter((cell) => cell.scrollWidth > cell.clientWidth + 3).map((cell) => cell.textContent),
      );
    expect(wide, lang).toEqual([]);
    await page.goto('about:blank');
  }
});
