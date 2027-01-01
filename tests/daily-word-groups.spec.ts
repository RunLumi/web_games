import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { dailyPuzzle, dayNumber, type DailyPack } from '../src/apps/word-group-maker/daily.ts';
import { encodePuzzleFragment } from '../src/apps/word-group-maker/link.ts';
import { createPuzzle } from '../src/apps/word-group-maker/rules.ts';

const path = '/webgames/word-group-maker';

function puzzleOn(locale: string, date: Date) {
  const pack = JSON.parse(
    readFileSync(`src/apps/word-group-maker/daily-packs/${locale}.json`, 'utf8'),
  ) as DailyPack;
  return dailyPuzzle(pack, dayNumber(date)).groups;
}

async function open(page: Page, url: string) {
  await page.goto(url);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

async function check(page: Page, words: readonly string[]) {
  for (const word of words) {
    await page.locator('.word-tile').getByText(word, { exact: true }).click();
  }
  await page.locator('.word-check').click();
}

test('the daily word puzzle survives a reload, shares without words, and builds a streak', async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => requests.push(request.url() + (request.postData() ?? '')));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 320, height: 640 });
  const firstDay = new Date(2026, 11, 24, 21, 0);
  await page.clock.setFixedTime(firstDay);
  const groups = puzzleOn('en', firstDay);

  await open(page, path);
  const daily = page.locator('.word-play-daily');
  await expect(daily).toHaveText('Daily puzzle');
  await expect(page.locator('.word-streak')).toHaveCount(0);
  await daily.click();
  await expect(page.locator('.word-tile')).toHaveCount(16);
  await expect(page.locator('.word-daily-title')).toHaveText('Daily puzzle #1');
  await check(page, [...groups[0].words.slice(0, 3), groups[1].words[0]]);
  await check(page, groups[1].words);
  await expect(page.locator('.word-metric-mistakes strong')).toHaveText('1 / 4');

  await open(page, path);
  await daily.click();
  await expect(page.locator('.word-tile')).toHaveCount(12);
  await expect(page.locator('.word-metric-mistakes strong')).toHaveText('1 / 4');
  for (const index of [0, 2, 3]) await check(page, groups[index].words);
  await expect(page.locator('.word-finish')).toBeVisible();
  await expect(page.locator('.word-streak')).toContainText('Days in a row: 1');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  await page.locator('.word-share-result').click();
  await expect(page.locator('.word-notice')).toHaveText('Result ready to share.');
  const shared = await page.evaluate(() => navigator.clipboard.readText());
  const lines = shared.split(/\r?\n/u);
  expect(lines[0]).toBe('Word Grouping Game #1');
  expect(lines).toHaveLength(7);
  expect(lines[2]).toBe('🟪🟪🟪🟪');
  expect(lines[6]).toMatch(/\/webgames\/word-group-maker$/);
  for (const word of groups.flatMap((group) => group.words)) expect(shared).not.toContain(word);

  await open(page, path);
  await expect(daily).toHaveText('See today’s result');
  await daily.click();
  await expect(page.locator('.word-finish')).toBeVisible();
  await expect(page.locator('.word-tile')).toHaveCount(0);

  const nextDay = new Date(2026, 11, 25, 7, 0);
  await page.clock.setFixedTime(nextDay);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('.word-finish').getByRole('button', { name: 'Daily puzzle' }).click();
  await expect(page.locator('.word-daily-title')).toHaveText('Daily puzzle #2');
  for (const group of puzzleOn('en', nextDay)) await check(page, group.words);
  await expect(page.locator('.word-streak')).toContainText('Days in a row: 2');

  await page.locator('.word-finish').getByRole('button', { name: 'New puzzle' }).click();
  await expect(page.locator('.word-tile')).toHaveCount(16);
  await expect(page.locator('.word-daily-title')).toHaveCount(0);

  expect(errors).toEqual([]);
  const secret = groups[0].words.find((word) => word.length > 5) ?? groups[0].words[0];
  for (const request of requests.filter((url) => !url.includes('/_astro/'))) {
    expect(request).not.toContain(secret);
    expect(request).not.toContain('guesses');
  }
});

for (const locale of [
  'de',
  'es-419',
  'es-es',
  'fr',
  'it',
  'nl',
  'pl',
  'pt-br',
  'pt-pt',
  'ru',
  'sv',
  'tr',
]) {
  test(`the daily word puzzle opens in ${locale} and is lost after four mistakes`, async ({ page }) => {
    const date = new Date(2027, 0, 5, 12);
    await page.clock.setFixedTime(date);
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, `/webgames/${locale}/word-group-maker`);
    await page.locator('.word-play-daily').click();
    await expect(page.locator('.word-daily-title')).toContainText('#13');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    const [first, second] = puzzleOn(locale, date);
    for (let mistake = 0; mistake < 4; mistake++) {
      await check(page, [...first.words.slice(0, 3), second.words[mistake]]);
    }
    await expect(page.locator('.word-finish')).toBeVisible();
    await expect(page.locator('.word-solved-card')).toHaveCount(4);
    await expect(page.locator('.word-share-result')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });
}

test('a language without daily puzzles offers only ready ones', async ({ page }) => {
  await open(page, '/webgames/cs/word-group-maker');
  await expect(page.locator('.word-play-ready')).toBeVisible();
  await expect(page.locator('.word-play-daily')).toHaveCount(0);
});

test('a linked word puzzle opened over the daily one leaves the daily guesses alone', async ({
  page,
}) => {
  const day = new Date(2026, 11, 24, 9, 0);
  await page.clock.setFixedTime(day);
  const groups = puzzleOn('en', day);
  const names = ['ant', 'bee', 'cat', 'dog'];
  const linked = createPuzzle(
    7,
    names.map((name) => ({ label: `All ${name}`, words: [1, 2, 3, 4].map((n) => `${name}${n}`) })),
  );
  for (const address of [`${path}#daily`, path]) {
    await page.evaluate(() => window.localStorage.clear()).catch(() => undefined);
    await page.goto('about:blank');
    await open(page, address);
    if (address === path) await page.locator('.word-play-daily').click();
    await check(page, groups[0].words);
    await expect(page.locator('.word-tile')).toHaveCount(12);

    await page.evaluate((hash) => {
      window.location.hash = hash;
    }, encodePuzzleFragment(linked));
    await expect(page.locator('.word-tile')).toHaveCount(16);
    await expect(page.locator('.word-daily-title')).toHaveCount(0);
    await check(page, ['ant1', 'ant2', 'ant3', 'bee1']);
    await expect(page.locator('.word-metric-mistakes strong')).toHaveText('1 / 4');

    await page.goBack();
    await expect(page.locator('.word-daily-title')).toHaveText('Daily puzzle #1');
    await expect(page.locator('.word-tile')).toHaveCount(12);
    await expect(page.locator('.word-metric-mistakes strong')).toHaveText('0 / 4');
  }
});
