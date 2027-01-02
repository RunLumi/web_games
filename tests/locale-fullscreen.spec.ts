import { test, expect, type Page } from '@playwright/test';
import { localesOf } from './game-locales.ts';

const root = '/webgames';

async function open(page: Page, path = '') {
  const result = await page.goto(root + path);
  expect(result?.status()).toBe(200);
  await expect(page.locator('h1').first()).toBeVisible();
  if ((await page.locator('astro-island').count()) > 0) {
    await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached' });
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  }
}

// Every game in every language takes almost half the time of the whole browser suite. The tag lets
// CI give these tests machines of their own, and all others run without them.
for (const slug of [
  'dots-and-boxes',
  'mental-math-sprint',
  'word-group-maker',
  'secret-word-party',
  'hex-path-blocker',
  'gomoku',
  'ultimate-tic-tac-toe',
  'four-in-a-row',
  'reversi',
  'mancala',
  'checkers',
  'nine-mens-morris',
  'sea-battle',
  'schulte-table',
  'backgammon',
  'sea-battle-solitaire',
  'sequence-memory',
  'minesweeper',
  'nonogram',
  'hashi',
  'kakuro',
  'code-breaker',
  'star-battle',
  'futoshiki',
  'binary-puzzle',
  'killer-sudoku',
  'jigsaw-sudoku',
  'number-path',
  'tents-and-trees',
  'sliding-puzzle',
  'sliding-block-puzzle',
  'snakes-and-ladders',
  'bingo',
  'word-search',
  'crossword-maker',
  'friend-quiz',
  'word-guess-maker',
  'dominoes',
  'mobile-aim-trainer',
  'perfect-circle',
  'chinese-checkers',
]) {
  // Two halves, so that a slow machine has time for every language.
  for (const half of [0, 1]) {
    test(
      `${slug} fits and exits fullscreen on all locale pages at 320px, part ${half + 1}`,
      { tag: '@languages' },
      async ({ page }) => {
        test.setTimeout(180_000);
        const pageErrors: string[] = [];
        let activeLocale = '';
        page.on('pageerror', (error) => pageErrors.push(`${activeLocale}: ${error.message}`));
        page.on('console', (message) => {
          if (message.type() === 'error') pageErrors.push(`${activeLocale}: ${message.text()}`);
        });
        await page.setViewportSize({ width: 320, height: 640 });
        for (const locale of localesOf(slug).filter((_, index) => index % 2 === half)) {
          activeLocale = locale.id;
          const prefix = locale.urlPrefix ? `/${locale.urlPrefix}` : '';
          await open(page, `${prefix}/${slug}`);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            `${locale.id} normal layout overflows at 320px`,
          ).toBeLessThanOrEqual(320);
          const fullScreenButton = page.locator('[data-fullscreen-toggle]');
          const box = await fullScreenButton.boundingBox();
          expect(box?.width, `${locale.id} fullscreen target is narrow`).toBeGreaterThanOrEqual(44);
          expect(box?.height, `${locale.id} fullscreen target is short`).toBeGreaterThanOrEqual(44);
          await fullScreenButton.click();
          await expect(fullScreenButton, `${locale.id} fullscreen did not activate`).toHaveAttribute(
            'aria-pressed',
            'true',
          );
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
            `${locale.id} fullscreen layout overflows at 320px`,
          ).toBeLessThanOrEqual(320);
          await page.keyboard.press('Escape');
          await expect(fullScreenButton, `${locale.id} Escape did not exit fullscreen`).toHaveAttribute(
            'aria-pressed',
            'false',
          );
        }
        expect(pageErrors).toEqual([]);
      },
    );
  }
}
