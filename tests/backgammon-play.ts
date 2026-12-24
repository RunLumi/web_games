import type { Page } from '@playwright/test';

export const backgammonState = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));

/** Click the first step the page offers, or end the turn. */
export async function playBackgammonStep(page: Page) {
  const { steps, turn, rule, moves } = await backgammonState(page);
  if (!steps.length) {
    await page.getByRole('button', { name: 'End turn', exact: true }).click();
    return;
  }
  const idOf = (place: number) => {
    if (place === 25) return 'bar';
    if (place <= 0) return 'off';
    if (turn === 1) return String(place);
    return String(rule === 'long' ? ((place + 11) % 24) + 1 : 25 - place);
  };
  const from = Math.floor(steps[0] / 10);
  const place = (id: string) => page.locator(`[data-place="${id}"]`);
  // A checker on the bar is picked already, and one with a single way to go moves at once.
  if (from !== 25) await place(idOf(from)).click();
  if ((await backgammonState(page)).moves.length === moves.length) {
    await place(idOf(from - (steps[0] % 10))).click();
  }
}

/** Play both sides on one phone to the end. */
export async function playBackgammon(page: Page) {
  while ((await backgammonState(page)).mode === 'playing') await playBackgammonStep(page);
}
