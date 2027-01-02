import { expect, test, type Page } from '@playwright/test';
import { readQuiz, readResult } from '../src/apps/friend-quiz/link.ts';
import { localesOf } from './game-locales.ts';

const PATH = '/webgames/friend-quiz';
const KEY = 'lumi.webgames.friend-quiz.v1';

const state = async (page: Page) =>
  JSON.parse(await page.evaluate(() => window.render_game_to_text?.() ?? '{}'));
const mode = (page: Page) => expect.poll(async () => (await state(page)).mode);
const button = (page: Page, name: string) =>
  page.locator('.quiz-game').getByRole('button', { name, exact: true });
const option = (page: Page, at: number) => page.locator(`.quiz-option[data-option="${at}"]`);
const copied = (page: Page) => page.evaluate(() => window.copiedResult ?? '');

async function prepare(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text: string) => void (window.copiedResult = text) },
    });
  });
}

async function open(page: Page, path = PATH) {
  await prepare(page);
  expect((await page.goto(path))?.status()).toBe(200);
  await mode(page).not.toBe('starting');
}

/** Answer ready questions with the given answers and send the quiz. Returns the link. */
async function makeQuiz(page: Page, answers: number[], name = 'Sam') {
  for (const answer of answers) await option(page, answer).click();
  if (answers.length < 10) await button(page, 'Done, send it').click();
  await page.getByRole('textbox', { name: 'Your name (optional)' }).fill(name);
  await button(page, 'Send to friends').click();
  await expect.poll(() => copied(page)).toContain('#q=');
  return (await copied(page)).split('\n').at(-1)!;
}

/** Answer a friend's quiz with these answers, one question after another. */
async function guessAll(page: Page, answers: number[]) {
  for (const [at, answer] of answers.entries()) {
    await option(page, answer).click();
    await button(page, at + 1 < answers.length ? 'Next question' : 'See my score').click();
  }
}

const inOtherBrowser = async (page: Page, link: string) => {
  const context = await page
    .context()
    .browser()!
    .newContext({
      baseURL: new URL(page.url()).origin,
      viewport: { width: 375, height: 812 },
    });
  const other = await context.newPage();
  const url = new URL(link);
  await open(other, url.pathname + url.hash);
  return { context, other };
};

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

test('a quiz goes to a friend, and the friend’s score comes back to the scoreboard', async ({
  page,
}) => {
  await open(page);
  const link = await makeQuiz(page, [0, 1, 2, 3, 0, 1, 2, 3, 0, 1]);
  expect(new URL(link).pathname).toBe(PATH);
  const quiz = readQuiz(new URL(link).hash)!;
  expect(quiz.name).toBe('Sam');
  expect(quiz.items.map((item) => item.answer)).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1]);
  expect(link.length).toBeLessThan(220);

  const { context, other } = await inOtherBrowser(page, link);
  await mode(other).toBe('guest');
  await expect(other.locator('.quiz-who-badge')).toHaveText('Sam');
  // The first guess is wrong, and the true answer is shown.
  await option(other, 3).click();
  await expect(other.locator('.quiz-verdict')).toContainText('Not that one.');
  // A screen reader also hears which answer was true.
  await expect(other.locator('.quiz-verdict .sr-only')).toContainText('True answer:');
  await expect(option(other, 0)).toHaveClass(/is-true/);
  await expect(option(other, 3)).toHaveClass(/is-miss/);
  await expect(option(other, 0)).toBeDisabled();
  // A reload keeps the answer: it cannot be taken back.
  await other.reload();
  await mode(other).toBe('guest');
  await expect(other.locator('.quiz-count')).toHaveText('2 / 10');
  await guessAll(other, [1, 2, 3, 0, 1, 2, 3, 0, 1]);
  await expect(other.locator('.quiz-score')).toHaveText('9 / 10');
  await expect(other.locator('.quiz-game .quiz-verdict')).toHaveText('You know me very well!');
  await other.reload();
  await expect(other.locator('.quiz-score')).toHaveText('9 / 10');

  await other.getByRole('textbox', { name: 'Your name (optional)' }).fill('Ada');
  await button(other, 'Send my score').click();
  const message = await copied(other);
  expect(message.split('\n')[0]).toBe('My score on your quiz: 9/10');
  const scoreLink = message.split('\n').at(-1)!;
  expect(readResult(new URL(scoreLink).hash)?.friend).toBe('Ada');
  await context.close();

  // The maker opens the score link: the answers, and one line on the scoreboard.
  await page.goto(new URL(scoreLink).pathname + new URL(scoreLink).hash);
  await mode(page).toBe('reply');
  await expect(page.locator('.quiz-who-big')).toHaveText('Ada');
  await expect(page.locator('.quiz-score')).toHaveText('9 / 10');
  await expect(page.locator('.quiz-review li')).toHaveCount(10);
  await expect(page.locator('.quiz-review li.is-wrong')).toHaveCount(1);
  await expect(page.locator('.quiz-board li')).toHaveCount(1);
  await page.reload();
  await mode(page).toBe('reply');
  await expect(page.locator('.quiz-board li')).toHaveCount(1);
  await button(page, 'Back to my quiz').click();
  await mode(page).toBe('ready');
  await expect(page.locator('.quiz-board li')).toContainText('Ada');

  // The score is kept: a fresh page without any link still has it.
  const later = await page.context().newPage();
  await open(later);
  await mode(later).toBe('ready');
  await expect(later.locator('.quiz-board li')).toContainText('Ada');
  await later.close();

  // The maker who taps their own link sees their quiz, not the guessing game.
  const own = await page.context().newPage();
  await open(own, new URL(link).pathname + new URL(link).hash);
  await mode(own).toBe('ready');
  await own.close();

  // A changed quiz keeps the scores that are already in, and its old link still is the maker's.
  await button(page, 'Undo').click();
  await option(page, 2).click();
  await mode(page).toBe('ready');
  await expect(page.locator('.quiz-board li')).toContainText('Ada');
});

test('another friend does not see the answers of a shared score without asking', async ({ page }) => {
  await open(page);
  const link = await makeQuiz(page, [0, 0, 0], '');
  const first = await inOtherBrowser(page, link);
  await guessAll(first.other, [0, 1, 0]);
  await button(first.other, 'Send my score').click();
  const scoreLink = (await copied(first.other)).split('\n').at(-1)!;
  await first.context.close();

  const { context, other } = await inOtherBrowser(page, scoreLink);
  await mode(other).toBe('reply');
  await expect(other.locator('.quiz-who-big')).toHaveText('A friend');
  await expect(other.locator('.quiz-score')).toHaveText('2 / 3');
  await expect(other.locator('.quiz-review')).toHaveCount(0);
  await button(other, 'Take this quiz').click();
  await mode(other).toBe('guest');
  await expect(other.locator('.quiz-count')).toHaveText('1 / 3');
  await context.close();
});

test('two friends with no name and the same answers are two lines', async ({ page }) => {
  await open(page);
  const link = await makeQuiz(page, [1, 1, 1], '');
  const scores: string[] = [];
  for (let friend = 0; friend < 2; friend++) {
    const { context, other } = await inOtherBrowser(page, link);
    await guessAll(other, [1, 1, 1]);
    await button(other, 'Send my score').click();
    scores.push((await copied(other)).split('\n').at(-1)!);
    await context.close();
  }
  expect(scores[0]).not.toBe(scores[1]);
  for (const score of scores) {
    await page.goto(new URL(score).pathname + new URL(score).hash);
    await mode(page).toBe('reply');
  }
  await expect(page.locator('.quiz-board li')).toHaveCount(2);
});

test('the maker can skip a question, undo an answer and write their own', async ({ page }) => {
  await open(page);
  const heading = page.locator('.quiz-question');
  const first = await heading.textContent();
  await button(page, 'Other question').click();
  await expect(heading).not.toHaveText(first!);
  const second = await heading.textContent();
  await option(page, 1).click();
  await expect(page.locator('.quiz-count')).toHaveText('2 / 10');
  await button(page, 'Undo').click();
  await expect(heading).toHaveText(second!);

  await button(page, 'Write my own').click();
  await button(page, 'Add question').click();
  await expect(page.getByRole('alert')).toContainText('up to 80 characters');
  await page.getByRole('textbox', { name: 'Your question' }).fill('My <i>first</i> job?');
  await page.getByRole('textbox', { name: 'Answer 1' }).fill('Baker');
  await button(page, 'Add question').click();
  await expect(page.getByRole('alert')).toContainText('2 to 4 different answers');
  await page.getByRole('textbox', { name: 'Answer 2' }).fill('Driver');
  await button(page, 'Add question').click();
  await expect(page.getByRole('alert')).toContainText('Mark the answer');
  await page.getByRole('radio', { name: 'True answer: 2' }).check();
  await button(page, 'Add question').click();
  await expect(page.locator('.quiz-count')).toHaveText('2 / 10');

  await option(page, 0).click();
  await option(page, 0).click();
  await button(page, 'Done, send it').click();
  await button(page, 'Send to friends').click();
  const link = (await copied(page)).split('\n').at(-1)!;
  expect(readQuiz(new URL(link).hash)?.items[0]).toEqual({
    text: 'My <i>first</i> job?',
    options: ['Baker', 'Driver'],
    answer: 1,
  });

  const { context, other } = await inOtherBrowser(page, link);
  await expect(other.locator('.quiz-question')).toHaveText('My <i>first</i> job?');
  await expect(other.locator('.quiz-question i')).toHaveCount(0);
  await expect(other.locator('.quiz-option')).toHaveText(['Baker', 'Driver']);
  await context.close();

  // More questions can be added, and a new quiz starts from nothing.
  await button(page, 'Add questions').click();
  await expect(page.locator('.quiz-count')).toHaveText('4 / 10');
  await button(page, 'Done, send it').click();
  // A typed question would be gone, so "New quiz" asks once.
  await button(page, 'New quiz').click();
  await button(page, 'Back').click();
  await mode(page).toBe('ready');
  await button(page, 'New quiz').click();
  await button(page, 'New quiz').click();
  await expect(page.locator('.quiz-count')).toHaveText('1 / 10');
});

test('the quiz being made survives a reload, and a second click does not answer twice', async ({
  page,
}) => {
  await open(page);
  await option(page, 2).dblclick();
  await expect(page.locator('.quiz-count')).toHaveText('2 / 10');
  await page.reload();
  await mode(page).toBe('asking');
  await expect(page.locator('.quiz-count')).toHaveText('2 / 10');
  const saved = await page.evaluate((key) => localStorage.getItem(key), KEY);
  expect(JSON.parse(saved!).items).toHaveLength(1);
});

test('a damaged link says so and leaves the visitor’s own quiz', async ({ page }) => {
  await open(page, PATH + '#q=v1.nonsense');
  await expect(page.getByRole('alert')).toContainText('damaged');
  await mode(page).toBe('asking');
});

/** Every button and field is on the page, large enough, and nothing moves sideways. */
async function expectFits(page: Page, screen: string) {
  for (const target of await page.locator('.quiz-game :is(button, input):visible').all()) {
    const box = (await target.boundingBox())!;
    expect(box.height, screen).toBeGreaterThanOrEqual(43.5);
    expect(box.x, screen).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, screen).toBeLessThanOrEqual(320.5);
  }
  const isWide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(isWide, screen).toBe(false);
}

for (const locale of ['', 'ar/', 'de/', 'ta/']) {
  test(`every screen fits a narrow phone on /webgames/${locale}friend-quiz`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    const path = `/webgames/${locale}friend-quiz`;
    await open(page, path);
    await expectFits(page, 'asking');
    await page.locator('.quiz-row button').nth(1).click();
    await mode(page).toBe('writing');
    await expectFits(page, 'writing');
    await page.locator('.quiz-card .quiz-button').nth(1).click();
    for (let asked = 0; asked < 10; asked++) await option(page, 0).click();
    await mode(page).toBe('ready');
    await expectFits(page, 'ready');
    await page.locator('.quiz-ready .is-big').click();
    await expect.poll(() => copied(page)).toContain('#q=');
    const link = new URL((await copied(page)).split('\n').at(-1)!);

    await page.evaluate(() => localStorage.clear());
    await page.goto('about:blank');
    await page.goto(link.pathname + link.hash);
    await mode(page).toBe('guest');
    for (let asked = 0; asked < 10; asked++) {
      await option(page, 1).click();
      if (asked === 0) await expectFits(page, 'answered');
      await page.locator('.quiz-game > .quiz-button.is-main').click();
    }
    await expectFits(page, 'done');
    await page.locator('.quiz-ready .is-big').click();
    await expect.poll(() => copied(page)).toContain('#r=');
    const score = new URL((await copied(page)).split('\n').at(-1)!);
    await page.goto(score.pathname + score.hash);
    await mode(page).toBe('reply');
    await expectFits(page, 'reply');
  });
}

test('full screen opens, scrolls to the end of the review and closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 640 });
  await open(page);
  const link = new URL(await makeQuiz(page, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  await page.evaluate(() => localStorage.clear());
  await page.goto('about:blank');
  await page.goto(link.pathname + link.hash);
  await mode(page).toBe('guest');
  const toggle = page.locator('[data-fullscreen-toggle]');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await guessAll(page, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const last = page.locator('.quiz-review li').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('every language page has the quiz', async ({ request }) => {
  const made = localesOf('friend-quiz');
  expect(made).toHaveLength(121);
  for (const group of [made.slice(0, 60), made.slice(60)]) {
    await Promise.all(
      group.map(async ({ id }) => {
        const path = id === 'en' ? PATH : `/webgames/${id}/friend-quiz`;
        const response = await request.get(path);
        expect(response.status(), path).toBe(200);
      }),
    );
  }
});
