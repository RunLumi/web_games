import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  codeBreaker,
  dailyNumber,
  dailyPuzzleOf,
  LINK_PREFIX,
  madeFragment,
  packMarks,
  unpackMarks,
} from '../src/apps/code-breaker/puzzle.ts';
import {
  answerTo,
  check,
  clashOf,
  cluesOf,
  codesOf,
  createPuzzle,
  emptyDraft,
  hintFor,
  isCode,
  isSame,
  isSolved,
  kindOf,
  kinds,
  MAX_GUESSES,
  possibleCodes,
  put,
  seedFor,
  startMarks,
  suggest,
  type Code,
  type Marks,
} from '../src/apps/code-breaker/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { readChallenge } from '../src/lib/game/solo-saves.ts';

const allKinds = kinds.map((_, kind) => kind);
const row = (text: string): Code => [...text].map(Number);
/** A code that is not the answer. */
const wrongFor = (kind: number, code: Code) => codesOf(kind).find((other) => !isSame(other, code))!;

/** The answer worked out by crossing out pairs; it shares no code with the rules. */
function slowAnswer(code: Code, guess: Code) {
  const left = [...code] as (number | null)[];
  const open = [...guess] as (number | null)[];
  let placed = 0;
  let misplaced = 0;
  for (const place of code.keys()) {
    if (left[place] !== open[place]) continue;
    placed++;
    left[place] = open[place] = null;
  }
  for (const symbol of open) {
    const at = symbol === null ? -1 : left.indexOf(symbol);
    if (at < 0) continue;
    misplaced++;
    left[at] = null;
  }
  return { placed, misplaced };
}

test('a seed always gives the same code, also in links already sent', () => {
  const fixture = JSON.parse(readFileSync('tests/fixtures/code-breaker.json', 'utf8')) as Record<
    string,
    string
  >;
  assert.ok(Object.keys(fixture).length >= 12);
  for (const [key, code] of Object.entries(fixture)) {
    const [kind, seed] = key.split(':').map(Number);
    assert.equal(createPuzzle(kind, seed).code.join(''), code, key);
  }
  assert.throws(() => createPuzzle(kinds.length, 1), RangeError);
});

test('each level has every code once', () => {
  assert.deepEqual(
    allKinds.map((kind) => codesOf(kind).length),
    [6 * 5 * 4 * 3, 6 ** 4, 8 ** 5, 10 * 9 * 8 * 7],
  );
  for (const kind of allKinds) {
    const codes = codesOf(kind);
    assert.equal(new Set(codes.map((code) => code.join(''))).size, codes.length);
    assert.ok(codes.every((code) => isCode(kind, code)));
  }
});

test('an answer counts each symbol of the code once', () => {
  const cases: [string, string, number, number][] = [
    ['0123', '0123', 4, 0],
    ['0123', '3210', 0, 4],
    ['0123', '4545', 0, 0],
    ['0132', '0245', 1, 1],
    // A colour guessed twice is counted once when the code has it once.
    ['0123', '0044', 1, 0],
    ['1203', '0044', 0, 1],
    ['0011', '1100', 0, 4],
    ['0011', '0101', 2, 2],
    ['0001', '1110', 0, 2],
    ['00112', '01012', 3, 2],
  ];
  for (const [code, guess, placed, misplaced] of cases) {
    assert.deepEqual(answerTo(row(code), row(guess)), { placed, misplaced }, `${code} ${guess}`);
  }
  for (const kind of allKinds) {
    const codes = codesOf(kind);
    for (let at = 0; at < 3_000; at++) {
      const code = codes[(at * 7919) % codes.length];
      const guess = codes[(at * 104_729 + 13) % codes.length];
      const answer = answerTo(code, guess);
      assert.deepEqual(answer, slowAnswer(code, guess), `${code} ${guess}`);
      assert.deepEqual(answer, answerTo(guess, code));
    }
  }
});

test('codes that can still be right always include the real one, and get fewer', () => {
  for (const kind of allKinds) {
    const { code } = createPuzzle(kind, 77);
    const guesses = [3, 50, 200].map((at) => codesOf(kind)[at]);
    let before = codesOf(kind).length;
    for (let count = 1; count <= guesses.length; count++) {
      const clues = cluesOf({ code }, guesses.slice(0, count));
      const possible = possibleCodes(kind, clues);
      assert.ok(possible.some((one) => isSame(one, code)));
      assert.ok(possible.length <= before);
      assert.equal(clashOf(clues, code), -1);
      before = possible.length;
    }
  }
  const clash = cluesOf({ code: row('0123') }, [row('4544'), row('0145')]);
  assert.equal(clashOf(clash, row('4012')), 0);
  assert.equal(clashOf(clash, row('0231')), 1);
});

test('hints alone break every code in few guesses, quickly', () => {
  for (const kind of allKinds) {
    for (let seed = 1; seed <= 25; seed++) {
      const puzzle = createPuzzle(kind, seed * 7919);
      let marks = startMarks(puzzle);
      while (!isSolved(puzzle, marks)) {
        const hint = hintFor(puzzle, marks)!;
        assert.equal(hint.reason, 'code');
        marks = hint.after;
        assert.ok(marks.guesses.length <= 9, `${kind}:${puzzle.seed}`);
      }
      assert.equal(hintFor(puzzle, marks), null);
    }
  }
});

test('a hint uses only what the player can see', () => {
  for (const kind of allKinds) {
    const guess = codesOf(kind)[7];
    const { code } = createPuzzle(kind, 5);
    const clues = cluesOf({ code }, [guess]);
    // Every code with the same answer leads to the same suggestion.
    const twins = possibleCodes(kind, clues).slice(0, 5);
    for (const twin of twins) {
      const marks = { guesses: [guess], draft: emptyDraft(kind) };
      const hint = hintFor({ kind, seed: 5, code: twin }, marks)!;
      assert.deepEqual(hint.code, suggest(kind, clues, 5));
    }
  }
  assert.equal(suggest(0, [{ guess: row('0123'), answer: { placed: 3, misplaced: 1 } }]), null);
});

test('a hint judges a full row: it fits, or it contradicts an answer', () => {
  const kind = kindOf('medium');
  const puzzle = { kind, seed: 1, code: row('0123') };
  const guesses = [row('4455'), row('0011')];
  const fits = hintFor(puzzle, { guesses, draft: row('0123') })!;
  assert.deepEqual([fits.reason, fits.row], ['fits', null]);
  assert.ok(isSolved(puzzle, fits.after));
  const clash = hintFor(puzzle, { guesses, draft: row('0444') })!;
  assert.deepEqual([clash.reason, clash.row], ['clash', 0]);
  assert.deepEqual(clash.after, { guesses, draft: emptyDraft(kind) });
  // Half a row is not judged; a whole code is shown instead.
  const half = hintFor(puzzle, { guesses, draft: [4, null, null, null] })!;
  assert.equal(half.reason, 'code');
});

test('a row is filled, corrected and checked only when it is full', () => {
  const easy = kindOf('easy');
  let draft = put(easy, emptyDraft(easy), 0, 3);
  assert.deepEqual(draft, [3, null, null, null]);
  // Where nothing repeats, a used colour moves.
  draft = put(easy, draft, 2, 3);
  assert.deepEqual(draft, [null, null, 3, null]);
  assert.deepEqual(put(easy, draft, 2, null), emptyDraft(easy));
  const medium = kindOf('medium');
  assert.deepEqual(put(medium, [3, null, null, null], 2, 3), [3, null, 3, null]);

  const unfinished: Marks = { guesses: [], draft };
  assert.equal(check(easy, unfinished), unfinished);
  const checked = check(easy, { guesses: [], draft: row('0123') });
  assert.deepEqual(checked, { guesses: [row('0123')], draft: emptyDraft(easy) });
  const full = { guesses: Array.from({ length: MAX_GUESSES }, () => row('0123')), draft: row('0124') };
  assert.equal(check(easy, full), full);
});

test('every code a player makes has a seed, and its link opens that code', () => {
  for (const kind of allKinds) {
    const codes = codesOf(kind);
    for (const code of [codes[0], codes[codes.length >> 1], codes.at(-1)!]) {
      const seed = seedFor(kind, code, 123_456_789);
      assert.deepEqual(createPuzzle(kind, seed).code, code);
      // The search goes on from the start after the last seed.
      assert.deepEqual(createPuzzle(kind, seedFor(kind, code, 0xffff_ffff)).code, code);
      const link = readChallenge(LINK_PREFIX, madeFragment(kind, code, 5), kinds.length, true)!;
      assert.deepEqual(createPuzzle(link.kind, link.seed).code, code);
      assert.deepEqual([link.turns, link.time, link.hints], [0, 0, 0]);
    }
  }
  assert.throws(() => seedFor(0, row('0011'), 1), RangeError);
  assert.throws(() => seedFor(0, row('012'), 1), RangeError);
});

test('stored rows come back, and damaged ones do not', () => {
  for (const kind of allKinds) {
    const puzzle = createPuzzle(kind, 9);
    const { code } = puzzle;
    const wrong = wrongFor(kind, code);
    const states: Marks[] = [
      startMarks(puzzle),
      { guesses: [wrong, wrong], draft: put(kind, emptyDraft(kind), 1, 2) },
      { guesses: [wrong, code], draft: emptyDraft(kind) },
    ];
    for (const marks of states) assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
    const after = { guesses: [code, wrong], draft: emptyDraft(kind) };
    assert.equal(unpackMarks(puzzle, packMarks(after)), null, 'a guess after the right code');
  }
  const easy = createPuzzle(0, 9);
  const longest = { guesses: Array.from({ length: MAX_GUESSES }, () => [7, 7, 7, 7, 7]), draft: [] };
  assert.ok(packMarks(longest).length <= 1_000, 'the storage keeps at most 1,000 signs');
  for (const text of [
    '',
    '.',
    '.---',
    '.-----',
    '.6---',
    '.00--',
    '.x---',
    '0123',
    '012.----',
    '0012.----',
    '0126.----',
    '0123,.----',
    '0123.----.',
    `${Array.from({ length: MAX_GUESSES + 1 }, () => '0123').join()}.----`,
  ]) {
    assert.equal(unpackMarks(easy, text), null, text);
  }
});

test('the daily code is the same for everyone, hard at the weekend', () => {
  const friday = dayNumber(new Date(2026, 11, 25));
  assert.equal(dailyNumber(friday), 1);
  const levels = Array.from({ length: 7 }, (_, day) => kinds[dailyPuzzleOf(friday + day).kind].level);
  assert.deepEqual(levels, ['medium', 'hard', 'hard', 'medium', 'medium', 'medium', 'medium']);
  const seeds = Array.from({ length: 400 }, (_, day) => dailyPuzzleOf(friday + day).seed);
  assert.equal(new Set(seeds).size, seeds.length);
  assert.equal(codeBreaker.turnsOf!({ guesses: [row('0123')], draft: [] }), 1);
});
