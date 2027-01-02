import { expect, test, type Page } from '@playwright/test';
import { pictures } from '../src/apps/crossword-maker/pictures.ts';
import readyWords from '../src/apps/crossword-maker/words/en.json' with { type: 'json' };
import { dailyWord } from '../src/apps/word-guess-maker/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const PATH = '/webgames/word-guess-maker';

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const button = (page: Page, name: string) =>
  page.locator('.guess-game').getByRole('button', { name, exact: true });

async function open(page: Page, path = PATH) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto(path))?.status()).toBe(200);
  await mode(page).not.toBe('starting');
}

async function guess(page: Page, word: string) {
  await page.locator('.guess-form input').fill(word);
  await button(page, 'Guess').click();
}

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('a word is set, sent by link and guessed by a friend', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page);
  await button(page, 'Create link').click();
  await expect(page.getByRole('alert')).toHaveText('Write a word of 2 to 12 letters.');
  await page.getByLabel('Your secret word').fill('Planet');
  await page.getByLabel('Hint (optional)').fill('It turns');
  await button(page, 'Create link').click();
  await button(page, 'Share this puzzle').click();
  const shared = await page.evaluate(() => window.copiedResult ?? '');
  const link = shared.split('\n').at(-1)!;
  expect(shared).toContain('Can you guess my word?');
  expect(link).toContain('/webgames/word-guess-maker#w=');
  expect(link.toLowerCase()).not.toContain('planet');
  expect(await noOverflow(page)).toBe(true);

  const friend = await browser.newContext({ viewport: { width: 375, height: 700 } });
  const other = await friend.newPage();
  await open(other, new URL(link).pathname + new URL(link).hash);
  await guess(other, 'cat');
  await expect(other.getByRole('alert')).toContainText('6');
  await guess(other, 'palace');
  await expect(other.locator('.guess-board li').first()).toContainText('Correct place');
  await other.reload();
  await mode(other).toBe('link');
  expect((await state(other)).guesses).toEqual(['palace']);
  await button(other, 'Hint').click();
  await expect(other.locator('.guess-hint')).toHaveText('It turns');
  await guess(other, 'planet');
  await expect(other.locator('.guess-verdict')).toHaveText('Solved!');
  await button(other, 'Share this puzzle').click();
  const result = await other.evaluate(() => window.copiedResult ?? '');
  expect(result).toContain('2/6');
  expect(result).toContain('🟩🟩🟩🟩🟩🟩');
  expect(result.toLowerCase()).not.toContain('planet');
  await expect(other.locator('.next-games a')).toHaveCount(3);
  await button(other, 'Make your own word').click();
  await expect(other.getByLabel('Your secret word')).toBeVisible();
  expect(new URL(other.url()).hash).toBe('');
  await friend.close();
  expect(errors).toEqual([]);
});

test('today’s word is lost after six tries and stays so', async ({ page }) => {
  await open(page);
  await button(page, 'Today’s word').click();
  await mode(page).toBe('daily');
  const answer = dailyWord(readyWords, pictures, dayNumber(new Date()), 'en');
  const wrong = 'x'.repeat(answer.letters.length);
  for (let tries = 0; tries < 6; tries += 1) await guess(page, wrong);
  await expect(page.locator('.guess-verdict')).toContainText(answer.word);
  await page.reload();
  await mode(page).toBe('daily');
  expect((await state(page)).status).toBe('lost');
});

test('a damaged link says so and offers the form', async ({ page }) => {
  await open(page, PATH + '#w=v1.broken');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByLabel('Your secret word')).toBeVisible();
});

test('a right-to-left word reads from the right, also on a German page', async ({ page }) => {
  await open(page);
  await page.getByLabel('Your secret word').fill('שלום');
  await button(page, 'Create link').click();
  await button(page, 'Play it yourself').click();
  await expect(page.locator('.guess-board')).toHaveAttribute('dir', 'rtl');
  await open(page, '/webgames/de/word-guess-maker');
  await expect(page.locator('.guess-game')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await noOverflow(page)).toBe(true);
});
