import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dailyKey, dailyStatus, hasReadableDaily, pickNextGames } from '../src/lib/game/daily-status.ts';
import {
  directories,
  isDailyIn,
  isGameMeta,
  localeIds,
  type GameMeta,
  type Meta,
  type NextGame,
} from '../src/lib/model.ts';

const TODAY = 20_819;

async function gameMetas(): Promise<[string, GameMeta][]> {
  const metas: [string, GameMeta][] = [];
  for (const slug of readdirSync('src/apps')) {
    const meta = (await import(`../src/apps/${slug}/meta.ts`)).default as Meta;
    if (isGameMeta(meta) && meta.published) metas.push([slug, meta]);
  }
  return metas;
}

test('every game with a daily puzzle says so, and only those', async () => {
  for (const [slug, meta] of await gameMetas()) {
    const hasDaily = readdirSync(`src/apps/${slug}`).some((file) =>
      /\bdayNumber\b|\bdailyOf\b|\bcreateDailyGame\b/.test(
        /\.tsx?$/.test(file) ? readFileSync(`src/apps/${slug}/${file}`, 'utf8') : '',
      ),
    );
    assert.equal(meta.dailyIn !== undefined, hasDaily, slug);
  }
});

test('the word groups are daily exactly in the languages that have daily words', async () => {
  const meta = (await gameMetas()).find(([slug]) => slug === 'word-group-maker')![1];
  const packs = readdirSync('src/apps/word-group-maker/daily-packs').map((f) => f.replace('.json', ''));
  assert.deepEqual([...(meta.dailyIn as string[])].sort(), packs.sort());
  assert.equal(isDailyIn(meta, 'de'), true);
  assert.equal(isDailyIn(meta, 'cs'), false);
});

test('the daily directory lists at least ten games a reader of any language can play today', async () => {
  const metas = await gameMetas();
  for (const lang of localeIds) {
    const games = metas
      .filter(([slug]) => readdirSync(`src/apps/${slug}/locales`).includes(`${lang}.json`))
      .map(([slug, meta]) => ({ ...meta, slug, daily: isDailyIn(meta, lang) }));
    const daily = directories(games).find((section) => section.category === 'daily')!;
    const slugs = daily.items.map(({ slug }) => slug);
    assert(slugs.length >= (lang === 'vi' ? 9 : 10), `${lang}: ${slugs.join(', ')}`);
    assert.equal(slugs.includes('vietnamese-daily-word-guess'), lang === 'vi', lang);
    // A game keeps its own category too.
    const logic = directories(games).find((section) => section.category === 'logic')!;
    assert(logic.items.some(({ slug }) => slug === 'kakuro'));
  }
});

test('a solved daily puzzle counts for its own day, and the run of days lasts one more', () => {
  const saved = (lastSolved: number, streak: number) =>
    JSON.stringify({ kind: 0, days: { lastSolved, streak, best: streak } });
  const status = (text: string | null) => dailyStatus('kakuro', text, TODAY);
  assert.deepEqual(status(saved(TODAY, 4)), { isDone: true, streak: 4 });
  assert.deepEqual(status(saved(TODAY - 1, 4)), { isDone: false, streak: 4 });
  assert.deepEqual(status(saved(TODAY - 2, 4)), { isDone: false, streak: 0 });
});

test('the word groups are over for today after a loss too', () => {
  const saved = (day: number, finished: boolean, lastSolved: number, streak: number) =>
    JSON.stringify({ day, size: 30, guesses: [], finished, lastSolved, streak, best: 5 });
  const status = (text: string) => dailyStatus('word-group-maker', text, TODAY);
  assert.deepEqual(status(saved(TODAY, true, TODAY, 3)), { isDone: true, streak: 3 });
  assert.deepEqual(status(saved(TODAY, true, TODAY - 9, 0)), { isDone: true, streak: 0 });
  assert.deepEqual(status(saved(TODAY, false, TODAY - 1, 2)), { isDone: false, streak: 2 });
  assert.deepEqual(status(saved(TODAY - 1, true, TODAY - 1, 2)), { isDone: false, streak: 2 });
});

test('damaged storage counts as nothing played', () => {
  const nothing = { isDone: false, streak: 0 };
  const damaged = [null, '', '{', 'null', '7', '[]', '{"days":null}', '{"days":{"lastSolved":"x"}}'];
  for (const text of damaged) {
    assert.deepEqual(dailyStatus('kakuro', text, TODAY), nothing, String(text));
    assert.deepEqual(dailyStatus('word-group-maker', text, TODAY), nothing, String(text));
  }
  const odd = JSON.stringify({ days: { lastSolved: TODAY, streak: -3, best: 1e99 } });
  assert.deepEqual(dailyStatus('kakuro', odd, TODAY), nothing);
});

test('the storage keys are those the games write', async () => {
  for (const [slug, meta] of await gameMetas()) {
    if (meta.dailyIn === undefined || !hasReadableDaily(slug)) continue;
    const key = dailyKey(slug, 'en').replace(/\.en$/, '.');
    const source = readdirSync(`src/apps/${slug}`)
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => readFileSync(`src/apps/${slug}/${file}`, 'utf8'))
      .join('\n');
    assert(source.includes(key), `${slug} does not write ${key}`);
  }
});

test('after a daily puzzle the next open ones are offered, then other games', () => {
  const next: NextGame[] = [
    { href: '/a', name: 'A' },
    { href: '/b', name: 'B' },
    { href: '/k#daily', name: 'K', daily: 'kakuro' },
    { href: '/h#daily', name: 'H', daily: 'hashi' },
    { href: '/f#daily', name: 'F', daily: 'futoshiki' },
    { href: '/daily', name: 'Daily puzzles', daily: 'all' },
  ];
  const names = (isDaily: boolean, done: string[]) =>
    pickNextGames(next, isDaily, (slug) => done.includes(slug)).map(({ name }) => name);
  // A finished free puzzle leads to the daily ones too, whatever is done today.
  assert.deepEqual(names(false, []), ['A', 'B', 'Daily puzzles']);
  assert.deepEqual(names(false, ['kakuro', 'hashi', 'futoshiki']), ['A', 'B', 'Daily puzzles']);
  assert.deepEqual(names(true, ['kakuro']), ['H', 'F', 'Daily puzzles']);
  assert.deepEqual(names(true, ['kakuro', 'hashi']), ['F', 'A', 'Daily puzzles']);
  assert.deepEqual(names(true, ['kakuro', 'hashi', 'futoshiki']), ['A', 'B', 'Daily puzzles']);
});

test('a game is never offered twice at once', () => {
  const next: NextGame[] = [
    { href: '/k', name: 'K' },
    { href: '/b', name: 'B' },
    { href: '/k#daily', name: 'K', daily: 'kakuro' },
  ];
  const hrefs = (done: boolean) => pickNextGames(next, true, () => done).map(({ href }) => href);
  assert.deepEqual(hrefs(false), ['/k#daily', '/b']);
  // Its other puzzles are still there once today's is finished.
  assert.deepEqual(hrefs(true), ['/k', '/b']);
});
