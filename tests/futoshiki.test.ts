import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dailyNumber,
  dailyPuzzleOf,
  futoshiki,
  packMarks,
  readyHint,
  unpackMarks,
} from '../src/apps/futoshiki/puzzle.ts';
import {
  clashesOf,
  createPuzzle,
  fitsIn,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  startMarks,
  toggleNote,
  write,
  type Marks,
  type Puzzle,
} from '../src/apps/futoshiki/rules.ts';
import { bitOf, digitsIn, freeOf, solve } from '../src/apps/futoshiki/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 1);

/** Every finished board, found by trying all digits; it shares no code with the solver. */
function solutionsOf({ size, signs, givens }: Puzzle, atMost = 2): number[][] {
  const found: number[][] = [];
  const digits = [...givens];
  const used = Array.from({ length: size * 2 }, () => new Set<number>());
  const linesAt = (cell: number) => [used[Math.floor(cell / size)], used[size + (cell % size)]];
  for (const [cell, digit] of digits.entries()) {
    if (digit) for (const line of linesAt(cell)) line.add(digit);
  }
  const larger = digits.map((_, cell) =>
    signs.filter(({ low }) => low === cell).map(({ high }) => high),
  );
  const smaller = digits.map((_, cell) =>
    signs.filter(({ high }) => high === cell).map(({ low }) => low),
  );
  const optionsAt = (cell: number) => {
    const [row, column] = linesAt(cell);
    const fine: number[] = [];
    for (let digit = 1; digit <= size; digit++) {
      if (row.has(digit) || column.has(digit)) continue;
      // An empty cell beyond a sign still needs room for a larger or a smaller digit.
      if (larger[cell].some((other) => (digits[other] || size) <= digit)) continue;
      if (smaller[cell].some((other) => (digits[other] || 1) >= digit)) continue;
      fine.push(digit);
    }
    return fine;
  };
  const visit = () => {
    if (found.length >= atMost) return;
    // The cell with the fewest digits first, or this takes minutes.
    let best: { cell: number; options: number[] } | null = null;
    for (const [cell, digit] of digits.entries()) {
      if (digit || best?.options.length === 0) continue;
      const options = optionsAt(cell);
      if (!best || options.length < best.options.length) best = { cell, options };
    }
    if (!best) {
      found.push([...digits]);
      return;
    }
    const { cell, options } = best;
    for (const digit of options) {
      digits[cell] = digit;
      for (const line of linesAt(cell)) line.add(digit);
      visit();
      for (const line of linesAt(cell)) line.delete(digit);
    }
    digits[cell] = 0;
  };
  visit();
  return found;
}

const filled = (puzzle: Puzzle): Marks => ({ ...startMarks(puzzle), digits: puzzle.solution });

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/futoshiki.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; givens: string; signs: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, givens, signs, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(puzzle.givens.join(''), givens);
    assert.equal(puzzle.signs.map(({ low, high }) => `${low}<${high}`).join(' '), signs);
    assert.equal(puzzle.solution.join(''), solution);
  }
});

test('every finished board has each digit once in a line, and every sign is true', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const { size, lines, signs, givens, solution } = createPuzzle(kind, seed);
      assert.equal(solution.length, size * size);
      assert.equal(lines.length, size * 2);
      for (const line of lines) {
        assert.deepEqual(
          line.map((cell) => solution[cell]).toSorted(),
          Array.from({ length: size }, (_, index) => index + 1),
        );
      }
      for (const { low, high } of signs) {
        const [first, second] = [Math.min(low, high), Math.max(low, high)];
        const isBeside = second === first + 1 && second % size > 0;
        assert.ok(isBeside || second === first + size);
        assert.ok(solution[low] < solution[high]);
      }
      assert.ok(signs.length >= size - 1, 'the signs make the puzzle');
      assert.ok(givens.every((digit, cell) => !digit || digit === solution[cell]));
      assert.ok(givens.filter(Boolean).length < solution.length / 3);
    }
  }
});

test('a search that tries everything finds exactly one solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds.slice(0, 5)) {
      const puzzle = createPuzzle(kind, seed);
      assert.deepEqual(solutionsOf(puzzle), [[...puzzle.solution]], `${kind}/${seed}`);
    }
  }
});

test('easy never needs a whole line, hard does', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const isSimple = solve(puzzle, puzzle.givens, false).digits.every(Boolean);
      assert.equal(isSimple, kinds[kind].level === 'easy', `${kind}/${seed}`);
      const { digits, lineSteps } = solve(puzzle, puzzle.givens, true);
      assert.deepEqual(digits, [...puzzle.solution]);
      assert.ok(lineSteps >= kinds[kind].lineSteps);
    }
  }
});

test('hints alone finish every puzzle, also from the middle, and each reason is true', () => {
  const met = new Set<string>();
  for (const kind of allKinds) {
    // From the start, the last three need a pair in the larger hard puzzles.
    for (const seed of [...seeds.slice(0, 3), 23_757, 31_676, 95_028]) {
      const puzzle = createPuzzle(kind, seed);
      const { size, lines, signs } = puzzle;
      // Some digits are there already, as a player might have written them.
      const some = puzzle.solution.map((digit, cell) =>
        seed > 23_000 || (cell * 7 + seed) % 6 ? puzzle.givens[cell] : digit,
      );
      let marks: Marks = { ...startMarks(puzzle), digits: some };
      for (let step = 0; step < 60; step++) {
        const hint = readyHint(puzzle, marks);
        if (!hint) break;
        met.add(hint.reason);
        assert.equal(hint.digit, puzzle.solution[hint.cell]);
        const fits = fitsIn(puzzle, marks, hint);
        const shown = (cell: number) =>
          marks.digits[cell] ? [marks.digits[cell]] : digitsIn(fits.get(cell)!);
        const free = digitsIn(freeOf(puzzle, marks.digits)[hint.cell]);
        const shared = lines.filter((line) => line.includes(hint.cell));
        if (hint.reason === 'last') assert.deepEqual(free, [hint.digit]);
        if (hint.reason === 'sign') {
          // Only what the player sees: the free digits here and the digits beside the signs.
          const left = free.filter((digit) =>
            signs.every(({ low, high }) =>
              low === hint.cell
                ? shown(high).some((other) => other > digit)
                : high !== hint.cell || shown(low).some((other) => other < digit),
            ),
          );
          assert.deepEqual(left, [hint.digit]);
        }
        if (hint.reason === 'place') {
          assert.ok(shared.some((line) => hint.cells.every((cell) => line.includes(cell))));
          assert.equal(hint.cells.length, size - 1);
          assert.ok(hint.cells.every((cell) => !shown(cell).includes(hint.digit)));
        }
        if (hint.reason === 'pair') {
          const [one, two] = hint.cells.map(shown);
          assert.equal(one.length, 2);
          assert.deepEqual(one, two);
          assert.ok(shared.some((line) => hint.cells.every((cell) => line.includes(cell))));
          // Without the pair, only the hinted digit is left of those that the cell itself shows.
          assert.deepEqual(
            shown(hint.cell).filter((digit) => !one.includes(digit)),
            [hint.digit],
          );
          assert.ok(shown(hint.cell).length > 1);
        }
        marks = futoshiki.applyHint(marks, hint);
      }
      assert.ok(isSolved(puzzle, marks), `${kind}/${seed}`);
    }
  }
  assert.deepEqual([...met].sort(), ['last', 'pair', 'place', 'sign']);
});

test('a wrong digit is the first hint, and carrying it out takes the digit away', () => {
  const puzzle = createPuzzle(2, 1);
  const cell = puzzle.givens.indexOf(0);
  const marks = write(puzzle, startMarks(puzzle), cell, (puzzle.solution[cell] % 5) + 1);
  assert.deepEqual(hintFor(puzzle, marks), { reason: 'wrong', cell, digit: 0, cells: [] });
  assert.equal(readyHint(puzzle, marks)!.after.digits[cell], 0);
  assert.equal(hintFor(puzzle, filled(puzzle)), null);
});

test('a digit leaves the notes of its row and column, and the same digit again goes away', () => {
  const puzzle: Puzzle = { ...createPuzzle(2, 1), givens: Array(25).fill(0) };
  let marks = startMarks(puzzle);
  for (const cell of puzzle.givens.keys()) {
    marks = toggleNote(toggleNote(marks, cell, 2), cell, 3);
  }
  const written = write(puzzle, marks, 7, 2);
  for (const cell of puzzle.givens.keys()) {
    const isNear = cell !== 7 && (cell % 5 === 2 || Math.floor(cell / 5) === 1);
    assert.equal(written.notes[cell], isNear ? bitOf(3) : bitOf(2) | bitOf(3));
  }
  assert.equal(write(puzzle, written, 7, 2).digits[7], 0);
  assert.equal(write(puzzle, written, 7, 0).digits[7], 0);
  // Erasing an empty cell takes its notes; a filled cell gets none.
  assert.equal(write(puzzle, marks, 1, 0).notes[1], 0);
  assert.equal(toggleNote(written, 7, 1), written);
  assert.equal(marks.digits[7], 0, 'the old marks never change');
});

test('a digit of the puzzle itself never changes', () => {
  const puzzle = seeds.map((seed) => createPuzzle(4, seed)).find(({ givens }) => givens.some(Boolean))!;
  const cell = puzzle.givens.findIndex(Boolean);
  const start = startMarks(puzzle);
  assert.equal(write(puzzle, start, cell, 0), start);
  assert.equal(write(puzzle, start, cell, puzzle.givens[cell]), start);
  assert.equal(toggleNote(start, cell, 1), start);
});

test('a digit twice in a line and a sign that cannot be true are shown', () => {
  const net = {
    size: 4,
    lines: createPuzzle(0, 1).lines,
    signs: [
      { low: 0, high: 1 },
      { low: 6, high: 2 },
    ],
  };
  const at = (written: Record<number, number>) => {
    const digits = Array.from({ length: 16 }, (_, cell) => written[cell] ?? 0);
    const { cells, signs } = clashesOf(net, { digits, notes: [] });
    return [[...cells].toSorted((one, two) => one - two), [...signs]];
  };
  assert.deepEqual(at({}), [[], []]);
  assert.deepEqual(at({ 0: 2, 1: 3 }), [[], []]);
  assert.deepEqual(at({ 0: 3, 1: 2 }), [[], [0]]);
  assert.deepEqual(at({ 0: 2, 3: 2, 12: 2 }), [[0, 3, 12], []]);
  // Nothing is larger than 4 or smaller than 1, so one digit is enough to see it.
  assert.deepEqual(at({ 0: 4 }), [[], [0]]);
  assert.deepEqual(at({ 2: 1 }), [[], [1]]);
  // The two cells of a sign share a line, so equal digits are already shown as twice.
  assert.deepEqual(at({ 0: 2, 1: 2 }), [[0, 1], [0]]);
});

test('stored marks come back, and damaged ones are refused', () => {
  const puzzle = seeds.map((seed) => createPuzzle(7, seed)).find(({ givens }) => givens.some(Boolean))!;
  const { givens } = puzzle;
  const [one, two] = [...givens.keys()].filter((cell) => !givens[cell]);
  const marks = toggleNote(write(puzzle, startMarks(puzzle), one, 4), two, 7);
  assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
  assert.deepEqual(unpackMarks(puzzle, packMarks(startMarks(puzzle))), startMarks(puzzle));
  assert.ok(packMarks(marks).length < 1_000);
  const start = givens.join('');
  for (const bad of ['', '0', `${start}0`, `${start}.`, `${start}.0`, `${start}.${start}`]) {
    assert.equal(unpackMarks(puzzle, bad), null, bad);
  }
  assert.equal(unpackMarks(puzzle, '0'.repeat(49)), null, 'without the digits of the puzzle');
  assert.equal(unpackMarks(puzzle, start.replace('0', '8')), null, 'a digit that is too large');
  assert.equal(unpackMarks(puzzle, start.replace('0', 'x')), null);
  assert.equal(unpackMarks(puzzle, `${start}.${'zz'.repeat(49)}`), null);
});

test('the daily puzzle is hard at the weekend and different every day', () => {
  const thursday = dayNumber(new Date(2026, 11, 31, 12));
  assert.equal(dailyNumber(thursday), 1);
  assert.equal(dailyPuzzleOf(thursday).kind, kindOf(6, 'easy'));
  assert.equal(dailyPuzzleOf(thursday + 1).kind, kindOf(6, 'easy'));
  assert.equal(dailyPuzzleOf(thursday + 2).kind, kindOf(6, 'hard'));
  assert.equal(dailyPuzzleOf(thursday + 3).kind, kindOf(6, 'hard'));
  assert.equal(dailyPuzzleOf(thursday + 4).kind, kindOf(6, 'easy'));
  const month = Array.from({ length: 30 }, (_, index) => dailyPuzzleOf(thursday + index).seed);
  assert.equal(new Set(month).size, 30);
});

test('an unknown size or seed is refused', () => {
  for (const kind of [-1, kinds.length, 0.5, Number.NaN]) {
    assert.throws(() => createPuzzle(kind, 1), RangeError);
  }
  for (const seed of [-1, 2 ** 32, 1.5]) assert.throws(() => createPuzzle(0, seed), RangeError);
});
