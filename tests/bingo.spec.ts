import { expect, test, type Page } from '@playwright/test';
import { deckFragment, LINK_PREFIX, readDeck } from '../src/apps/bingo/link.ts';
import { cardFor, checkCard, type Deck } from '../src/apps/bingo/rules.ts';
import { url } from '../src/lib/model.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/bingo';
const KEY = 'lumi.webgames.bingo.v1';
const beach = ['Sun', 'Sand', 'Sea', 'Boat', 'Gull', 'Shell', 'Crab', 'Kite', 'Pier'];
const party: Deck = { kind: '75', id: 7, title: '', words: [] };

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const button = (page: Page, name: string) =>
  page.locator('.bingo-game').getByRole('button', { name, exact: true });
const callButton = (page: Page) => page.locator('.bingo-caller .is-main');
const square = (page: Page, at: number) =>
  page.locator(`.bingo-mine .bingo-square[data-square="${at}"]`);

async function open(page: Page, path = PATH) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
    window.print = () => void (document.documentElement.dataset.printed = 'yes');
  });
  expect((await page.goto(path))?.status()).toBe(200);
  await mode(page).toMatch(/calling|guest/);
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a caller plays a whole round to a bingo, undoes a call and starts again', async ({ page }) => {
  await open(page);
  await expect(page.locator('.bingo-mine .bingo-square')).toHaveCount(25);
  await expect(page.locator('.bingo-called li')).toHaveCount(75);
  for (let call = 1; call <= 75; call += 1) await callButton(page).click();
  await expect(callButton(page)).toBeDisabled();
  await expect(page.locator('.bingo-called li.is-called')).toHaveCount(75);
  await button(page, 'Undo').click();
  await expect(page.locator('.bingo-called li.is-called')).toHaveCount(74);
  const last = (await state(page)).called as number[];
  expect(new Set(last).size).toBe(74);
  await callButton(page).click();

  // The top row wins.
  for (const at of [0, 1, 2, 3]) await square(page, at).click();
  await expect(page.locator('.bingo-mine .bingo-status')).toContainText('To go: 1');
  await square(page, 4).click();
  await expect(page.locator('.bingo-mine .bingo-status')).toContainText('Bingo!');
  await expect(square(page, 0)).toHaveAttribute('aria-pressed', 'true');

  await button(page, 'New round').click();
  await expect(page.locator('.bingo-called li.is-called')).toHaveCount(0);
  await expect(square(page, 0)).toHaveAttribute('aria-pressed', 'false');
  expect((await state(page)).marks).toEqual([]);
});

test('a mark on a number that was not called does not make the caller a winner', async ({ page }) => {
  await open(page);
  for (const at of [0, 1, 2, 3, 4]) await square(page, at).click();
  await expect(page.locator('.bingo-mine .bingo-cheer')).toHaveCount(0);
  expect((await state(page)).lines).toBe(0);
});

test('the invitation gives a second phone its own card, and the caller checks it by its code', async ({
  page,
  context,
}) => {
  await open(page);
  await button(page, 'Invite players').click();
  const message = await page.evaluate(() => window.copiedResult ?? '');
  const link = message.split('\n').at(-1)!;
  const deck = readDeck(new URL(link).hash)!;
  expect(deck.kind).toBe('75');
  expect(link).not.toContain((await state(page)).code);

  const guest = await context.newPage();
  await guest.setViewportSize({ width: 320, height: 640 });
  await open(guest, PATH + new URL(link).hash);
  await mode(guest).toBe('guest');
  const theirs = await state(guest);
  expect(theirs.code).not.toBe((await state(page)).code);
  expect(theirs.cells).toEqual(cardFor(deck, theirs.code).cells);
  for (const at of [0, 1, 2, 3, 4]) await square(guest, at).click();
  await expect(guest.locator('.bingo-mine .bingo-status')).toContainText('Bingo!');
  await expect(button(guest, 'New card')).toHaveCount(0);

  await guest.reload();
  await mode(guest).toBe('guest');
  expect((await state(guest)).code).toBe(theirs.code);
  expect((await state(guest)).marks).toEqual([0, 1, 2, 3, 4]);

  // The caller sees only what was called: nothing yet, then the whole card.
  await button(page, 'Check a card').click();
  await page.locator('.bingo-check input').fill(theirs.code.toLowerCase());
  await button(page, 'Check').click();
  await expect(page.locator('.bingo-check .bingo-status')).toContainText('No bingo yet.');
  for (let call = 1; call <= 75; call += 1) await callButton(page).click();
  await expect(page.locator('.bingo-check .bingo-status')).toContainText('Full card!');
  expect(checkCard(cardFor(deck, theirs.code), (await state(page)).called).isFull).toBe(true);
  await page.locator('.bingo-check input').fill('abc');
  await button(page, 'Check').click();
  await expect(page.locator('.bingo-check [role="alert"]')).toContainText('5 letters');
  await guest.close();
});

test('a list of own words makes cards, and the link carries it', async ({ page, context }) => {
  await open(page);
  await button(page, 'Your words').click();
  await page.getByRole('textbox', { name: 'Title (optional)' }).fill('Beach <b>day</b>');
  await page.getByRole('textbox', { name: 'Words' }).fill(beach.slice(1).join('\n'));
  await button(page, 'Make the cards').click();
  await expect(page.locator('.bingo-form [role="alert"]')).toContainText('9 is the least');
  await page.getByRole('textbox', { name: 'Words' }).fill(beach.join('\n'));
  await button(page, 'Make the cards').click();
  await expect(page.locator('.bingo-mine .bingo-square')).toHaveCount(9);
  await expect(page.locator('.bingo-called li')).toHaveText(beach);
  await expect(page.locator('.bingo-title')).toHaveText('Beach <b>day</b>');
  await expect(page.locator('.bingo-title b')).toHaveCount(0);
  await callButton(page).click();
  expect(beach).toContain(await page.locator('.bingo-ball bdi').textContent());

  await button(page, 'Invite players').click();
  const message = await page.evaluate(() => window.copiedResult ?? '');
  const guest = await context.newPage();
  await open(guest, PATH + new URL(message.split('\n').at(-1)!).hash);
  await mode(guest).toBe('guest');
  await expect(guest.locator('.bingo-title')).toHaveText('Beach <b>day</b>');
  await expect(guest.locator('.bingo-mine .bingo-square')).toHaveCount(9);
  await button(guest, 'New game').click();
  await mode(guest).toBe('calling');
  expect(new URL(guest.url()).hash).toBe('');
  await guest.close();

  // The round and the list are still there after a reload.
  await page.reload();
  await mode(page).toBe('calling');
  expect((await state(page)).words).toEqual(beach);
  expect((await state(page)).count).toBe(1);
});

test('a change of kind and back keeps the calls and the cards already sent', async ({ page }) => {
  await open(page);
  for (let call = 0; call < 3; call += 1) await callButton(page).click();
  await square(page, 0).click();
  const before = await state(page);
  await page.locator('.bingo-choices button').nth(1).click();
  expect((await state(page)).count).toBe(0);
  await page.locator('.bingo-choices button').nth(0).click();
  const after = await state(page);
  expect(after.invite).toBe(before.invite);
  expect(after.called).toEqual(before.called);
  expect(after.marks).toEqual([0]);

  // The same list again is the same set of cards, and what was typed is not lost on the way back.
  await button(page, 'Your words').click();
  await page.getByRole('textbox', { name: 'Words' }).fill(beach.join('\n'));
  await button(page, 'Back to the game').click();
  await button(page, 'Your words').click();
  await expect(page.getByRole('textbox', { name: 'Words' })).toHaveValue(beach.join('\n'));
  await button(page, 'Make the cards').click();
  const list = (await state(page)).invite;
  await callButton(page).click();
  await button(page, 'Change the words').click();
  await button(page, 'Make the cards').click();
  expect((await state(page)).invite).toBe(list);
  expect((await state(page)).count).toBe(1);
});

test('a skip link keeps the invitation, and a played card cannot be swapped', async ({ page }) => {
  await open(page, PATH + deckFragment(party));
  await mode(page).toBe('guest');
  const { code } = await state(page);
  await page.evaluate(() => void (window.location.hash = 'main'));
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(deckFragment(party));
  expect(await state(page)).toMatchObject({ mode: 'guest', code });

  await square(page, 0).click();
  await button(page, 'Clear marks').click();
  await expect(button(page, 'New card')).toHaveCount(0);
  await page.reload();
  await mode(page).toBe('guest');
  await expect(button(page, 'New card')).toHaveCount(0);
});

test('checking a card stops the calls that come by themselves', async ({ page }) => {
  await open(page);
  await button(page, 'Auto').click();
  await expect(button(page, 'Auto')).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Check a card').click();
  await expect(button(page, 'Auto')).toHaveAttribute('aria-pressed', 'false');
});

test('long words stay whole and inside their squares on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const words = Array.from({ length: 25 }, (_, at) =>
    ['Shovel', 'Birthday cake', 'Wrapping paper', 'Someone is late', 'Confetti'][at % 5].concat(
      ` ${at}`,
    ),
  );
  await open(page, PATH + deckFragment({ kind: 'words', id: 3, title: 'Party', words }));
  const squares = await page.locator('.bingo-mine button.bingo-square').evaluateAll((all) =>
    all.map((one) => {
      const box = one.getBoundingClientRect();
      const text = one.querySelector('bdi')!.getBoundingClientRect();
      return {
        width: box.width,
        spill: Math.max(box.left - text.left, text.right - box.right, text.bottom - box.bottom),
        right: box.right,
      };
    }),
  );
  expect(squares.length).toBe(24);
  for (const one of squares) {
    expect(one.width).toBeGreaterThanOrEqual(43.5);
    expect(one.spill).toBeLessThanOrEqual(0.5);
    expect(one.right).toBeLessThanOrEqual(320);
  }
  // No word is cut into two lines of one line box each.
  const broken = await page.locator('.bingo-mine button.bingo-square bdi').evaluateAll((all) =>
    all.flatMap((bdi) => {
      const node = bdi.firstChild!;
      const text = node.textContent ?? '';
      return [...text.matchAll(/\S+/g)].flatMap((match) => {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size > 1
          ? [match[0]]
          : [];
      });
    }),
  );
  expect(broken).toEqual([]);
});

test('the 90 ticket shows fifteen numbers in three rows', async ({ page }) => {
  await open(page);
  await page.locator('.bingo-choices button').nth(1).click();
  await expect(page.locator('.bingo-mine .bingo-square')).toHaveCount(15);
  await expect(page.locator('.bingo-called li')).toHaveCount(90);
  const { cells } = await state(page);
  const first = cells.flatMap((value: number | null, at: number) =>
    at < 9 && value !== null ? [at] : [],
  );
  for (let call = 1; call <= 90; call += 1) await callButton(page).click();
  for (const at of first) await square(page, at).click();
  await expect(page.locator('.bingo-mine .bingo-status')).toContainText('Bingo!');
});

test('print makes that many different cards and a call sheet', async ({ page }) => {
  await open(page);
  await page.locator('.bingo-copies select').selectOption('24');
  await button(page, 'Print').click();
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'yes');
  await expect(page.locator('.bingo-sheets')).toBeHidden();
  const codes = await page.locator('.bingo-paper article p').allTextContents();
  expect(new Set(codes).size).toBe(24);
  await expect(page.locator('.bingo-calls li')).toHaveCount(75);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.bingo-sheets')).toBeVisible();
  await expect(page.locator('.bingo-game')).toBeHidden();
});

test('a damaged link says so and leaves a game to play', async ({ page }) => {
  await open(page, `${PATH}${LINK_PREFIX}v1.damaged`);
  await expect(page.locator('.bingo-problem')).toBeVisible();
  await mode(page).toBe('calling');
  await expect(page.locator('.bingo-mine .bingo-square')).toHaveCount(25);
});

test('damaged saved data starts a new round', async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '{"deck":1'), KEY);
  await open(page);
  expect((await state(page)).count).toBe(0);
});

test('fits a narrow phone, with squares big enough for a finger, and fills the screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of [PATH, PATH + deckFragment(party)]) {
    // From one hash to another the browser loads nothing, so leave the page first.
    await page.goto('about:blank');
    await open(page, path);
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);
    for (const box of await page
      .locator('.bingo-game button:visible')
      .evaluateAll((all) => all.map((one) => one.getBoundingClientRect().toJSON()))) {
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      expect(box.width).toBeGreaterThanOrEqual(43.5);
    }
  }
  const full = button(page, 'Full screen');
  await full.click();
  await expect(full).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(full).toHaveAttribute('aria-pressed', 'false');
});

test('the card and the call work with the keyboard', async ({ page }) => {
  await open(page);
  await callButton(page).focus();
  await page.keyboard.press('Enter');
  expect((await state(page)).count).toBe(1);
  await square(page, 0).focus();
  await page.keyboard.press('Space');
  await expect(square(page, 0)).toHaveAttribute('aria-pressed', 'true');
});

// One locale's page at a time would outlast the limit, so ask for them together.
test('every language has the page, and there is no Vietnamese one', async ({ request }) => {
  const locales = localesOf('bingo');
  expect(locales.length).toBe(121);
  await Promise.all(
    locales.map(async ({ id }) => {
      const response = await request.get(url(id, 'bingo'));
      expect(response.status(), id).toBe(200);
      expect(await response.text()).toContain('bingo-game');
    }),
  );
  expect((await request.get('/webgames/vi/bingo')).status()).toBe(404);
});
