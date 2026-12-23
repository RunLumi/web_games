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
