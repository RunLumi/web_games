import { test, expect, type Page } from '@playwright/test';
import { dayNumber } from '../src/lib/game/days.ts';
import { localeIds, url } from '../src/lib/model.ts';

/** A Friday, at noon on the player's clock. */
const NOON = new Date(2027, 0, 1, 12);
const TODAY = dayNumber(NOON);
const HUB = '/webgames/category/daily';
const SOLO = [
  'binary-puzzle',
  'code-breaker',
  'futoshiki',
  'hashi',
  'kakuro',
  'jigsaw-sudoku',
  'number-path',
  'tents-and-trees',
  'sliding-puzzle',
  'sliding-block-puzzle',
  'word-search',
  'crossword-maker',
  'word-guess-maker',
  'killer-sudoku',
  'minesweeper',
  'nonogram',
  'sea-battle-solitaire',
  'star-battle',
];

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const progress = (page: Page) => page.locator('.daily-progress strong');
const cardOf = (page: Page, slug: string) =>
  page.locator('.card', { has: page.locator(`[href*="/${slug}#"]`) });

async function openHub(page: Page, path = HUB) {
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

/** Let the games' own storage say that these were solved on a day. */
async function solvedOn(page: Page, slugs: readonly string[], day: number, streak: number) {
  await page.addInitScript(
    ([slugs, days]) => {
      for (const slug of slugs as string[]) {
        localStorage.setItem(`lumi.webgames.${slug}.v1`, JSON.stringify({ days }));
      }
    },
    [slugs, { lastSolved: day, streak, best: streak }] as const,
  );
}

/** The same at once, as when another tab finishes them. */
const solvedNow = (page: Page, slugs: readonly string[]) =>
  page.evaluate(
    ([slugs, days]) => {
      for (const slug of slugs as string[]) {
        localStorage.setItem(`lumi.webgames.${slug}.v1`, JSON.stringify({ days }));
      }
    },
    [slugs, { lastSolved: TODAY, streak: 1, best: 1 }] as const,
  );

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(NOON);
});
test.afterEach(() => expect(errors).toEqual([]));

test('the daily page leads to today’s puzzle of every game', async ({ page }) => {
  await openHub(page);
  const links = await page
    .locator('.cards a')
    .evaluateAll((all) => all.map((link) => link.getAttribute('href')!));
  expect(links).toHaveLength(SOLO.length + 1);
  await expect(progress(page)).toHaveText(`0 / ${SOLO.length + 1}`);
  for (const href of links) {
    await page.goto('about:blank');
    await page.goto(href);
    await expect
      .poll(async () => {
        const { daily, dailyPuzzle } = await state(page);
        return daily ?? dailyPuzzle ?? null;
      }, href)
      .not.toBeNull();
  }
});

test('a solved daily puzzle is marked, and the next open one is offered', async ({ page }) => {
  await solvedOn(page, ['code-breaker'], TODAY, 2);
  await page.goto(`${url('en', 'binary-puzzle')}#daily`);
  await expect.poll(async () => (await state(page)).mode).toBe('playing');
  expect((await state(page)).daily).not.toBeNull();
  await expect(page.locator('.punch-daily')).toHaveAttribute('aria-pressed', 'true');
  while ((await state(page)).mode === 'playing') await page.locator('.punch-bar .is-main').click();

  const offers = page.locator('.workbench .next-games a');
  await expect(offers).toHaveCount(3);
  await expect(offers.nth(0)).toHaveAttribute('href', /#daily$/);
  await expect(offers.nth(1)).toHaveAttribute('href', /#daily$/);
  for (const offer of await offers.all()) {
    expect(await offer.getAttribute('href')).not.toContain('code-breaker');
  }
  await expect(offers.nth(2)).toHaveAttribute('href', HUB);

  await openHub(page);
  await expect(progress(page)).toHaveText(`2 / ${SOLO.length + 1}`);
  await expect(cardOf(page, 'binary-puzzle').locator('.daily-state')).toHaveText(
    /Solved!.*Days in a row: 1/,
  );
  await expect(cardOf(page, 'code-breaker').locator('.daily-state')).toHaveText(/Days in a row: 2/);
  await expect(cardOf(page, 'kakuro').locator('.daily-state')).toHaveCount(0);
});

test('a finished daily puzzle opened after a finished free one offers only open ones', async ({
  page,
}) => {
  const finish = async () => {
    while ((await state(page)).mode === 'playing') await page.locator('.punch-bar .is-main').click();
  };
  await page.goto(`${url('en', 'binary-puzzle')}#daily`);
  await expect.poll(async () => (await state(page)).mode).toBe('playing');
  await finish();
  await solvedNow(page, ['code-breaker', 'futoshiki', 'hashi', 'kakuro', 'star-battle']);
  await page.getByRole('button', { name: 'New puzzle', exact: true }).click();
  await finish();
  // The free puzzle offers two games and the page with all daily puzzles.
  const offers = page.locator('.workbench .next-games a');
  await expect(offers).toHaveCount(3);
  await expect(offers.nth(2)).toHaveAttribute('href', HUB);
  await page.locator('.punch-daily').click();
  await expect(offers).toHaveCount(3);
  for (const offer of await offers.all()) {
    expect(await offer.getAttribute('href')).not.toMatch(
      /code-breaker|futoshiki|hashi|kakuro|star-battle/,
    );
  }
});

test('a reload comes back to the daily word groups', async ({ page }) => {
  await page.goto(`${url('en', 'word-group-maker')}#daily`);
  await expect.poll(async () => (await state(page)).dailyPuzzle ?? null).not.toBeNull();
  await page.reload();
  await expect.poll(async () => (await state(page)).dailyPuzzle ?? null).not.toBeNull();
});

test('the Vietnamese page counts only the puzzles whose end it can read', async ({ page }) => {
  await openHub(page, url('vi', 'category/daily'));
  await expect(page.locator('.cards a[href*="vietnamese-daily-word-guess"]')).toHaveCount(1);
  const games = await page.locator('.cards .card').count();
  await expect(progress(page)).toHaveText(`0 / ${games - 1}`);
});

test('a page left open over midnight starts the new day', async ({ page }) => {
  await page.clock.install({ time: new Date(2027, 0, 1, 23, 59, 30) });
  await solvedOn(page, ['kakuro'], TODAY, 3);
  await openHub(page);
  await expect(progress(page)).toHaveText(`1 / ${SOLO.length + 1}`);
  await page.clock.runFor(70_000);
  await expect(progress(page)).toHaveText(`0 / ${SOLO.length + 1}`);
  await expect(cardOf(page, 'kakuro').locator('.daily-state')).toHaveText('Days in a row: 3');
});

test('a run of days that still waits for today is shown without the mark', async ({ page }) => {
  await solvedOn(page, ['kakuro'], TODAY - 1, 6);
  await solvedOn(page, ['hashi'], TODAY - 2, 6);
  await openHub(page);
  await expect(progress(page)).toHaveText(`0 / ${SOLO.length + 1}`);
  await expect(cardOf(page, 'kakuro').locator('.daily-state')).toHaveText('Days in a row: 6');
  await expect(cardOf(page, 'hashi').locator('.daily-state')).toHaveCount(0);
});

test('the Back button leaves the daily puzzle for the player’s own one', async ({ page }) => {
  for (const slug of ['kakuro', 'nonogram', 'minesweeper', 'sea-battle-solitaire']) {
    await page.goto('about:blank');
    await page.goto(url('en', slug));
    await expect.poll(async () => (await state(page)).mode, slug).toBe('playing');
    expect((await state(page)).daily, slug).toBeNull();
    await page.evaluate(() => (location.hash = '#daily'));
    await expect.poll(async () => (await state(page)).daily, slug).not.toBeNull();
    await page.goBack();
    await expect.poll(async () => (await state(page)).daily, slug).toBeNull();
  }
});

test('a search on the daily page opens games the usual way', async ({ page }) => {
  await openHub(page);
  await page.getByRole('searchbox').fill('kakuro');
  await expect(page.locator('.cards a').first()).toHaveAttribute('href', '/webgames/kakuro');
  await expect(page.locator('.daily-progress')).toHaveCount(0);
});

for (const half of [0, 1]) {
  test(`@languages the daily page fits a small phone, half ${half + 1}`, async ({ page }) => {
    test.setTimeout(180_000);
    await solvedOn(page, SOLO, TODAY, 12);
    await page.setViewportSize({ width: 320, height: 640 });
    for (const lang of localeIds.filter((_, index) => index % 2 === half)) {
      await openHub(page, url(lang, 'category/daily'));
      expect(await page.locator('.daily-state.is-done').count(), lang).toBeGreaterThanOrEqual(8);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(wide, lang).toBe(false);
      const spills = await page
        .locator('.daily-state, .daily-progress')
        .evaluateAll((all) => all.filter((box) => box.scrollWidth > box.clientWidth + 1).length);
      expect(spills, lang).toBe(0);
    }
  });
}
