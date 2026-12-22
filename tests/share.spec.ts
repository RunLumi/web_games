import { test, expect, type Page } from '@playwright/test';
import dailyWordBankJson from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import { createDailyGame, type WordBank } from '../src/apps/vietnamese-daily-word-guess/rules.ts';

const dailyWordBank = dailyWordBankJson as WordBank;

declare global {
  interface Window {
    copiedResult?: string;
    sharedResult?: string;
  }
}

async function openWithoutShareSheet(page: Page, path: string) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    // Kept per page: parallel tests can otherwise overwrite one system clipboard.
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
  expect((await page.goto('/webgames' + path))?.status()).toBe(200);
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

const gameState = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));

/** Share, then follow the link the way a friend would. */
async function shareAndFollow(page: Page, buttonName: string, path: string) {
  const button = page.getByRole('button', { name: buttonName, exact: true });
  expect((await button.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await button.click();
  await expect(page.getByText('Result ready to share.')).toBeVisible();
  const text = await page.evaluate(() => window.copiedResult ?? '');
  const link = text.split('\n').at(-1)!;
  expect(new URL(link).pathname).toBe('/webgames' + path);
  expect((await page.request.get(link)).status()).toBe(200);
  return text;
}

test.beforeEach(({ page }) => page.setViewportSize({ width: 320, height: 640 }));

test('a finished Hex Path Blocker round can be shared with a link to the game', async ({ page }) => {
  await openWithoutShareSheet(page, '/hex-path-blocker');
  await expect(page.locator('.hex-share')).toHaveCount(0);
  let state = await gameState(page);
  while (state.mode === 'playing') {
    const next = state.cells.findIndex(
      (_cell: unknown, index: number) => index !== state.runner && !state.blocked.includes(index),
    );
    await page.locator(`[data-cell-index="${next}"]`).click();
    state = await gameState(page);
  }
  const text = await shareAndFollow(page, 'Share result', '/hex-path-blocker');
  expect(text).toContain('Hex Path Blocker\n');
  expect(text).toContain(`Moves: ${state.moves}\n`);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.hex-share, .hex-notice')).toHaveCount(0);
});

test('a solved daily word shares its coloured grid without the answer', async ({ page }) => {
  await openWithoutShareSheet(page, '/vietnamese-daily-word-guess');
  await expect(page.locator('.daily-word-share')).toHaveCount(0);
  const { dateKey } = await gameState(page);
  const { answer } = createDailyGame(dateKey, dailyWordBank);
  const miss = dailyWordBank.guesses.find((word) => word !== answer)!;
  for (const word of [miss, answer]) {
    await page.getByLabel('Enter a six-letter Vietnamese word').fill(word);
    await page.getByRole('button', { name: 'Guess', exact: true }).click();
  }
  const text = await shareAndFollow(page, 'Share result', '/vietnamese-daily-word-guess');
  await expect(page.locator('.daily-word-feedback')).toHaveAttribute('role', 'status');
  expect(text).toContain(`${dateKey} 2/6\n`);
  expect(text).toMatch(/\n\u2066[🟩🟨⬛]{6}\u2069\n\u2066🟩{6}\u2069\n/u);
  expect(text).not.toContain(answer);
  expect(text).not.toContain(miss);
});

test('Mental Math Sprint and Dots and Boxes results link back to the game', async ({ page }) => {
  await openWithoutShareSheet(page, '/mental-math-sprint');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.evaluate(() => window.advanceTime?.(60_000));
  expect(await shareAndFollow(page, 'Share result', '/mental-math-sprint')).toContain(
    '60-Second Mental Math Sprint\nResult: 0\n',
  );
  await openWithoutShareSheet(page, '/dots-and-boxes');
  expect(await shareAndFollow(page, 'Share result', '/dots-and-boxes')).toContain('Result: 0–0\n');
});

test('closing the share sheet shows no error', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ text }: { text: string }) => {
        window.sharedResult = text;
        throw new DOMException('closed', 'AbortError');
      },
    });
  });
  await page.goto('/webgames/dots-and-boxes');
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Share result', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.sharedResult))
    .toContain('/webgames/dots-and-boxes');
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50))));
  await expect(page.locator('.dots-notice')).toHaveCount(0);
});
