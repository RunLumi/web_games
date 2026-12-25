import { test, expect, type Page } from '@playwright/test';
import { challengeFragment } from '../src/apps/mental-math-sprint/link.ts';
import { createGame as createHexGame } from '../src/apps/hex-path-blocker/rules.ts';
import type {} from '../src/lib/game/early-taps.ts';
import { moveFragment } from '../src/apps/dots-and-boxes/link.ts';
import { replay } from '../src/apps/dots-and-boxes/match.ts';
import { createSprint } from '../src/apps/mental-math-sprint/rules.ts';

const root = '/webgames';

/** Hold the React runtime back so the prerendered game is visible but not yet running. */
async function openBeforeHydration(page: Page, path: string) {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_astro\/client\.[^/]+\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(root + path, { waitUntil: 'commit' });
  await expect(page.locator('.workbench astro-island[ssr] [data-fullscreen-toggle]')).toBeVisible();
  return async () => {
    release();
    await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  };
}

const state = (page: Page) => page.evaluate(() => JSON.parse(window.render_game_to_text?.() ?? 'null'));

test('taps made before Dots and Boxes has loaded are played in order', async ({ page }) => {
  // A friend left the top left box one line short. Closing it gives another turn, so both taps count.
  const linked = [0, 3, 12, 23];
  const path = '/dots-and-boxes' + moveFragment(replay('standard', linked));
  const hydrate = await openBeforeHydration(page, path);
  const line = (index: number) => page.locator(`[data-line="${index}"]`);
  await line(13).click();
  await line(1).click();
  // An impatient second tap on the same line is still one move.
  await line(1).click();
  await hydrate();
  // The game reports nothing until its first state is on screen.
  await expect.poll(async () => (await state(page))?.moves).toEqual([...linked, 13, 1]);
  await expect(line(13)).toHaveAttribute('aria-pressed', 'true');
  // Later taps go straight to the game.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await line(2).click();
  await expect.poll(async () => (await state(page)).moves).toEqual([...linked, 13, 2]);
});

test('an early Start tap begins the linked Mental Math Sprint challenge', async ({ page }) => {
  const challenge = { seed: 12345, score: 7 };
  const hydrate = await openBeforeHydration(page, '/mental-math-sprint' + challengeFragment(challenge));
  await page.locator('.mental-ready .mental-primary').click();
  await hydrate();
  await expect(page.locator('.mental-round')).toBeVisible();
  const linked = await state(page);
  expect(linked.target).toBe(7);
  const { a, b, operator } = createSprint(challenge.seed).question;
  expect(linked.question).toMatchObject({ a, b, operator });
});

test('early player-count taps in Secret Word Party all count', async ({ page }) => {
  const hydrate = await openBeforeHydration(page, '/secret-word-party');
  const [minus, plus] = await page.locator('.secret-player-count button').all();
  await plus.click();
  await plus.click();
  await plus.click();
  await minus.click();
  const modes = page.locator('.secret-modes button');
  for (const index of [1, 2, 1]) await modes.nth(index).click();
  await hydrate();
  await expect(page.locator('.secret-player-count strong')).toHaveText('6');
  await expect(modes.nth(1)).toHaveAttribute('aria-pressed', 'true');
});

test('an early tap never blocks a Trap the Cat cell before its walls are drawn', async ({ page }) => {
  // A fixed seed, so the tapped cell is known to be open on the real board.
  await page.addInitScript(() => {
    crypto.getRandomValues = (values) => {
      if (values instanceof Uint32Array) values.fill(7);
      return values;
    };
  });
  const board = createHexGame(7);
  const open = [...Array(20).keys()].find(
    (cell) => cell !== board.runner && !board.blocked.includes(cell),
  );
  const hydrate = await openBeforeHydration(page, '/hex-path-blocker');
  await page.locator(`.hex-cell[data-cell-index="${open}"]`).click();
  await hydrate();
  await expect(page.locator('.hex-cell.is-blocked')).toHaveCount(board.blocked.length);
  await page.waitForFunction(() => window.__lumiEarlyTaps === undefined);
  expect((await state(page)).moves).toBe(0);
});
