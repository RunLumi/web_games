import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import { decodePuzzleFragment, encodePuzzleFragment } from '../src/apps/word-group-maker/link.ts';
import {
  checkSelection,
  checkGroupGuess,
  clearSelection,
  createGame,
  createPuzzle,
  MAX_MISTAKES,
  toggleWord,
  wordAt,
} from '../src/apps/word-group-maker/rules.ts';
import {
  currentStreak,
  dailyPuzzle,
  dayNumber,
  emptyDailyRecord,
  parseDailyRecord,
  puzzleNumber,
  recordGuess,
  resultRows,
  resumeDaily,
  type DailyCopy,
  type DailyPack,
  type DailyRecord,
} from '../src/apps/word-group-maker/daily.ts';
import { nextReadyPuzzle, type WordPack } from '../src/apps/word-group-maker/ready.ts';

const groups = [
  { label: 'Animals', words: ['cat', 'dog', 'bird', 'fish'] },
  { label: 'Colors', words: ['red', 'blue', 'green', 'yellow'] },
  { label: 'Drinks', words: ['tea', 'coffee', 'water', 'juice'] },
  { label: 'Travel', words: ['train', 'bus', 'plane', 'boat'] },
];
const localeDir = new URL('../src/apps/word-group-maker/locales/', import.meta.url);

function copyFor(locale: string) {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
}

const packDir = new URL('../src/apps/word-group-maker/word-packs/', import.meta.url);

function packFor(locale: string): WordPack {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, packDir), 'utf8'));
}

const dailyDir = new URL('../src/apps/word-group-maker/daily-packs/', import.meta.url);
const dailyLocales = readdirSync(dailyDir).map((file) => file.replace('.json', ''));

function dailyFor(locale: string): DailyPack {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, dailyDir), 'utf8'));
}

const normalized = (word: string) => word.normalize('NFKC').trim().toLowerCase();

function chooseGroup(state: ReturnType<typeof createGame>, groupIndex: number) {
  for (let position = 0; position < state.wordOrder.length; position++) {
    if (wordAt(state, position).groupIndex === groupIndex) state = toggleWord(state, position);
  }
  return state;
}

function chooseOneFromEach(state: ReturnType<typeof createGame>) {
  const positions = new Map<number, number>();
  for (let position = 0; position < state.wordOrder.length; position++) {
    const groupIndex = wordAt(state, position).groupIndex;
    if (!positions.has(groupIndex)) positions.set(groupIndex, position);
  }
  for (const position of positions.values()) state = toggleWord(state, position);
  return state;
}

test('a fixed seed reproduces a shuffled 4 by 4 word board', () => {
  const puzzle = createPuzzle(42, groups);
  const first = createGame(puzzle);
  assert.deepEqual(createGame(puzzle), first);
  assert.equal(first.wordOrder.length, 16);
  assert.deepEqual(
    [...first.wordOrder].sort((a, b) => a - b),
    Array.from({ length: 16 }, (_, i) => i),
  );
});

test('custom puzzle state stays in a versioned fragment and validates on read', () => {
  const puzzle = createPuzzle(42, groups);
  const fragment = encodePuzzleFragment(puzzle);
  assert.match(fragment, /^p=v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(decodePuzzleFragment('#' + fragment), puzzle);
  assert.equal(decodePuzzleFragment(''), null);
  assert.throws(() => decodePuzzleFragment('#p=v1.invalid'), /corrupt|invalid/);
});

test('four related words solve one group and four groups win the puzzle', () => {
  const game = createGame(createPuzzle(9, groups));
  let state = game;
  for (let groupIndex = 0; groupIndex < 4; groupIndex++) {
    state = chooseGroup(state, groupIndex);
    const result = checkSelection(state);
    assert.equal(result.correct, true);
    state = result.state;
    assert.equal(state.solvedGroups.length, groupIndex + 1);
  }
  assert.equal(state.status, 'won');
});

test('a wrong group clears selection and four mistakes end the puzzle', () => {
  let state = createGame(createPuzzle(123, groups));
  for (let mistake = 1; mistake <= MAX_MISTAKES; mistake++) {
    state = chooseOneFromEach(state);
    const result = checkSelection(state);
    assert.equal(result.correct, false);
    state = result.state;
    assert.equal(state.mistakes, mistake);
    assert.deepEqual(state.selected, []);
  }
  assert.equal(state.status, 'lost');
  assert.equal(toggleWord(state, 0), state);
});

test('selection toggles, caps at four, and can be cleared', () => {
  let state = createGame(createPuzzle(7, groups));
  state = toggleWord(state, 0);
  state = toggleWord(state, 1);
  state = toggleWord(state, 2);
  state = toggleWord(state, 3);
  state = toggleWord(state, 4);
  assert.equal(state.selected.length, 4);
  state = toggleWord(state, 2);
  assert.deepEqual(state.selected, [0, 1, 3]);
  state = clearSelection(state);
  assert.deepEqual(state.selected, []);
  assert.throws(() => checkSelection(state), /exactly 4/);
});

test('invalid seeds, group counts, labels, and duplicate words are rejected', () => {
  assert.throws(() => createPuzzle(-1, groups), RangeError);
  assert.throws(() => createPuzzle(1, groups.slice(0, 3)), RangeError);
  assert.throws(
    () => createPuzzle(1, [...groups.slice(0, 3), { ...groups[3], label: 'Animals' }]),
    /unique/,
  );
  assert.throws(
    () =>
      createPuzzle(1, [
        ...groups.slice(0, 3),
        { label: 'Other', words: ['cat', 'bus', 'plane', 'boat'] },
      ]),
    /unique/,
  );
  assert.throws(
    () => createPuzzle(1, [...groups.slice(0, 3), { ...groups[3], words: ['a', 'b', 'c'] }]),
    /exactly 4/,
  );
});

test('an explicit group guess is checked without returning any puzzle answers', () => {
  const puzzle = createPuzzle(8, groups);
  assert.equal(checkGroupGuess(puzzle, ['fish', 'CAT', 'bird', 'dog']), true);
  assert.equal(checkGroupGuess(puzzle, ['cat', 'blue', 'water', 'boat']), false);
  assert.throws(() => checkGroupGuess(puzzle, ['cat', 'dog', 'bird']), /exactly 4/);
  assert.throws(() => checkGroupGuess(puzzle, ['cat', 'dog', 'bird', 'CAT']), /repeat/);
});

test('word group game copy is complete in every locale route', () => {
  const english = copyFor('en');
  const uiKeys = Object.keys(english.ui).sort();
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, localeIds.length);
  for (const locale of localeIds) {
    const copy = copyFor(locale);
    for (const field of [
      'name',
      'categoryName',
      'title',
      'summary',
      'description',
      'keywords',
      'example',
    ]) {
      assert.equal(typeof copy[field], 'string', `${locale} is missing ${field}`);
      assert.ok(copy[field].trim(), `${locale} has empty ${field}`);
    }
    assert.equal(copy.steps.length, 3, `${locale} needs three play steps`);
    assert.equal(copy.faqs.length, 1, `${locale} needs one link privacy FAQ`);
    assert.deepEqual(Object.keys(copy.ui).sort(), uiKeys, `${locale} UI keys differ from English`);
    assert.ok(copy.ui.fullscreen, `${locale} lacks the full-screen label`);
    assert.ok(copy.ui.linkWarning, `${locale} lacks the answer-in-link disclosure`);
    assert.ok(!JSON.stringify(copy).includes('TODO'), `${locale} contains placeholder copy`);
    if (locale !== 'en') {
      assert.notEqual(copy.name, english.name, `${locale} uses the English game name`);
      assert.notEqual(copy.summary, english.summary, `${locale} uses the English summary`);
    }
  }
});

test('every locale has ready puzzles without repeated words, short enough for a phone tile', () => {
  assert.equal(readdirSync(packDir).length, localeIds.length);
  for (const locale of localeIds) {
    const pack = packFor(locale);
    assert.equal(pack.groups.length, 8, `${locale} needs eight everyday groups`);
    const words = pack.groups.flatMap((group) => group.words);
    assert.equal(words.length, 40, `${locale} needs five words per group`);
    assert.equal(new Set(words.map(normalized)).size, 40, `${locale} repeats a word`);
    assert.equal(new Set(pack.groups.map(({ label }) => normalized(label))).size, 8, locale);
    for (const word of [...words, ...(pack.puzzles ?? []).flat().flatMap((group) => group.words)]) {
      assert.ok([...word].length <= 16, `${locale}: ${word} is too long`);
    }
    if (locale !== 'en') assert.notDeepEqual(pack.groups, packFor('en').groups, locale);
    for (let seed = 0; seed < 20; seed++) {
      const { puzzle } = nextReadyPuzzle(
        pack,
        seed,
        pack.puzzles?.map((_, index) => index),
      );
      assert.equal(createGame(puzzle).wordOrder.length, 16);
    }
    for (const puzzle of pack.puzzles ?? []) createPuzzle(1, puzzle);
  }
});

test('ready puzzles are seeded, and finished ones come once each before the everyday groups', () => {
  const pack = packFor('en');
  const total = pack.puzzles!.length;
  assert.ok(total >= 10);
  assert.deepEqual(nextReadyPuzzle(pack, 5), nextReadyPuzzle(pack, 5));
  let played: readonly number[] = [];
  const firstLabels = new Set<string>();
  for (let round = 0; round < total; round++) {
    const next = nextReadyPuzzle(pack, round, played);
    played = next.played;
    firstLabels.add(next.puzzle.groups[0].label);
  }
  assert.equal(new Set(played).size, total);
  assert.equal(firstLabels.size, total);
  const everyday = nextReadyPuzzle(pack, 99, played);
  assert.equal(everyday.played, played);
  const labels = pack.groups.map(({ label }) => label);
  for (const group of everyday.puzzle.groups) assert.ok(labels.includes(group.label));
  assert.deepEqual(nextReadyPuzzle({ groups: pack.groups }, 3).played, []);
});

test('the page is named and titled as a game people can play', () => {
  for (const locale of localeIds) {
    const copy = copyFor(locale);
    assert.ok([...copy.title].length <= 65, `${locale} title is too long`);
    assert.ok([...copy.description].length <= 170, `${locale} description is too long`);
    assert.equal(copy.ui.gameName, copy.name, locale);
    assert.ok(
      !/[Cc]onnections|New York Times|\bNYT\b/.test(JSON.stringify(copy)),
      `${locale} uses a brand`,
    );
  }
  assert.match(copyFor('en').title, /^Word Grouping Game/);
});

const DAY = dayNumber(new Date(2026, 11, 24, 12));

/** Three words of one open group and one of another. */
function chooseWrong(state: ReturnType<typeof createGame>) {
  const open = state.wordOrder.map((_, position) => position);
  const [first, second] = [0, 1, 2, 3]
    .filter((group) => !state.solvedGroups.includes(group))
    .map((group) => open.filter((position) => wordAt(state, position).groupIndex === group));
  return [...first.slice(0, 3), second[0]].reduce(toggleWord, state);
}

/** Play a day. Each step is a group index, or -1 for a wrong group. */
function playDay(record: DailyRecord, day: number, steps: number[], pack = dailyFor('en')) {
  let game = resumeDaily(pack, day, record);
  for (const step of steps) {
    game = step < 0 ? chooseWrong(game) : chooseGroup(game, step);
    const { selected } = game;
    game = checkSelection(game).state;
    record = recordGuess(record, day, pack.puzzles.length, selected, game);
  }
  return { record, game };
}

test('daily puzzles exist only where a month of them is ready, and none repeats in that month', () => {
  assert.deepEqual(dailyLocales.sort(), [
    'de',
    'en',
    'es-419',
    'es-es',
    'fr',
    'it',
    'nl',
    'pl',
    'pt-br',
    'pt-pt',
    'ru',
    'sv',
    'tr',
  ]);
  const copy = JSON.parse(
    readFileSync(new URL('../src/apps/word-group-maker/daily-copy.json', import.meta.url), 'utf8'),
  ) as Record<string, DailyCopy>;
  assert.deepEqual(Object.keys(copy).sort(), dailyLocales);
  for (const locale of dailyLocales) {
    assert.deepEqual(Object.keys(copy[locale]), Object.keys(copy.en), `${locale} label keys`);
    assert.ok(
      Object.values(copy[locale]).every((label) => label.trim()),
      `${locale} has no label`,
    );
    const { puzzles } = dailyFor(locale);
    assert.ok(puzzles.length >= 30, `${locale} needs at least 30 daily puzzles`);
    const ready = (packFor(locale).puzzles ?? []).map((puzzle) =>
      puzzle.map(({ words }) => [...words].sort().join()).sort(),
    );
    const groupKeys = new Set<string>();
    for (const [index, puzzle] of puzzles.entries()) {
      createPuzzle(1, puzzle);
      const words = puzzle.flatMap((group) => group.words);
      for (const word of words) {
        assert.ok([...word].length <= 13, `${locale} ${index + 1}: ${word} is too long`);
      }
      for (const { label, words: groupWords } of puzzle) {
        groupKeys.add(groupWords.map(normalized).sort().join());
        const parts = normalized(label).split(/[^\p{L}]+/u);
        for (const word of words) {
          assert.ok(!parts.includes(normalized(word)), `${locale} ${index + 1}: ${label} has ${word}`);
        }
      }
      const key = puzzle.map(({ words: own }) => [...own].sort().join()).sort();
      assert.ok(!ready.some((other) => other.join('|') === key.join('|')), `${locale} ${index + 1}`);
    }
    assert.equal(groupKeys.size, puzzles.length * 4, `${locale} repeats a group`);
  }
});

test('a daily puzzle is fixed by its date and changes at local midnight', () => {
  const pack = dailyFor('en');
  assert.equal(dayNumber(new Date(2026, 11, 24, 0, 0)), DAY);
  assert.equal(dayNumber(new Date(2026, 11, 24, 23, 59)), DAY);
  assert.equal(dayNumber(new Date(2026, 11, 25, 0, 0)), DAY + 1);
  assert.equal(puzzleNumber(DAY), 1);
  assert.equal(puzzleNumber(DAY + 40), 41);
  assert.equal(puzzleNumber(DAY - 3), 1);
  assert.deepEqual(dailyPuzzle(pack, DAY), dailyPuzzle(pack, DAY));
  const month = Array.from({ length: 30 }, (_, day) =>
    dailyPuzzle(pack, DAY + day).groups[0].words.join(),
  );
  assert.equal(new Set(month).size, 30);
  const orders = Array.from({ length: 30 }, (_, day) =>
    createGame(dailyPuzzle(pack, DAY + day)).wordOrder.join(),
  );
  assert.equal(new Set(orders).size, 30);
  dailyPuzzle(pack, DAY - 45); // A clock set in the past still gets a puzzle.
});

test('the daily round continues after a reload and cannot be played twice', () => {
  const started = playDay(emptyDailyRecord, DAY, [2, -1]);
  const saved = parseDailyRecord(JSON.stringify(started.record));
  assert.deepEqual(saved, started.record);
  assert.deepEqual(resumeDaily(dailyFor('en'), DAY, saved), started.game);
  assert.equal(saved.finished, false);

  const done = playDay(saved, DAY, [0, 1, 3]);
  assert.equal(done.game.status, 'won');
  assert.equal(done.record.finished, true);
  assert.equal(resumeDaily(dailyFor('en'), DAY, done.record).status, 'won');
  assert.equal(resumeDaily(dailyFor('en'), DAY + 1, done.record).status, 'playing');
  assert.equal(resumeDaily(dailyFor('en'), DAY, { ...done.record, size: 31 }).status, 'playing');
});

test('the streak counts solved days in a row and ends with a loss or a missed day', () => {
  const win = [0, 1, 2, 3];
  let record = playDay(emptyDailyRecord, DAY, win).record;
  record = playDay(record, DAY + 1, [-1, ...win]).record;
  record = playDay(record, DAY + 2, win).record;
  assert.equal(currentStreak(record, DAY + 2), 3);
  assert.equal(currentStreak(record, DAY + 3), 3, 'today can still be played');
  assert.equal(currentStreak(record, DAY + 4), 0, 'a day was missed');
  const late = playDay(record, DAY + 4, win).record;
  assert.deepEqual([late.streak, late.best], [1, 3]);
  const lost = playDay(record, DAY + 3, [0, -1, -1, 1, -1, -1]);
  assert.equal(lost.game.status, 'lost');
  assert.equal(lost.record.finished, true);
  assert.deepEqual([currentStreak(lost.record, DAY + 3), lost.record.best], [0, 3]);
  // New puzzles added on the same day must not count that day twice or take it back.
  const { game } = playDay(emptyDailyRecord, DAY + 2, win);
  assert.equal(recordGuess(record, DAY + 2, 31, [0, 1, 2, 3], game).streak, 3);
  const { game: lostGame } = playDay(emptyDailyRecord, DAY + 2, [-1, -1, -1, -1]);
  assert.equal(recordGuess(record, DAY + 2, 31, [0, 1, 2, 3], lostGame).streak, 3);
});

test('the shared result shows the round without any words', () => {
  const { record, game } = playDay(emptyDailyRecord, DAY, [1, -1, 0, 3, 2]);
  const rows = resultRows(game, record.guesses);
  assert.deepEqual(rows[0], '🟪🟪🟪🟪');
  assert.equal(rows[1].length, rows[0].length);
  assert.equal(new Set(rows[1]).size, new Set('🟩🟧').size);
  assert.deepEqual(rows.slice(2), ['🟩🟩🟩🟩', '🟦🟦🟦🟦', '🟧🟧🟧🟧']);
});

test('damaged daily storage gives a clean record', () => {
  const { record } = playDay(emptyDailyRecord, DAY, [0, -1]);
  for (const saved of [
    null,
    '',
    '{',
    '[]',
    '7',
    JSON.stringify({ ...record, guesses: [[0, 1, 2, 16]] }),
    JSON.stringify({ ...record, guesses: [[0, 0, 1, 2]] }),
    JSON.stringify({ ...record, guesses: Array(8).fill([0, 1, 2, 3]) }),
    JSON.stringify({ ...record, streak: 2, best: 1 }),
    JSON.stringify({ ...record, day: -1 }),
    JSON.stringify({ ...record, finished: 'yes' }),
  ]) {
    assert.deepEqual(parseDailyRecord(saved), emptyDailyRecord, String(saved));
  }
  // Well-formed guesses that no round allows: five times the same solved group.
  const guess = record.guesses[0];
  const impossible = { ...record, guesses: [guess, guess] };
  const resumed = resumeDaily(dailyFor('en'), DAY, impossible);
  assert.equal(resumed.status, 'playing');
  assert.ok(resumed.solvedGroups.length <= 1);
});
