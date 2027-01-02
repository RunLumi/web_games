import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { localeIds, locales } from '../src/lib/i18n/locales.ts';
import { relatedLimit } from '../src/lib/model.ts';
import { MAX_DIFFICULTY_LEVEL } from '../src/apps/mental-math-sprint/rules.ts';
import dailyWordBankJson from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import { createGame as createHexGame, findWinningBlocks } from '../src/apps/hex-path-blocker/rules.ts';
import { createDailyGame, type WordBank } from '../src/apps/vietnamese-daily-word-guess/rules.ts';
import { encodePuzzleFragment } from '../src/apps/word-group-maker/link.ts';
import { createPuzzle as createWordPuzzle } from '../src/apps/word-group-maker/rules.ts';
import { createPuzzle as createBasin } from '../src/apps/sliding-block-puzzle/puzzle.ts';
import { reachOf } from '../src/apps/sliding-block-puzzle/rules.ts';

const root = '/webgames';
const localOrigin = `http://127.0.0.1:${process.env.WEBGAMES_E2E_PORT ?? '8787'}`;
const dailyWordBank = dailyWordBankJson as WordBank;
async function open(page: Page, path = '') {
  const result = await page.goto(root + path);
  expect(result?.status()).toBe(200);
  await expect(page.locator('h1').first()).toBeVisible();
  if ((await page.locator('astro-island').count()) > 0) {
    await page.locator('astro-island:not([ssr])').first().waitFor({ state: 'attached' });
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  }
}

async function expectNoHorizontalOverflow(page: Page, label: string) {
  const measurement = await page.evaluate(() => {
    const width = innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    if (scrollWidth <= width) return { width, scrollWidth, offenders: [] };

    const offenders = [...document.querySelectorAll('body *')]
      .map((element) => {
        const bounds = element.getBoundingClientRect();
        const className = typeof element.className === 'string' ? element.className.trim() : '';
        const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 48);
        return {
          name: element.tagName.toLowerCase() + (className ? `.${className.replace(/\s+/g, '.')}` : ''),
          text,
          right: Math.round(bounds.right),
        };
      })
      .filter((element) => element.right > width + 1)
      .slice(0, 8);
    return { width, scrollWidth, offenders };
  });

  expect(
    measurement.scrollWidth,
    `${label}: ${JSON.stringify(measurement.offenders)}`,
  ).toBeLessThanOrEqual(measurement.width);
}

test('Worker serves only scoped assets, redirects cleanly, and returns real 404s', async ({
  request,
}) => {
  const entry = await request.get(root);
  expect(entry.status()).toBe(200);
  expect(entry.headers()['referrer-policy']).toBe('no-referrer');
  expect(entry.headers()['cache-control']).toContain('no-transform');
  expect(entry.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(entry.headers()['content-security-policy']).toContain('https://*.google.com');
  const hashedFiles = (await entry.text()).match(/\/webgames\/_astro\/[\w.-]+\.(?:css|js)/g) ?? [];
  expect(hashedFiles.some((file) => file.endsWith('.css'))).toBe(true);
  expect(hashedFiles.some((file) => file.endsWith('.js'))).toBe(true);
  const hashedCache = 'public, max-age=3600, stale-while-revalidate=31536000';
  for (const file of new Set(hashedFiles)) {
    const asset = await request.get(file);
    expect(asset.status(), file).toBe(200);
    // Exact match: an inherited no-transform would stop Cloudflare from compressing the file.
    expect(asset.headers()['cache-control'], file).toBe(hashedCache);
    expect(asset.headers()['x-content-type-options'], file).toBe('nosniff');
  }
  // A file missing during a deploy gets the same rule, so it must never be cached for good.
  const missingFile = await request.get(root + '/_astro/missing.js');
  expect(missingFile.status()).toBe(404);
  expect(missingFile.headers()['cache-control']).toBe(hashedCache);
  expect((await request.get(root + '/')).url()).toMatch(/\/webgames$/);
  expect((await request.get(root + '/sitemap.xml')).headers()['content-type']).toContain('xml');
  expect((await request.get(root + '/sitemaps/en.xml')).status()).toBe(200);
  expect((await request.get(root + '/sitemaps/vi.xml')).status()).toBe(200);
  for (const picture of ['index', 'gomoku', 'vi/gomoku', 'ja/index']) {
    expect((await request.get(`${root}/og/${picture}.png`)).headers()['content-type'], picture).toBe(
      'image/png',
    );
  }
  const notices = await request.get(root + '/notices.txt');
  expect(notices.status()).toBe(200);
  const noticeText = await notices.text();
  expect(noticeText).toContain('Viet39K.txt');
  expect(noticeText).toContain('GNU GENERAL PUBLIC LICENSE');
  expect(noticeText.match(/Vietnamese Daily Word Guess data source and filtering notes/g)?.length).toBe(
    1,
  );
  for (const slug of ['image-compressor', 'json-to-csv', 'focus-timer', 'running-pace']) {
    expect((await request.get(root + '/' + slug)).status()).toBe(404);
  }
  const missing = await request.get(root + '/missing');
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain('noindex');
  expect((await request.get('/')).status()).toBe(404);
});

test('English and Vietnamese directories expose the current game wave', async ({ page }) => {
  await open(page);
  await expect(page.locator('meta[http-equiv="content-security-policy"]')).toHaveAttribute(
    'content',
    /https:\/\/www\.googletagmanager\.com/,
  );
  await expect(page.locator('meta[http-equiv="content-security-policy"]')).toHaveAttribute(
    'content',
    /connect-src 'self' https:\/\/\*\.google-analytics\.com https:\/\/\*\.google\.com/,
  );
  await expect(page.locator('h1')).toContainText('Quick browser games');
  await expect(page.locator('header [data-lang-picker], header [data-game-locale]')).toHaveCount(0);
  await expect(page.locator('footer [data-language-links] a')).toHaveCount(locales.length);
  await expect(page.locator('.card')).toHaveCount(43);
  await expect(page.locator('.card').nth(0)).toContainText('Dots and Boxes');
  await expect(page.locator('.card').nth(1)).toContainText('Mental Math Sprint');
  await expect(page.locator('.card').nth(2)).toContainText('Word Grouping Game');
  await expect(page.locator('.card').nth(3)).toContainText('Imposter word game');
  await expect(page.locator('.card').nth(4)).toContainText('Trap the Cat Hex Puzzle');
  await expect(page.locator('.card').nth(5)).toContainText('Vietnamese Daily Word Guess');
  await expect(page.locator('.card').nth(6)).toContainText('Gomoku Five in a Row');
  await expect(page.locator('.card').nth(7)).toContainText('Ultimate Tic-Tac-Toe');
  await expect(page.locator('.card').nth(8)).toContainText('Four in a Row');
  await expect(page.locator('.card').nth(9)).toContainText('Reversi');
  await expect(page.locator('.card').nth(10)).toContainText('Mancala');
  await expect(page.locator('.card').nth(11)).toContainText('Checkers');
  await expect(page.locator('.card').nth(12)).toContainText("Nine Men's Morris");
  await expect(page.locator('.card').nth(13)).toContainText('Sea Battle');
  await expect(page.locator('.card').nth(14)).toContainText('Schulte Table');
  await expect(page.locator('.card').nth(15)).toContainText('Backgammon');
  await expect(page.locator('.card').nth(16)).toContainText('Sea Battle Solitaire');
  await expect(page.locator('.card').nth(17)).toContainText('Sequence Memory');
  await expect(page.locator('.card').nth(18)).toContainText('Minesweeper');
  await expect(page.locator('.card').nth(19)).toContainText('Aim Trainer');
  await expect(page.locator('.card').nth(20)).toContainText('Perfect Circle');
  await expect(page.locator('.card').nth(22)).toContainText('Nonogram');
  await expect(page.locator('.card').nth(23)).toContainText('Hashi');
  await expect(page.locator('.landing-note')).toHaveCount(1);
  await expect(page.locator('.foot-badge').nth(2)).toHaveText(`${locales.length} language options`);
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await page.getByRole('searchbox').fill('no such game');
  await expect(page.locator('.empty')).toContainText('No matching games');
  await page.getByRole('searchbox').fill('dots and boxes');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.locator('header').getByRole('link', { name: 'Saved games' }).click();
  await expect(page.locator('.empty')).toContainText('No saved games yet');
  const footerLanguages = page.locator('footer [data-language-links]');
  await footerLanguages.locator('details summary').click();
  await footerLanguages.getByRole('link', { name: /Tiếng Việt/ }).click();
  await expect(page.locator('h1')).toContainText('Trò chơi nhanh');
  await expect(page.locator('.card')).toHaveCount(28);
  await expect(page.locator('.card').nth(0)).toContainText('Chấm và ô vuông');
  await expect(page.locator('.card').nth(1)).toContainText('Thử thách tính nhẩm');
  await expect(page.locator('.card').nth(2)).toContainText('Trò chơi ghép nhóm từ');
  await expect(page.locator('.card').nth(3)).toContainText('Ai là gián điệp');
  await expect(page.locator('.card').nth(4)).toContainText('Nhốt mèo');
  await expect(page.locator('.card').nth(5)).toContainText('Đoán từ tiếng Việt hằng ngày');
  await expect(page.locator('.card').nth(6)).toContainText('Cờ caro');
  await expect(page.locator('.card').nth(7)).toContainText('Tic Tac Toe');
  await expect(page.locator('.card').nth(8)).toContainText('Cờ 4 quân');
  await expect(page.locator('.card').nth(9)).toContainText('Cờ lật');
  await expect(page.locator('.card').nth(10)).toContainText('Mancala');
  await expect(page.locator('.card').nth(11)).toContainText('Cờ đam');
  await expect(page.locator('.landing-note')).toHaveCount(1);
  await expect(page.locator('.foot-badge').nth(2)).toHaveText(`${locales.length} lựa chọn ngôn ngữ`);
  // The link above opened a new page; the button works once its deferred script has run.
  await page.waitForLoadState('load');
  await page.locator('footer [data-privacy]').click();
  await expect(page.getByRole('dialog')).toContainText('Google Analytics');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('all locale directories and category hubs render full site UI at 320px', async ({ page }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  let activeLocale = '';
  page.on('pageerror', (error) => pageErrors.push(`${activeLocale}: ${error.message}`));
  await page.setViewportSize({ width: 320, height: 640 });

  for (const locale of locales) {
    activeLocale = locale.id;
    const prefix = locale.urlPrefix ? `/${locale.urlPrefix}` : '';
    await open(page, prefix);
    await expect(page.locator('.mast .identity span')).toBeHidden();
    await expect(page.locator('.landing-note')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', locale.code);
    await expect(page.locator('html')).toHaveAttribute('dir', locale.dir);
    await expect(page.locator('.card')).toHaveCount(locale.id === 'vi' ? 28 : 43);
    await expectNoHorizontalOverflow(page, `${locale.id} directory before footer expansion`);
    const languageLinks = page.locator('footer [data-language-links]');
    await expect(languageLinks.locator('a')).toHaveCount(locales.length);
    await languageLinks.locator('details summary').click();
    await expectNoHorizontalOverflow(page, `${locale.id} expanded footer language list`);

    await open(page, `${prefix}/category/two-player`);
    await expect(page.locator('html')).toHaveAttribute('lang', locale.code);
    await expect(page.locator('html')).toHaveAttribute('dir', locale.dir);
    await expect(page.locator('.card')).toHaveCount(locale.id === 'vi' ? 11 : 14);
    await expectNoHorizontalOverflow(page, `${locale.id} two-player category hub`);
  }

  expect(pageErrors).toEqual([]);
});

test('every game page links to other games at 320px', async ({ page, request }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['en', 'vi', 'ar', 'de']) {
    const prefix = lang === 'en' ? '' : `/${lang}`;
    const catalog: { slug: string }[] = await (await request.get(`${root}/catalog-${lang}.json`)).json();
    expect(catalog.length).toBeGreaterThan(1);
    for (const { slug } of catalog) {
      const label = `${prefix}/${slug}`;
      const others = catalog
        .filter((game) => game.slug !== slug)
        .map((game) => `${root}${prefix}/${game.slug}`);
      await open(page, label);
      const hrefs = await page
        .locator('.related a')
        .evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute('href') ?? ''));
      expect(new Set(hrefs).size, label).toBe(Math.min(relatedLimit, others.length));
      expect(others, label).toEqual(expect.arrayContaining(hrefs));
      await expectNoHorizontalOverflow(page, `${label} related games`);
    }
  }

  await open(page, '/dots-and-boxes');
  const next = page.locator('.related a').first();
  const href = await next.getAttribute('href');
  await next.click();
  await expect(page).toHaveURL(localOrigin + href);
  await expect(page.locator('h1')).toBeVisible();
});

test('landing analytics disclosure stays single and fits the reported desktop and phone sizes', async ({
  page,
}) => {
  for (const viewport of [
    { width: 1787, height: 406 },
    { width: 320, height: 640 },
  ]) {
    await page.setViewportSize(viewport);
    await open(page);
    await expect(page.locator('.landing-note')).toHaveCount(1);

    const visibleDisclosureCount = await page
      .locator('p')
      .evaluateAll(
        (paragraphs) =>
          paragraphs.filter(
            (paragraph) =>
              paragraph.getClientRects().length > 0 &&
              /Google Analytics/i.test(paragraph.textContent ?? ''),
          ).length,
      );
    expect(visibleDisclosureCount, `disclosure count at ${viewport.width}px`).toBe(1);

    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `document overflows at ${viewport.width}px`).toBeLessThanOrEqual(viewport.width);

    const noteBounds = await page.locator('.landing-note').evaluate((note) => {
      const bounds = note.getBoundingClientRect();
      return { left: bounds.left, right: bounds.right };
    });
    expect(noteBounds.left, `disclosure starts offscreen at ${viewport.width}px`).toBeGreaterThanOrEqual(
      0,
    );
    expect(noteBounds.right, `disclosure ends offscreen at ${viewport.width}px`).toBeLessThanOrEqual(
      viewport.width,
    );

    await page.locator('footer').scrollIntoViewIfNeeded();
    await expect(page.locator('footer')).toBeVisible();
  }
});

test('all game locales are indexed and inherited utility pages stay out', async ({ request }) => {
  test.setTimeout(180_000);
  const index = await (await request.get(root + '/sitemap.xml')).text();
  const english = await (await request.get(root + '/sitemaps/en.xml')).text();
  const vietnamese = await (await request.get(root + '/sitemaps/vi.xml')).text();
  expect(index).toContain('/webgames/sitemaps/en.xml');
  expect((index.match(/<sitemap>/g) ?? []).length).toBe(locales.length);
  expect(english).toContain('<loc>https://runlumi.app/webgames</loc>');
  expect(vietnamese).toContain('<loc>https://runlumi.app/webgames/vi</loc>');
  expect(english).toContain('/dots-and-boxes</loc>');
  expect(english).toContain('/mental-math-sprint</loc>');
  expect(english).toContain('/word-group-maker</loc>');
  expect(english).toContain('/secret-word-party</loc>');
  expect(english).toContain('/hex-path-blocker</loc>');
  expect(english).toContain('/vietnamese-daily-word-guess</loc>');
  expect(vietnamese).toContain('/dots-and-boxes</loc>');
  expect(vietnamese).toContain('/mental-math-sprint</loc>');
  expect(vietnamese).toContain('/word-group-maker</loc>');
  expect(vietnamese).toContain('/secret-word-party</loc>');
  expect(vietnamese).toContain('/hex-path-blocker</loc>');
  expect(vietnamese).toContain('/vietnamese-daily-word-guess</loc>');
  expect(english).toContain('/category/two-player</loc>');
  expect(english).toContain('/category/skill-tests</loc>');
  expect(english).not.toContain('image-compressor');
  expect(english).not.toContain('json-to-csv');
  const slugs = [
    'dots-and-boxes',
    'mental-math-sprint',
    'word-group-maker',
    'secret-word-party',
    'hex-path-blocker',
    'vietnamese-daily-word-guess',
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
    'mexican-train',
    'mobile-aim-trainer',
    'perfect-circle',
    'chinese-checkers',
  ];
  // The games of one language are asked for together: one by one, over 1,800 pages outlast the limit.
  for (const locale of localeIds.filter((id) => id !== 'en')) {
    await Promise.all(
      slugs.map(async (slug) => {
        const response = await request.get(root + '/' + locale + '/' + slug);
        const isMade =
          locale !== 'vi' ||
          ![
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
            'mexican-train',
          ].includes(slug);
        expect(response.status(), locale + '/' + slug).toBe(isMade ? 200 : 404);
      }),
    );
  }
});

test('Vietnamese daily word round restores locally, hides its answer, and runs full screen', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') pageErrors.push(message.text());
  });
  page.on('request', (request) => requests.push(`${request.method()} ${request.url()}`));
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/vietnamese-daily-word-guess');
  await expect(page.locator('.translation-status')).toHaveCount(0);
  await expect(page.locator('.vietnamese-word-source')).toContainText('Word-list source');
  const entryBottom = await page
    .locator('.daily-word-entry')
    .evaluate((entry) => entry.getBoundingClientRect().bottom);
  expect(entryBottom).toBeLessThanOrEqual(640);
  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  const fullScreenBox = await fullScreenButton.boundingBox();
  expect(fullScreenBox?.width).toBeGreaterThanOrEqual(44);
  expect(fullScreenBox?.height).toBeGreaterThanOrEqual(44);
  const initial = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(initial.mode).toBe('playing');
  expect(initial).not.toHaveProperty('answer');
  const answer = createDailyGame(initial.dateKey, dailyWordBank).answer;
  const miss = dailyWordBank.guesses.find((word) => word !== answer)!;
  await page.getByLabel('Enter a six-letter Vietnamese word').fill(miss);
  await page.getByRole('button', { name: 'Guess', exact: true }).click();
  let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.guesses).toHaveLength(1);
  expect(state).not.toHaveProperty('answer');
  await page.reload();
  await expect(page.locator('.daily-word-row').first()).toContainText(miss);
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.guesses).toHaveLength(1);
  expect(state).not.toHaveProperty('answer');
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');
  await page.getByLabel('Enter a six-letter Vietnamese word').fill(answer);
  await page.getByRole('button', { name: 'Guess', exact: true }).click();
  await expect(page.locator('.daily-word-result')).toContainText(answer);
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('won');
  expect(state.answer).toBe(answer);
  expect(requests.filter((request) => !request.startsWith('GET '))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  expect(pageErrors).toEqual([]);
});

test('Vietnamese word tiles and input stay left-to-right on RTL locale pages', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/ar/vietnamese-daily-word-guess');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.daily-word-board')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('.daily-word-entry input')).toHaveAttribute('dir', 'ltr');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('Vietnamese Daily Word Guess hydrates and fits fullscreen in all locales at 320px', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  let activeLocale = '';
  page.on('pageerror', (error) => pageErrors.push(`${activeLocale}: ${error.message}`));
  await page.addInitScript(() => {
    Date.prototype.toISOString = () => '2030-01-01T12:00:00.000Z';
  });
  await page.setViewportSize({ width: 320, height: 640 });
  for (const locale of locales) {
    activeLocale = locale.id;
    const prefix = locale.urlPrefix ? `/${locale.urlPrefix}` : '';
    await open(page, `${prefix}/vietnamese-daily-word-guess`);
    await page.waitForFunction(
      () => JSON.parse(window.render_game_to_text?.() ?? '{}').dateKey === '2030-01-01',
    );
    await expect(page.locator('.daily-word-date')).toContainText('2030-01-01');
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `${locale.id} overflows at 320px`).toBeLessThanOrEqual(320);
    const fullScreenButton = page.locator('[data-fullscreen-toggle]');
    await fullScreenButton.click();
    await expect(fullScreenButton, `${locale.id} fullscreen did not activate`).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const fullScreenWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(fullScreenWidth, `${locale.id} fullscreen overflows at 320px`).toBeLessThanOrEqual(320);
    await page.keyboard.press('Escape');
    await expect(fullScreenButton, `${locale.id} Escape did not exit fullscreen`).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  }
  expect(pageErrors).toEqual([]);
});

test('Dots and Boxes completes a full round and resets its local board', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await open(page, '/dots-and-boxes');
  await expect(page.locator('.translation-status')).toHaveCount(0);
  await expect(page.locator('.dots-grid button')).toHaveCount(24);
  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  const fullScreenBox = await fullScreenButton.boundingBox();
  expect(fullScreenBox?.width).toBeGreaterThanOrEqual(44);
  expect(fullScreenBox?.height).toBeGreaterThanOrEqual(44);
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate(
      () =>
        document.fullscreenElement === document.querySelector('.dots-game') ||
        document.querySelector('.dots-game')?.classList.contains('game-fullscreen-fallback'),
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');

  await page.getByRole('button', { name: 'One phone', exact: true }).click();
  const firstEdge = page.getByRole('button', { name: 'Draw horizontal edge 1, 1' });
  await firstEdge.click();
  await expect(firstEdge).toBeDisabled();
  const firstState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(firstState.moves).toEqual([0]);
  expect(firstState.turn).toBe('Player 2');

  const edges = page.locator('.dots-grid button');
  const count = await edges.count();
  for (let index = 0; index < count; index++) {
    const edge = edges.nth(index);
    if (await edge.isEnabled()) await edge.click();
  }
  await expect(page.locator('.dots-status')).toContainText('Wins:');
  const finalState = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(finalState.mode).toBe('won');
  expect(finalState.moves).toHaveLength(24);
  expect(finalState.scores[0] + finalState.scores[1]).toBe(9);
  await page.getByRole('button', { name: 'New game' }).click();
  const reset = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(reset.mode).toBe('playing');
  expect(reset.moves).toEqual([]);
  expect(errors).toEqual([]);
});

test('Mental Math Sprint runs a timed round without exposing the answer', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await open(page, '/mental-math-sprint');
  await expect(page.locator('.translation-status')).toHaveCount(0);
  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate(
      () =>
        document.fullscreenElement === document.querySelector('.mental-game') ||
        document.querySelector('.mental-game')?.classList.contains('game-fullscreen-fallback'),
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');
  await fullScreenButton.focus();
  await page.keyboard.press('Tab');
  const startButton = page.getByRole('button', { name: 'Start', exact: true });
  await expect(startButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.mental-answers button').first()).toBeFocused();
  let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('running');
  expect(state.timeLeftSeconds).toBe(60);
  expect(state.question.choices).toHaveLength(4);
  expect(state.question).not.toHaveProperty('answer');

  await page.keyboard.press('Enter');
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.question.index).toBe(1);
  expect(state.question).not.toHaveProperty('answer');
  await expect(page.locator('.mental-feedback-mark')).toBeVisible();
  await expect(page.locator('.mental-answers button').first()).toBeFocused();

  await page.evaluate(() => window.advanceTime?.(60_000));
  await expect(page.locator('.mental-finished')).toBeVisible();
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('finished');
  expect(state.timeLeftSeconds).toBe(0);
  await fullScreenButton.focus();
  await page.keyboard.press('Tab');
  const newGameButton = page.getByRole('button', { name: 'New game' });
  await expect(newGameButton).toBeFocused();
  await page.keyboard.press('Enter');
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('ready');
  expect(state.timeLeftSeconds).toBe(60);
  await expect(startButton).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.mental-answers button').first()).toBeFocused();
  expect(errors).toEqual([]);
});

test('Mental Math Sprint continues after the score reaches its maximum difficulty', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await open(page, '/mental-math-sprint');
  await page.getByRole('button', { name: 'Start', exact: true }).click();

  let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('running');
  for (let score = 1; score <= MAX_DIFFICULTY_LEVEL + 5; score++) {
    const question = state.question;
    const answer =
      question.operator === '+'
        ? question.a + question.b
        : question.operator === '−'
          ? question.a - question.b
          : question.operator === '×'
            ? question.a * question.b
            : question.a / question.b;
    const correctChoice = question.choices.indexOf(answer);
    expect(
      correctChoice,
      `question ${question.index} must expose its correct choice`,
    ).toBeGreaterThanOrEqual(0);
    await page.locator('.mental-answers button').nth(correctChoice).click();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.mode).toBe('running');
    expect(state.score).toBe(score);
    expect(state.question.index).toBe(score);
    expect(state.question).not.toHaveProperty('answer');
  }
  expect(errors).toEqual([]);
});

test('Mental Math Sprint start is visible on the first narrow phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/mental-math-sprint');
  const startButton = page.getByRole('button', { name: 'Start', exact: true });
  await expect(startButton).toBeVisible();
  const bottom = await startButton.evaluate((button) => button.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(640);
  await expect(page.locator('.notes')).toContainText('Answer addition');
});

test('Word Group Maker shares an answer-in-link puzzle and solves it in a fresh page', async ({
  page,
  browser,
}) => {
  const requests: string[] = [];
  const pageErrors: string[] = [];
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
  });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => requests.push(request.url()));
  await open(page, '/word-group-maker');
  await expect(page.locator('.translation-status')).toHaveCount(0);

  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');

  const groups = [
    { label: 'Animals', words: ['cat', 'dog', 'bird', 'fish'] },
    { label: 'Colors', words: ['red', 'blue', 'green', 'yellow'] },
    { label: 'Drinks', words: ['tea', 'coffee', 'water', 'juice'] },
    { label: 'Travel', words: ['train', 'bus', 'plane', 'boat'] },
  ];
  for (let index = 0; index < groups.length; index++) {
    const fieldset = page.locator('.word-group-input').nth(index);
    await fieldset.locator('input').fill(groups[index].label);
    await fieldset.locator('textarea').fill(groups[index].words.join('\n'));
  }
  await page.getByRole('button', { name: 'Create link', exact: true }).click();
  await expect(page.locator('.word-ready')).toBeVisible();
  const link = await page.locator('.word-share-url').inputValue();
  expect(new URL(link).hash).toMatch(/^#p=v1\./);
  await page.getByRole('button', { name: 'Share link', exact: true }).click();
  await expect(page.locator('.word-notice')).toContainText('Link ready to share');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  const recipientContext = await browser.newContext({ viewport: { width: 320, height: 640 } });
  try {
    const recipient = await recipientContext.newPage();
    recipient.on('pageerror', (error) => pageErrors.push(error.message));
    recipient.on('request', (request) => requests.push(request.url()));
    await recipient.goto(link);
    await expect(recipient.locator('.word-tile-grid')).toBeVisible();
    let state = JSON.parse(await recipient.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.mode).toBe('play');
    expect(state.wordCount).toBe(16);
    expect(state).not.toHaveProperty('answers');
    await expect(recipient.locator('body')).not.toContainText('Animals');

    for (let index = 0; index < groups.length; index++) {
      for (const word of groups[index].words) {
        await recipient.getByRole('button', { name: word, exact: true }).click();
      }
      await recipient.getByRole('button', { name: 'Check groups', exact: true }).click();
      state = JSON.parse(await recipient.evaluate(() => window.render_game_to_text?.() ?? '{}'));
      expect(state.solvedGroups).toBe(index + 1);
      if (index < groups.length - 1) expect(state).not.toHaveProperty('answers');
    }

    await expect(recipient.locator('.word-finish')).toBeVisible();
    state = JSON.parse(await recipient.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.status).toBe('won');
    expect(state.answers).toHaveLength(4);
    expect(
      requests.every((requestUrl) => !requestUrl.includes('#') && !requestUrl.includes('p=v1.')),
    ).toBe(true);
    expect(pageErrors).toEqual([]);
  } finally {
    await recipientContext.close();
  }
});

for (const path of ['/word-group-maker', '/tr/word-group-maker', '/ar/word-group-maker']) {
  test(`a ready word puzzle at ${path} can be played, shared and replaced`, async ({ page }) => {
    const requests: string[] = [];
    const pageErrors: string[] = [];
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('request', (request) => requests.push(request.url()));
    const state = async () =>
      JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, path);
    await page.locator('.word-play-ready').click();
    await expect(page.locator('.word-tile')).toHaveCount(16);
    const firstWords = (await state()).words.map(({ text }: { text: string }) => text);
    expect(await state()).not.toHaveProperty('answers');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

    const pack = JSON.parse(
      readFileSync(
        `src/apps/word-group-maker/word-packs/${path.split('/').length > 2 ? path.split('/')[1] : 'en'}.json`,
        'utf8',
      ),
    );
    const candidates = [...(pack.puzzles ?? []), pack.groups];
    const solution = candidates
      .map((groups: { words: string[] }[]) =>
        groups
          .map(({ words }) => words.filter((word) => firstWords.includes(word)))
          .filter((words) => words.length === 4),
      )
      .find((groups) => groups.length === 4)!;
    for (const words of solution) {
      for (const word of words) {
        await page.locator('.word-tile').getByText(word, { exact: true }).click();
      }
      await page.locator('.word-check').click();
    }
    expect((await state()).status).toBe('won');
    const actions = page.locator('.word-finish-actions button');
    await actions.nth(1).click();
    await expect(page.locator('.word-notice')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(link).hash).toMatch(/^#p=v1\./);

    await actions.nth(0).click();
    await expect(page.locator('.word-tile')).toHaveCount(16);
    expect((await state()).words.map(({ text }: { text: string }) => text)).not.toEqual(firstWords);
    await page.locator('.word-make-own').click();
    await expect(page.locator('.word-group-input')).toHaveCount(4);
    expect(requests.every((url) => !url.includes('p=v1.'))).toBe(true);

    await page.goto('about:blank');
    await page.goto(link);
    await expect(page.locator('.word-tile')).toHaveCount(16);
    expect((await state()).words.map(({ text }: { text: string }) => text)).toEqual(firstWords);
    expect(pageErrors).toEqual([]);
  });
}

test('ready puzzle words stay whole at 320px and a draft survives a ready puzzle', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/word-group-maker');
  await page.locator('.word-group-input input').first().fill('My group');
  for (let round = 0; round < 10; round++) {
    await page.locator('.word-play-ready').click();
    await expect(page.locator('.word-tile')).toHaveCount(16);
    const broken = await page.locator('.word-tile').evaluateAll((tiles) =>
      tiles
        .filter((tile) => {
          const range = document.createRange();
          range.selectNodeContents(tile);
          const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
          return !/[\s-]/.test(tile.textContent) && lines.size > 1;
        })
        .map((tile) => tile.textContent),
    );
    expect(broken).toEqual([]);
    await page.locator('.word-make-own').click();
    await expect(page.locator('.word-group-input input').first()).toHaveValue('My group');
  }
});

test('a word puzzle link pasted into the open page starts that puzzle, and Back leaves it', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const puzzle = (names: string[]) =>
    createWordPuzzle(
      7,
      names.map((name) => ({ label: `All ${name}`, words: [1, 2, 3, 4].map((n) => `${name}${n}`) })),
    );
  const first = encodePuzzleFragment(puzzle(['ant', 'bee', 'cat', 'dog']));
  const second = encodePuzzleFragment(puzzle(['elm', 'fir', 'oak', 'yew']));
  // Same page, new fragment: the browser does not load the page again.
  const paste = (fragment: string) =>
    page.evaluate((hash) => {
      window.location.hash = hash;
    }, fragment);
  const tile = (name: string) => page.locator('.word-tile').getByText(name, { exact: true });

  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/word-group-maker');
  await page.locator('.word-group-input input').first().fill('My group');
  await page.getByRole('button', { name: 'Create link', exact: true }).scrollIntoViewIfNeeded();
  await paste(first);
  await expect(page.locator('.word-tile')).toHaveCount(16);
  await expect(page.locator('.word-play-metrics')).toBeInViewport();

  for (const word of ['ant1', 'ant2', 'ant3', 'ant4']) await tile(word).click();
  await page.locator('.word-check').click();
  await expect(page.locator('.word-tile')).toHaveCount(12);
  // Another fragment of the page, such as a skip link, must not restart the puzzle.
  await paste('main');
  await page.goBack();
  await expect(page.locator('.word-tile')).toHaveCount(12);

  await paste(second);
  await expect(tile('elm1')).toBeVisible();
  await expect(page.locator('.word-tile')).toHaveCount(16);
  await expect(page.locator('.word-metric-groups strong')).toHaveText('0 / 4');

  // A damaged link says so and changes nothing else.
  await paste('p=v1.broken');
  await expect(page.locator('.word-notice')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.word-notice')).toHaveCount(0);

  await page.goBack();
  await expect(tile('bee1')).toBeVisible();
  await expect(page.locator('.word-tile')).toHaveCount(12);
  await page.goBack();
  await expect(page.locator('.word-group-input input').first()).toHaveValue('My group');
  await page.goForward();
  await expect(page.locator('.word-tile')).toHaveCount(12);
  await page.goBack();

  await page.locator('.word-play-ready').click();
  await expect(page.locator('.word-tile')).toHaveCount(16);
  const ready = await page.locator('.word-tile').allTextContents();
  await paste(second);
  await expect(tile('elm1')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.word-tile')).toHaveText(ready);
  expect(errors).toEqual([]);
});

test('the maker of a word puzzle can try the link in the same tab and go back to share it', async ({
  page,
}) => {
  await open(page, '/word-group-maker');
  for (const [index, name] of ['ant', 'bee', 'cat', 'dog'].entries()) {
    const group = page.locator('.word-group-input').nth(index);
    await group.locator('input').fill(`All ${name}`);
    await group.locator('textarea').fill([1, 2, 3, 4].map((n) => name + n).join('\n'));
  }
  await page.getByRole('button', { name: 'Create link', exact: true }).click();
  const link = await page.locator('.word-share-url').inputValue();
  await page.goto(link);
  await expect(page.locator('.word-tile')).toHaveCount(16);
  await page.goBack();
  await expect(page.locator('.word-share-url')).toHaveValue(link);
});

test('Word Group Maker first input is visible on a narrow phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/word-group-maker');
  const firstInput = page.locator('.word-group-input').first().locator('input');
  await expect(firstInput).toBeVisible();
  const bottom = await firstInput.evaluate((input) => input.getBoundingClientRect().bottom);
  expect(bottom).toBeLessThanOrEqual(640);
});

test('Trap the Cat blocks cells, moves the cat, and ends a round', async ({ page }) => {
  const requests: { url: string; method: string; postData: string | null }[] = [];
  const errors: string[] = [];
  page.on('request', (request) =>
    requests.push({ url: request.url(), method: request.method(), postData: request.postData() }),
  );
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/hex-path-blocker');
  await expect(page.locator('.translation-status')).toHaveCount(0);
  await expect(page.locator('.hex-cell')).toHaveCount(37);

  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');

  await expect(page.locator('.hex-cell.is-blocked')).toHaveCount(8);
  let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  const walls: number[] = state.blocked;
  expect(walls).toHaveLength(8);
  await expect(page.locator('.hex-cell.is-blocked').first()).toHaveCSS('opacity', '1');
  await expect(page.locator('.hex-cell.is-runner')).toHaveCSS('opacity', '1');
  await expect(page.locator('.hex-cell.is-runner')).toHaveAccessibleName('Cat 19');
  await expect(page.locator('.hex-cell.is-runner svg.tabler-icon-cat')).toBeVisible();
  const first = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((index) => !walls.includes(index))!;
  const firstCell = page.locator(`[data-cell-index="${first}"]`);
  const cellBox = await firstCell.boundingBox();
  expect(cellBox?.width).toBeGreaterThanOrEqual(44);
  expect(cellBox?.height).toBeGreaterThanOrEqual(44);
  expect((cellBox?.y ?? Number.POSITIVE_INFINITY) + (cellBox?.height ?? 0)).toBeLessThanOrEqual(640);
  await firstCell.focus();
  await page.keyboard.press('Enter');
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state).toMatchObject({ mode: 'playing', radius: 3, moves: 1 });
  expect(state.blocked).toEqual([...walls, first].sort((a, b) => a - b));
  expect(state.runner).not.toBe(Math.floor(state.cells.length / 2));
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  for (let move = 1; move < 37 && state.mode === 'playing'; move++) {
    const nextCell = state.cells.findIndex(
      (_cell: { q: number; r: number }, index: number) =>
        index !== state.runner && !state.blocked.includes(index),
    );
    expect(nextCell).toBeGreaterThanOrEqual(0);
    await page.locator(`[data-cell-index="${nextCell}"]`).click();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  }
  expect(['won', 'lost']).toContain(state.mode);
  await expect(page.locator('.hex-status')).toContainText(
    state.mode === 'won' ? 'You trapped the cat' : 'The cat escaped',
  );
  await page.getByRole('button', { name: 'New game' }).click();
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state).toMatchObject({ mode: 'playing', moves: 0 });
  expect(state.blocked).toHaveLength(8);
  expect(requests.every((request) => request.method === 'GET' && request.postData === null)).toBe(true);
  expect(errors).toEqual([]);
});

test('Trap the Cat can be won in the browser, round after round', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/hex-path-blocker');
  for (let round = 0; round < 3; round++) {
    // The walls appear when the round is ready to play.
    await expect(page.locator('.hex-cell.is-blocked')).toHaveCount(8);
    const { seed, blocked } = JSON.parse(
      await page.evaluate(() => window.render_game_to_text?.() ?? '{}'),
    );
    const start = createHexGame(seed);
    expect(blocked).toEqual(start.blocked);
    for (const cell of findWinningBlocks(start)!) {
      await page.locator(`[data-cell-index="${cell}"]`).click();
    }
    await expect(page.locator('.hex-status')).toContainText('You trapped the cat');
    await page.getByRole('button', { name: 'New game' }).click();
  }
  expect(errors).toEqual([]);
});

test('Secret Word Party keeps each word private until its player reveals it', async ({ page }) => {
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await open(page, '/secret-word-party');
  await expect(page.locator('.translation-status')).toHaveCount(0);

  const fullScreenButton = page.getByRole('button', { name: 'Full screen' });
  await fullScreenButton.click();
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(fullScreenButton).toHaveAttribute('aria-pressed', 'false');

  const startButton = page.getByRole('button', { name: 'Start', exact: true });
  await expect(startButton).toBeVisible();
  const startBottom = await startButton.evaluate((button) => button.getBoundingClientRect().bottom);
  expect(startBottom).toBeLessThanOrEqual(640);
  await page.getByRole('button', { name: 'Player −' }).click();
  await startButton.click();

  let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state).toMatchObject({ mode: 'handoff', playerCount: 3, currentPlayerNumber: 1 });
  expect(state).not.toHaveProperty('privateWord');
  expect(state).not.toHaveProperty('cards');
  await expect(page.locator('.secret-private-card')).toHaveCount(0);

  for (let playerNumber = 1; playerNumber <= 3; playerNumber++) {
    await page.getByRole('button', { name: 'Tap to reveal your word' }).click();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ mode: 'private', currentPlayerNumber: playerNumber });
    expect(typeof state.privateWord).toBe('string');
    expect(state.privateWord.length).toBeGreaterThan(0);
    expect(state).not.toHaveProperty('cards');
    const currentWord = state.privateWord as string;
    expect(await page.locator('.secret-game').innerText()).toContain(currentWord);

    if (playerNumber === 1) {
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await expect(page.locator('.secret-private-card')).toHaveCount(0);
      state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
      expect(state).toMatchObject({ mode: 'handoff', currentPlayerNumber: 1 });
      expect(state).not.toHaveProperty('privateWord');
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
      });
      await page.getByRole('button', { name: 'Tap to reveal your word' }).click();
      state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
      expect(state.privateWord).toBe(currentWord);
    }

    await page.getByRole('button', { name: 'Hide and pass' }).click();
    await expect(page.locator('.secret-private-card')).toHaveCount(0);
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).not.toHaveProperty('privateWord');
    expect(state).not.toHaveProperty('cards');
    if (playerNumber < 3) {
      expect(state).toMatchObject({ mode: 'handoff', currentPlayerNumber: playerNumber + 1 });
      expect(await page.locator('.secret-game').innerText()).not.toContain(currentWord);
    } else {
      expect(state).toMatchObject({ mode: 'discussion', currentPlayerNumber: null });
      expect(await page.locator('.secret-game').innerText()).not.toContain(currentWord);
    }
  }

  await page.getByRole('button', { name: 'Reveal the roles' }).click();
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('revealed');
  expect(state.cards).toHaveLength(3);
  expect(state.cards.filter((card: { role: string }) => card.role === 'undercover')).toHaveLength(1);
  expect(new Set(state.cards.map((card: { word: string }) => card.word)).size).toBe(2);
  await expect(page.locator('.secret-result-card')).toHaveCount(3);
  await page.getByRole('button', { name: 'New round' }).click();
  state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.mode).toBe('setup');
  expect(
    requests.every((url) => !url.includes('#') && !/\?(?:.*(?:privateWord|cards)=)/.test(url)),
  ).toBe(true);
  expect(errors).toEqual([]);
});

for (const { path, pairCount } of [
  { path: '/eu/secret-word-party', pairCount: 4 },
  { path: '/de/secret-word-party', pairCount: 24 },
  { path: '/ta/secret-word-party', pairCount: 24 },
]) {
  test(`Secret Word Party plays all ${pairCount} pairs of ${path} before one returns`, async ({
    page,
  }) => {
    // The large pack plays 25 full rounds, which needs more than the default time on a slow runner.
    test.slow();
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, path);
    await page.locator('.secret-player-count button').first().click();
    const played: string[] = [];
    for (let round = 0; round <= pairCount; round++) {
      await page.locator('.secret-setup .secret-primary').click();
      for (let player = 0; player < 3; player++) {
        await page.locator('.secret-handoff button').click();
        const word = page.locator('.secret-private-card strong');
        expect(
          await word.evaluate((element) => {
            const { left, right } = element.getBoundingClientRect();
            return left >= 0 && right <= innerWidth && element.scrollWidth <= element.clientWidth + 1;
          }),
        ).toBe(true);
        // A word breaks only at a space, never in the middle.
        expect(
          await word.evaluate((element) => {
            const range = document.createRange();
            range.selectNodeContents(element);
            const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
            return lines.size - (element.textContent ?? '').split(/[\s-]+/).length;
          }),
          await word.innerText(),
        ).toBeLessThanOrEqual(0);
        await page.locator('.secret-handoff button').click();
      }
      await page.locator('.secret-discussion .secret-primary').click();
      const words = await page.locator('.secret-result-card b').allInnerTexts();
      expect(new Set(words).size).toBe(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      played.push([...new Set(words)].sort().join(' / '));
      await page.locator('.secret-results .secret-secondary').click();
    }
    expect(new Set(played.slice(0, pairCount)).size).toBe(pairCount);
    expect(played[pairCount]).not.toBe(played[pairCount - 1]);
  });
}

for (const path of ['/secret-word-party', '/ar/secret-word-party', '/ta/secret-word-party']) {
  test(`the imposter is told on ${path} in hint and no-word rounds only`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, path);
    await page.locator('.secret-player-count button').first().click();
    const modes = page.locator('.secret-modes button');
    await expect(modes).toHaveCount(3);
    await expect(modes.first()).toHaveAttribute('aria-pressed', 'true');
    for (const [index, mode] of ['similar', 'hint', 'none'].entries()) {
      await modes.nth(index).click();
      await expect(modes.nth(index)).toHaveAttribute('aria-pressed', 'true');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      expect(
        await modes.evaluateAll((buttons) => buttons.every((b) => b.scrollWidth <= b.clientWidth + 1)),
      ).toBe(true);
      const start = page.locator('.secret-setup .secret-primary');
      expect((await modes.nth(index).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await start.click();
      let told = 0;
      let hint = '';
      for (let player = 0; player < 3; player++) {
        await page.locator('.secret-handoff button').click();
        const card = page.locator('.secret-told');
        if (await card.count()) {
          told++;
          await expect(card.locator('b')).toHaveCount(mode === 'hint' ? 1 : 0);
          if (mode === 'hint') hint = await card.locator('b').innerText();
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
        await page.locator('.secret-handoff button').click();
      }
      expect(told, mode).toBe(mode === 'similar' ? 0 : 1);
      await page.locator('.secret-discussion .secret-primary').click();
      await expect(page.locator('.secret-undercover')).toHaveCount(1);
      await expect(page.locator('.secret-result-card b')).toHaveCount(mode === 'none' ? 2 : 3);
      const others = page.locator('.secret-result-card:not(.secret-undercover) b');
      expect(new Set(await others.allInnerTexts()).size).toBe(1);
      if (mode === 'hint') {
        expect(await others.first().innerText()).not.toBe(hint);
        await expect(page.locator('.secret-undercover b')).toContainText(hint);
      }
      await page.locator('.secret-results .secret-secondary').click();
      // The choice stays for the next round.
      await expect(modes.nth(index)).toHaveAttribute('aria-pressed', 'true');
    }
  });
}

test('Secret Word Party deals to twelve players and no more', async ({ page }) => {
  await open(page, '/secret-word-party');
  const plus = page.locator('.secret-player-count button').last();
  for (let count = 4; count < 12; count++) await plus.click();
  await expect(plus).toBeDisabled();
  await page.locator('.secret-setup .secret-primary').click();
  for (let step = 0; step < 24; step++) await page.locator('.secret-handoff button').click();
  await page.locator('.secret-discussion .secret-primary').click();
  await expect(page.locator('.secret-result-card')).toHaveCount(12);
});

test('Secret Word Party still plays when the extra word pack cannot be downloaded', async ({ page }) => {
  let blockedPacks = 0;
  await page.route('**/*.js', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    if (body.includes('Schmetterling')) {
      blockedPacks++;
      await route.abort();
    } else {
      await route.fulfill({ response, body });
    }
  });
  await open(page, '/de/secret-word-party');
  await page.locator('.secret-setup .secret-primary').click();
  await page.locator('.secret-handoff button').click();
  const basePairs = ['Katze', 'Hund', 'Tee', 'Kaffee', 'Bus', 'Zug', 'Mond', 'Sonne'];
  expect(basePairs).toContain(await page.locator('.secret-private-card strong').innerText());
  expect(blockedPacks).toBe(1);
  await expect(page.locator('.secret-error')).toHaveCount(0);
});

test('Secret Word Party has no horizontal overflow across phone, tablet and desktop widths', async ({
  page,
}) => {
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, '/secret-word-party');
    await page.getByRole('button', { name: 'Start', exact: true }).click();
    await expect(page.locator('.pass-handoff')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow, `secret word party overflows at ${width}px`).toBe(false);
  }
});

test('game locale switching preserves the game route and supports RTL', async ({ page }) => {
  await open(page, '/dots-and-boxes');
  await expect(page.locator('header [data-lang-picker], header [data-game-locale]')).toHaveCount(0);
  await expect(page.locator('footer [data-language-links] a')).toHaveCount(locales.length);
  await page
    .locator('footer [data-language-links]')
    .getByRole('link', { name: /日本語/ })
    .click();
  await expect(page).toHaveURL(/\/webgames\/ja\/dots-and-boxes$/);
  await expect(page.locator('h1')).toContainText('点と箱');

  await expect(page.locator('.translation-status')).toBeVisible();

  await open(page, '/ar/dots-and-boxes');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.translation-status')).toBeVisible();
  await expect(page.getByRole('button', { name: /ارسم ضلعًا أفقيًا/ }).first()).toBeEnabled();
  await page
    .getByRole('button', { name: /ارسم ضلعًا أفقيًا/ })
    .first()
    .click();
  const state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
  expect(state.moves[0]).toBe(0);
});

for (const width of [320, 375, 768, 1440])
  test('landing layout and hydration at ' + width + 'px in both languages', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('request', (request) => {
      if (!request.url().startsWith(`${localOrigin}${root}`) && !/^(blob:|data:)/.test(request.url()))
        errors.push(request.url());
    });
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      '',
      '/vi',
      '/dots-and-boxes',
      '/mental-math-sprint',
      '/word-group-maker',
      '/secret-word-party',
      '/hex-path-blocker',
      '/vietnamese-daily-word-guess',
    ]) {
      await open(page, path);
      await page.evaluate(() => document.fonts.ready);
      if (width === 320 && path === '') {
        const moreLanguages = page.locator('footer .foot-more-langs');
        await moreLanguages.locator('summary').click();
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
        await moreLanguages.locator('summary').click();
      }
      if (path === '/mental-math-sprint') {
        await page.getByRole('button', { name: 'Start', exact: true }).click();
        await expect(page.locator('.mental-question')).toBeVisible();
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow, path + ' overflows at ' + width + 'px').toBe(false);
    }
    expect(errors).toEqual([]);
  });

for (const slug of [
  'dots-and-boxes',
  'mental-math-sprint',
  'word-group-maker',
  'secret-word-party',
  'hex-path-blocker',
  'vietnamese-daily-word-guess',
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
  'word-search',
  'crossword-maker',
  'friend-quiz',
  'word-guess-maker',
  'dominoes',
  'mexican-train',
  'mobile-aim-trainer',
  'perfect-circle',
  'chinese-checkers',
]) {
  test(`${slug} fits fullscreen at phone, tablet and desktop widths`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    for (const width of [320, 375, 768, 1440]) {
      const height = width <= 375 ? 640 : 900;
      await page.setViewportSize({ width, height });
      await open(page, `/${slug}`);
      const fullScreenButton = page.locator('[data-fullscreen-toggle]');
      const target = await fullScreenButton.boundingBox();
      expect(target?.width, `${width}px fullscreen target is narrow`).toBeGreaterThanOrEqual(44);
      expect(target?.height, `${width}px fullscreen target is short`).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${width}px normal layout overflows`,
      ).toBeLessThanOrEqual(width);

      await fullScreenButton.click();
      await expect(fullScreenButton, `${width}px fullscreen did not activate`).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${width}px fullscreen layout overflows`,
      ).toBeLessThanOrEqual(width);

      await page.keyboard.press('Escape');
      await expect(fullScreenButton, `${width}px Escape did not exit fullscreen`).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${width}px layout overflows after Escape`,
      ).toBeLessThanOrEqual(width);
    }
    expect(errors).toEqual([]);
  });
}

test('all thirty-eight games accept phone touch input', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: localOrigin,
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  try {
    await open(page, '/dots-and-boxes');
    await page.locator('.dots-grid button').first().tap();
    let state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(0);

    await open(page, '/mental-math-sprint');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.locator('.mental-answers button').first().tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.question.index).toBe(1);

    await open(page, '/word-group-maker');
    const groups = [
      { label: 'Animals', words: ['cat', 'dog', 'bird', 'fish'] },
      { label: 'Colors', words: ['red', 'blue', 'green', 'yellow'] },
      { label: 'Drinks', words: ['tea', 'coffee', 'water', 'juice'] },
      { label: 'Travel', words: ['train', 'bus', 'plane', 'boat'] },
    ];
    for (let index = 0; index < groups.length; index++) {
      const fieldset = page.locator('.word-group-input').nth(index);
      await fieldset.locator('input').fill(groups[index].label);
      await fieldset.locator('textarea').fill(groups[index].words.join('\n'));
    }
    await page.getByRole('button', { name: 'Create link', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.mode).toBe('ready');

    await open(page, '/secret-word-party');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.getByRole('button', { name: 'Tap to reveal your word' }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.mode).toBe('private');

    await open(page, '/hex-path-blocker');
    await expect(page.locator('.hex-cell.is-blocked')).toHaveCount(8);
    await page.locator('.hex-cell:enabled').first().tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves).toBe(1);

    await open(page, '/vietnamese-daily-word-guess');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const answer = createDailyGame(state.dateKey, dailyWordBank).answer;
    const miss = dailyWordBank.guesses.find((word) => word !== answer)!;
    await page.getByLabel('Enter a six-letter Vietnamese word').fill(miss);
    await page.getByRole('button', { name: 'Guess', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.guesses).toHaveLength(1);

    await open(page, '/gomoku');
    await page.locator('[data-cell="112"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ aim: 112, moves: [] });
    await page.getByRole('button', { name: 'Place', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(112);

    await open(page, '/ultimate-tic-tac-toe');
    await page.locator('[data-cell="40"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ aim: 40, moves: [] });
    await page.getByRole('button', { name: 'Place', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(40);

    await open(page, '/four-in-a-row');
    await page.locator('[data-column="3"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(3);

    await open(page, '/reversi');
    await page.locator('[data-cell="19"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(19);

    await open(page, '/mancala');
    await page.locator('[data-cell="2"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(2);

    await open(page, '/checkers');
    await page.locator('[data-cell="40"]').tap();
    await page.locator('[data-cell="33"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(40 * 64 + 33);

    await open(page, '/nine-mens-morris');
    await page.locator('[data-cell="9"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(9);

    await open(page, '/sea-battle');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.locator('[data-cell="55"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.shots[0]).toBe(1);

    await open(page, '/schulte-table');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    await page.locator(`[data-square="${state.steps.indexOf(0)}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ found: 1, misses: 0 });

    await open(page, '/backgammon');
    await page.getByRole('button', { name: 'One phone', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const from = Math.floor(state.steps[0] / 10);
    await page.locator(`[data-place="${state.turn === 1 ? from : 25 - from}"]`).tap();
    // A checker with one way to go has moved already.
    const target = page.locator('.backgammon-board .is-target').first();
    if (await target.count()) await target.tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves.length).toBeGreaterThan(0);

    await open(page, '/sea-battle-solitaire');
    const before = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const open0 = before.marks.indexOf('0');
    await page.locator(`[data-square="${open0}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[open0]).toBe('2');

    await open(page, '/sequence-memory');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.evaluate(() => window.advanceTime?.(5_000));
    await expect(page.locator('[data-pane="0"]')).toHaveAttribute('aria-disabled', 'false');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    await page.locator(`[data-pane="${state.steps[0]}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ mode: 'watching', score: 1 });

    await open(page, '/nonogram');
    await page.getByRole('button', { name: 'Cross', exact: true }).tap();
    await page.locator('[data-square="7"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[7]).toBe('2');

    await open(page, '/hashi');
    await page.locator('[data-island="0"]').tap();
    await page.locator('[data-island="1"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.bridges[0]).toBe('1');

    await open(page, '/kakuro');
    await page.locator('[data-cell="0"]').tap();
    await page.locator('[data-key="7"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[0]).toBe('7');

    await open(page, '/code-breaker');
    await page.locator('[data-key="3"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks).toBe('.3---');

    await open(page, '/star-battle');
    await page.locator('[data-cell="0"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks).toBe('1'.padEnd(36, '0'));

    await open(page, '/futoshiki');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const water = state.marks.indexOf('0');
    await page.locator(`[data-cell="${water}"]`).tap();
    await page.locator('[data-key="3"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[water]).toBe('3');

    await open(page, '/binary-puzzle');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const blank = state.marks.indexOf('.');
    await page.locator(`[data-cell="${blank}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[blank]).toBe('0');

    await open(page, '/killer-sudoku');
    await page.locator('[data-cell="0"]').tap();
    await page.locator('[data-key="5"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[0]).toBe('5');

    await open(page, '/jigsaw-sudoku');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const gap = state.marks.indexOf('0');
    await page.locator(`[data-cell="${gap}"]`).tap();
    await page.locator('[data-key="5"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks[gap]).toBe('5');

    await open(page, '/tents-and-trees');
    const pitch = page.locator('.camp-cell:not(.is-tree, .is-grass)').first();
    await pitch.tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks).toContain('2');

    await open(page, '/sliding-puzzle');
    await page.locator('.plate.is-free').first().tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves).toBeGreaterThan(0);

    await open(page, '/sliding-block-puzzle');
    // A boat that has room, as the rules see it.
    const basin = createBasin(0, 0);
    const free = basin.boats.findIndex((_, boat) => {
      const [first, last] = reachOf(basin.boats, basin.start, boat);
      return first < last;
    });
    await page.locator(`[data-boat="${free}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves).toBe(1);

    await open(page, '/snakes-and-ladders');
    await page.locator('.climb-throw').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.throws[0]).toBe(1);

    await open(page, '/number-path');
    for (const at of [0, 1]) await page.locator(`[data-cell="${at}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.reached).toBe(2);

    await open(page, '/word-search');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    for (const at of state.words[0].line) await page.locator(`[data-cell="${at}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks).toBe(`0.${state.words[0].line.join('.')}`);

    await open(page, '/crossword-maker');
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const [crossed] = state.words;
    await page.locator(`[data-cell="${crossed.cells[0]}"]`).tap();
    await page.locator(`[data-key="${crossed.letters[0]}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.marks.split(' ')[crossed.cells[0]]).toBe(crossed.letters[0]);

    await open(page, '/minesweeper');
    await page.getByRole('button', { name: 'Flag', exact: true }).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    const closed = state.squares.indexOf('0');
    await page.locator(`[data-square="${closed}"]`).tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.squares[closed]).toBe('2');

    await open(page, '/mobile-aim-trainer');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.locator('[data-target]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ mode: 'running', targetIndex: 1, hits: 1, misses: 0 });

    await open(page, '/perfect-circle');
    await page.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.locator('.circle-pad').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state).toMatchObject({ mode: 'playing', attempts: 0 });

    await open(page, '/chinese-checkers');
    await page.locator('[data-cell="115"]').tap();
    await page.locator('[data-cell="102"]').tap();
    state = JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
    expect(state.moves[0]).toBe(115 * 128 + 102);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
