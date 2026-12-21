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

test('word group game copy is complete and machine-draft in all 86 locales', () => {
  const english = copyFor('en');
  const uiKeys = Object.keys(english.ui).sort();
  assert.equal(localeIds.length, 86);
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, 86);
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
