import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import dailyWordBankJson from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import { createDailyGame, type WordBank } from '../src/apps/vietnamese-daily-word-guess/rules.ts';
import { playBackgammon } from './backgammon-play.ts';
import { pictures } from '../src/apps/crossword-maker/pictures.ts';
import readyWords from '../src/apps/crossword-maker/words/en.json' with { type: 'json' };
import { dailyWord } from '../src/apps/word-guess-maker/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const dailyWordBank = dailyWordBankJson as WordBank;

async function open(page: Page, path: string) {
  expect((await page.goto('/webgames' + path))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const gameState = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** X wins the boards on the falling diagonal. */
const ULTIMATE_WIN = [80, 72, 4, 36, 5, 49, 42, 58, 43, 63, 3, 35, 79, 67, 44, 76, 78];

/** A nine men's morris game in which the last move, 12 to 11, shuts the dark pieces in. */
const MORRIS_WIN = [9, 15, 12, 10, 17, 8, 14, 1, 13, 1, 1, 23, 0, 2, 7, 6, 5, 3, 4, 12, 11];

/** A short American checkers game. Each move is from-square × 64 + to-square. */
const CHECKERS_WIN = [
  2851, 1114, 2257, 538, 2721, 657, 2981, 1244, 2131, 794, 2387, 332, 1221, 1502, 343, 1509, 1697, 2586,
  1672, 1374, 2391, 462, 1477, 74, 3178, 204, 339, 1217,
];

/** Plays one round to its end. The replay button is absent where the next round is tomorrow. */
const rounds: { slug: string; finish: (page: Page) => Promise<void>; replay?: string }[] = [
  {
    slug: 'dots-and-boxes',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const edge of await page.locator('.dots-grid button').all()) await edge.click();
    },
  },
  {
    slug: 'gomoku',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const cell of [0, 210, 1, 212, 2, 214, 3, 216, 4]) {
        await page.locator(`[data-cell="${cell}"]`).click();
      }
    },
  },
  {
    slug: 'ultimate-tic-tac-toe',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const cell of ULTIMATE_WIN) await page.locator(`[data-cell="${cell}"]`).click();
    },
  },
  {
    slug: 'four-in-a-row',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const column of [3, 0, 3, 0, 3, 0, 3])
        await page.locator(`[data-column="${column}"]`).click();
    },
  },
  {
    slug: 'reversi',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const cell of [44, 29, 20, 45, 38, 43, 52, 37, 34])
        await page.locator(`[data-cell="${cell}"]`).click();
    },
  },
  {
    slug: 'mancala',
    replay: 'New game',
    finish: async (page) => {
      // Without motion a move is final at once; otherwise the next click only skips the picture.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await press(page, 'One phone');
      for (const pit of [2, 5, 8, 9, 0, 10, 0, 11, 0, 12])
        await page.locator(`[data-cell="${pit}"]`).click();
    },
  },
  {
    slug: 'checkers',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const step of CHECKERS_WIN) {
        await page.locator(`[data-cell="${Math.floor(step / 64)}"]`).click();
        await page.locator(`[data-cell="${step % 64}"]`).click();
      }
    },
  },
  {
    slug: 'nine-mens-morris',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'One phone');
      for (const cell of MORRIS_WIN) await page.locator(`[data-cell="${cell}"]`).click();
    },
  },
  {
    slug: 'sea-battle',
    replay: 'New game',
    finish: async (page) => {
      // On the small board a hit shoots again, so knowing the fleet ends the game in one turn.
      await page.getByRole('combobox').selectOption('small');
      await press(page, 'One phone');
      await press(page, 'Start');
      await press(page, 'Show my ships');
      const { ships } = await gameState(page);
      await press(page, 'Start');
      await press(page, 'Show my ships');
      for (const cell of ships.flat()) await page.locator(`[data-cell="${cell}"]`).click();
    },
  },
  {
    slug: 'schulte-table',
    replay: 'New game',
    finish: async (page) => {
      await press(page, '3×3');
      await press(page, 'Start');
      const { steps } = await gameState(page);
      for (let step = 0; step < steps.length; step++) {
        await page.locator(`[data-square="${steps.indexOf(step)}"]`).click();
      }
    },
  },
  {
    slug: 'backgammon',
    replay: 'New game',
    finish: async (page) => {
      await page.getByRole('combobox', { name: 'Rules' }).selectOption('quick');
      await press(page, 'One phone');
      await playBackgammon(page);
    },
  },
  {
    slug: 'sea-battle-solitaire',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.fleet-button.is-main').click();
      }
    },
  },
  {
    slug: 'nonogram',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.tile-bar .is-main').click();
      }
    },
  },
  {
    slug: 'hashi',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.lake-bar .is-main').click();
      }
    },
  },
  {
    slug: 'kakuro',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.cab-bar .is-main').click();
      }
    },
  },
  {
    slug: 'futoshiki',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.stone-bar .is-main').click();
      }
    },
  },
  {
    slug: 'binary-puzzle',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.punch-bar .is-main').click();
      }
    },
  },
  {
    slug: 'killer-sudoku',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.sheet-bar .is-main').click();
      }
    },
  },
  {
    slug: 'jigsaw-sudoku',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.shore-bar .is-main').click();
      }
    },
  },
  {
    slug: 'word-search',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.seek-side .is-main').click();
      }
    },
  },
  {
    slug: 'crossword-maker',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.pool-round .is-main').click();
      }
    },
  },
  {
    slug: 'tents-and-trees',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.camp-bar .is-main').click();
      }
    },
  },
  {
    slug: 'sliding-puzzle',
    replay: 'New puzzle',
    finish: async (page) => {
      // Without motion a hint moves its tiles at once.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.plate-bar .is-main').click();
      }
    },
  },
  {
    slug: 'sliding-block-puzzle',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.lock-bar .is-main').click();
      }
    },
  },
  {
    slug: 'snakes-and-ladders',
    replay: 'New game',
    finish: async (page) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('[data-size-choice="6"]').click();
      await page.locator('[data-seat-choice="1"]').click();
      while ((await gameState(page)).mode === 'playing') await page.locator('.climb-throw').click();
    },
  },

  {
    slug: 'bingo',
    replay: 'New round',
    finish: async (page) => {
      for (let call = 0; call < 75; call++) await page.locator('.bingo-caller .is-main').click();
      for (const at of [0, 1, 2, 3, 4]) {
        await page.locator(`.bingo-mine [data-square="${at}"]`).click();
      }
    },
  },
  {
    slug: 'friend-quiz',
    replay: 'New quiz',
    finish: async (page) => {
      for (let asked = 0; asked < 10; asked++) await page.locator('[data-option="0"]').click();
    },
  },
  {
    slug: 'number-path',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.wire-bar .is-main').click();
      }
    },
  },
  {
    slug: 'star-battle',
    replay: 'New puzzle',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.quilt-bar .is-main').click();
      }
    },
  },
  {
    slug: 'code-breaker',
    replay: 'New code',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.tin-bar .is-hint').click();
      }
    },
  },
  {
    slug: 'minesweeper',
    replay: 'New board',
    finish: async (page) => {
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.leaf-button.is-main').click();
      }
    },
  },
  {
    slug: 'sequence-memory',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'Two players');
      await press(page, 'Start');
      await page.locator('[data-pane="0"]').click();
      await page.locator('[data-pane="1"]').click();
    },
  },
  {
    slug: 'hex-path-blocker',
    replay: 'New game',
    finish: async (page) => {
      await expect(page.locator('.hex-cell.is-blocked')).toHaveCount(8);
      while ((await gameState(page)).mode === 'playing') {
        await page.locator('.hex-cell:enabled').first().click();
      }
    },
  },
  {
    slug: 'mental-math-sprint',
    replay: 'New game',
    finish: async (page) => {
      await press(page, 'Start');
      await page.evaluate(() => window.advanceTime?.(60_000));
    },
  },
  {
    slug: 'secret-word-party',
    replay: 'New round',
    finish: async (page) => {
      await press(page, 'Player −');
      await press(page, 'Start');
      for (let player = 1; player <= 3; player++) {
        await press(page, 'Tap to reveal your word');
        await press(page, 'Hide and pass');
      }
      await expect(page.locator('.next-games')).toHaveCount(0);
      await press(page, 'Reveal the roles');
    },
  },
  {
    slug: 'word-group-maker',
    replay: 'New puzzle',
    finish: async (page) => {
      const groups = [0, 1, 2, 3].map((group) => [0, 1, 2, 3].map((word) => `g${group}w${word}`));
      for (const [index, words] of groups.entries()) {
        const fieldset = page.locator('.word-group-input').nth(index);
        await fieldset.locator('input').fill(`Group ${index + 1}`);
        await fieldset.locator('textarea').fill(words.join('\n'));
      }
      await press(page, 'Create link');
      const link = await page.locator('.word-share-url').inputValue();
      await page.goto('about:blank');
      await page.goto(link);
      for (const words of groups) {
        for (const word of words) await press(page, word);
        await press(page, 'Check groups');
      }
    },
  },
  {
    slug: 'word-guess-maker',
    finish: async (page) => {
      await press(page, 'Today’s word');
      const { word } = dailyWord(readyWords, pictures, dayNumber(new Date()), 'en');
      await page.locator('.guess-form input').fill(word);
      await press(page, 'Guess');
    },
  },
  {
    slug: 'vietnamese-daily-word-guess',
    finish: async (page) => {
      const { answer } = createDailyGame((await gameState(page)).dateKey, dailyWordBank);
      await page.getByLabel('Enter a six-letter Vietnamese word').fill(answer);
      await press(page, 'Guess');
    },
  },
  {
    slug: 'dominoes',
    replay: 'Next round',
    finish: async (page) => {
      // Block has no drawing, so the round is short.
      await page.getByRole('combobox', { name: 'Rules' }).selectOption('block');
      for (let turns = 0; turns < 20; turns++) {
        await expect
          .poll(
            async () => {
              const { mode, turn } = await gameState(page);
              return mode === 'over' || turn === 0;
            },
            { timeout: 20_000 },
          )
          .toBe(true);
        if ((await gameState(page)).mode === 'over') return;
        const fitting = page.locator('.dom-held.is-playable').first();
        if (await fitting.count()) {
          await fitting.click();
          const place = page.getByRole('button', { name: / end \(\d\)$/ }).first();
          if (await place.count()) await place.click();
        } else await press(page, 'Pass');
      }
    },
  },
];

/** The English page of these also leads to the page with all daily puzzles. */
const hasDaily = (slug: string) =>
  /dailyIn: ('all'|\[[^\]]*'en')/.test(readFileSync(`src/apps/${slug}/meta.ts`, 'utf8'));

for (const { slug, finish, replay } of rounds) {
  const offered = hasDaily(slug) ? 3 : 2;
  test(`${slug} offers other games only when a round ends`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize({ width: 320, height: 640 });
    await open(page, '/' + slug);
    const links = page.locator('.workbench .next-games a');
    await expect(links).toHaveCount(0);
    await finish(page);
    await expect(links).toHaveCount(offered);
    const hub = page.locator('.workbench .next-games a[href="/webgames/category/daily"]');
    await expect(hub).toHaveCount(offered - 2);
    for (const link of await links.all()) {
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    if (replay) {
      await press(page, replay);
      await expect(links).toHaveCount(0);
    } else {
      await page.reload();
      await expect(links).toHaveCount(offered);
    }
    expect(errors).toEqual([]);
  });
}

test('a tap meant for the round that just ended does not leave the game', async ({ page }) => {
  await open(page, '/mental-math-sprint');
  await press(page, 'Start');
  const prevented = await page.evaluate(async () => {
    window.advanceTime?.(60_000);
    while (!document.querySelector('.next-games a')) await new Promise(requestAnimationFrame);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    document.querySelector('.next-games a')!.dispatchEvent(click);
    return click.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await page.waitForTimeout(800);
  const link = page.locator('.next-games a').first();
  const href = await link.getAttribute('href');
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.locator('h1')).toBeVisible();
});

test('the offered games stay in the page language and fit 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ['de', 'ar', 'ta', 'vi']) {
    await open(page, `/${lang}/mental-math-sprint`);
    await page.locator('.mental-ready .mental-primary').click();
    await page.evaluate(() => window.advanceTime?.(60_000));
    const links = page.locator('.next-games a');
    await expect(links, lang).toHaveCount(2);
    for (const link of await links.all()) {
      expect(await link.getAttribute('href'), lang).toContain(`/webgames/${lang}/`);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), lang).toBe(
      false,
    );
  }
});

test('the offered games can be reached in full screen on a short screen', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 320 });
  await open(page, '/mental-math-sprint');
  await press(page, 'Full screen');
  await expect(page.getByRole('button', { name: 'Full screen' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await press(page, 'Start');
  await page.evaluate(() => window.advanceTime?.(60_000));
  await page.locator('.next-games a').last().waitFor();
  // Scroll as a player would: a script can also scroll a box that hides its overflow.
  await page.mouse.move(320, 160);
  await page.mouse.wheel(0, 2000);
  await expect(page.locator('.next-games a').last()).toBeInViewport({ ratio: 1 });
});
