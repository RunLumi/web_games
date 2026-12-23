import { test, expect, type Page } from '@playwright/test';
import dailyWordBankJson from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import { MAX_CHALLENGE_SCORE, challengeFragment } from '../src/apps/mental-math-sprint/link.ts';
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

async function finishDotsOnOnePhone(page: Page) {
  await page.getByRole('button', { name: 'One phone', exact: true }).click();
  for (const edge of await page.locator('.dots-grid button').all()) await edge.click();
}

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

test('a finished Trap the Cat round can be shared with a link to the game', async ({ page }) => {
  await openWithoutShareSheet(page, '/hex-path-blocker');
  await expect(page.locator('.hex-share')).toHaveCount(0);
  await expect(page.locator('.hex-cell.is-blocked')).toHaveCount(8);
  let state = await gameState(page);
  while (state.mode === 'playing') {
    const next = state.cells.findIndex(
      (_cell: unknown, index: number) => index !== state.runner && !state.blocked.includes(index),
    );
    await page.locator(`[data-cell-index="${next}"]`).click();
    state = await gameState(page);
  }
  const text = await shareAndFollow(page, 'Share result', '/hex-path-blocker');
  expect(text).toContain('Trap the Cat Hex Puzzle\n');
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
  await finishDotsOnOnePhone(page);
  expect(await shareAndFollow(page, 'Share result', '/dots-and-boxes')).toMatch(
    /^Dots and Boxes\nPlayer 1: \d · Player 2: \d\n/,
  );
});

test('a Mental Math Sprint result challenges a friend from the same question seed', async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  const answerCorrectly = async (target: Page) => {
    const { question } = await gameState(target);
    const { a, b } = question;
    const answers: Record<string, number> = { '+': a + b, '−': a - b, '×': a * b, '÷': a / b };
    const choice = question.choices.indexOf(answers[question.operator]);
    await target.locator('.mental-answers button').nth(choice).click();
    return question;
  };

  await openWithoutShareSheet(page, '/mental-math-sprint');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const asked = [await answerCorrectly(page), await answerCorrectly(page)];
  await page.evaluate(() => window.advanceTime?.(60_000));
  const text = await shareAndFollow(page, 'Share result', '/mental-math-sprint');
  expect(text).toContain('Result: 2\n');
  const { hash } = new URL(text.split('\n').at(-1)!);
  expect(hash).toMatch(/^#c=v1\./);

  const friend = await context.newPage();
  friend.on('pageerror', (error) => errors.push(error.message));
  friend.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  friend.on('request', (request) =>
    requests.push(request.url().split('#')[0] + (request.postData() ?? '')),
  );
  await friend.setViewportSize({ width: 320, height: 640 });
  await openWithoutShareSheet(friend, '/mental-math-sprint' + hash);
  await expect(friend.locator('.mental-ready .mental-target')).toHaveText('2Score');
  const start = friend.getByRole('button', { name: 'Start', exact: true });
  const box = (await start.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(640);
  await start.click();
  await expect(friend.locator('.mental-score strong')).toHaveText('0/2');
  expect([await answerCorrectly(friend), await answerCorrectly(friend)]).toEqual(asked);
  await answerCorrectly(friend);
  await friend.evaluate(() => window.advanceTime?.(60_000));
  await expect(friend.getByRole('img', { name: '3 > 🎯 2' })).toHaveClass(/mental-target-beaten/);
  await expect(friend.locator('.mental-final-score')).toHaveCSS('color', 'rgb(200, 247, 90)');
  expect(await shareAndFollow(friend, 'Share result', '/mental-math-sprint')).toContain('Result: 3\n');

  await friend.getByRole('button', { name: 'New game' }).click();
  await expect(friend.locator('.mental-target')).toHaveCount(0);
  expect(new URL(friend.url()).hash).toBe('');
  expect((await gameState(friend)).target).toBeNull();

  // Back past the skip link repeats the fragment and must not restart the round.
  await friend.evaluate((fragment) => (location.hash = fragment), hash);
  await expect(friend.getByRole('img', { name: '🎯 2 Score' })).toBeVisible();
  await friend.evaluate(() => (location.hash = '#main'));
  await start.click();
  await answerCorrectly(friend);
  await friend.goBack();
  await expect.poll(() => new URL(friend.url()).hash).toBe(hash);
  expect(await gameState(friend)).toMatchObject({ mode: 'running', score: 1, target: 2 });
  await friend.evaluate(() => window.advanceTime?.(60_000));

  // A challenge pasted into the open tab, ending in a miss and then a tie.
  for (const [points, outcome] of [
    [1, 'missed'],
    [2, 'equal'],
  ] as const) {
    await friend.getByRole('button', { name: 'New game' }).click();
    await friend.evaluate((fragment) => (location.hash = fragment), hash);
    await expect(friend.locator('.mental-ready .mental-target')).toBeVisible();
    await start.click();
    for (let i = 0; i < points; i++) await answerCorrectly(friend);
    await friend.evaluate(() => window.advanceTime?.(60_000));
    await expect(friend.locator(`.mental-target-${outcome}`)).toBeVisible();
  }
  expect(errors).toEqual([]);
  expect(requests.filter((sent) => sent.includes(hash.slice(3)))).toEqual([]);
});

test('a Mental Math Sprint round fits 320px with long labels and the largest target', async ({
  page,
}) => {
  const largest = challengeFragment({ seed: 42, score: MAX_CHALLENGE_SCORE });
  for (const locale of ['', '/de', '/es-419', '/pt-br', '/ml', '/ar']) {
    for (const fragment of ['', largest]) {
      await page.goto('about:blank');
      await openWithoutShareSheet(page, `${locale}/mental-math-sprint${fragment}`);
      await expect(page.locator('.mental-target')).toHaveCount(fragment ? 1 : 0);
      await page.locator('.mental-primary').click();
      const problems = await page.locator('.mental-game').evaluate((game) => {
        const { left, right } = game.getBoundingClientRect();
        return ['.mental-timer', '.mental-score', '.mental-question', '.mental-answers'].filter(
          (part) => {
            const element = game.querySelector(part)!;
            const box = element.getBoundingClientRect();
            return box.left < left || box.right > right || element.scrollWidth > element.clientWidth;
          },
        );
      });
      expect(problems, `${locale || '/en'} ${fragment && 'challenge'}`).toEqual([]);
    }
  }
});

test('a damaged Mental Math Sprint challenge link opens a normal game', async ({ page }) => {
  await openWithoutShareSheet(page, '/mental-math-sprint#c=v1.broken');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(page.locator('.mental-target')).toHaveCount(0);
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
  await finishDotsOnOnePhone(page);
  await page.getByRole('button', { name: 'Share result', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.sharedResult))
    .toContain('/webgames/dots-and-boxes');
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 50))));
  await expect(page.locator('.dots-notice')).toHaveCount(0);
});
