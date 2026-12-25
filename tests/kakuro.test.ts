import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dailyNumber,
  dailyPuzzleOf,
  kakuro,
  packMarks,
  readyHint,
  unpackMarks,
} from '../src/apps/kakuro/puzzle.ts';
import {
  createPuzzle,
  fitsIn,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  startMarks,
  stateOf,
  toggleNote,
  waysOf,
  write,
  type Marks,
  type Puzzle,
} from '../src/apps/kakuro/rules.ts';
import { bitOf, digitsIn, solve } from '../src/apps/kakuro/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
/** Enough seeds to meet every reason, few enough to stay quick. */
const seeds = Array.from({ length: 8 }, (_, index) => index * 7919 + 1);

/** Every finished board, found by trying all digits; it shares no code with the solver. */
function solutionsOf({ runs, runsOf, cells }: Puzzle, atMost = 2): number[][] {
  const found: number[][] = [];
  const digits = cells.map(() => 0);
  const left = runs.map(({ sum }) => sum);
  const open = runs.map((run) => run.cells.length);
  const used = runs.map(() => new Set<number>());
  /** Smallest and largest sum of some different digits that are still free. */
  const canFinish = (run: number) => {
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => !used[run].has(digit));
    if (free.length < open[run]) return false;
    const total = (some: number[]) => some.reduce((sum, digit) => sum + digit, 0);
    const low = total(free.slice(0, open[run]));
    const high = total(open[run] ? free.slice(-open[run]) : []);
    return left[run] >= low && left[run] <= high;
  };
  const visit = (cell: number) => {
    if (found.length >= atMost) return;
    if (cell === cells.length) {
      found.push([...digits]);
      return;
    }
    const mine = runsOf[cell];
    for (let digit = 1; digit <= 9; digit++) {
      if (mine.some((run) => used[run].has(digit))) continue;
      for (const run of mine) {
        used[run].add(digit);
        left[run] -= digit;
        open[run]--;
      }
      digits[cell] = digit;
      if (mine.every(canFinish)) visit(cell + 1);
      for (const run of mine) {
        used[run].delete(digit);
        left[run] += digit;
        open[run]++;
      }
    }
  };
  visit(0);
  return found;
}

const filled = (puzzle: Puzzle): Marks => ({ ...startMarks(puzzle), digits: puzzle.solution });

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/kakuro.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; cells: string; sums: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, cells, sums, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(puzzle.cells.map(({ row, column }) => `${row}.${column}`).join(' '), cells);
    assert.equal(puzzle.runs.map(({ sum }) => sum).join(' '), sums);
    assert.equal(puzzle.solution.join(''), solution);
  }
});

test('every board is joined, has no single cells and no digit twice in a sum', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const { width, height, cells, runs, runsOf, solution } = puzzle;
      assert.ok(cells.length >= kinds[kind].cells);
      assert.ok(
        cells.every(({ row, column }) => row > 0 && column > 0 && row < height && column < width),
      );
      for (const { cells: inRun, sum } of runs) {
        assert.ok(inRun.length >= 2 && inRun.length <= kinds[kind].longest);
        const digits = inRun.map((cell) => solution[cell]);
        assert.equal(new Set(digits).size, digits.length);
        assert.equal(
          digits.reduce((all, digit) => all + digit, 0),
          sum,
        );
      }
      // Rows and columns lead from the first cell to every other one.
      const seen = new Set([0]);
      for (const cell of seen) {
        for (const run of runsOf[cell]) for (const other of runs[run].cells) seen.add(other);
      }
      assert.equal(seen.size, cells.length);
      for (const [cell, [across, down]] of runsOf.entries()) {
        assert.ok(runs[across].isRow && runs[across].cells.includes(cell));
        assert.ok(!runs[down].isRow && runs[down].cells.includes(cell));
      }
    }
  }
});

test('a search that tries everything finds exactly one solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds.slice(0, 4)) {
      const puzzle = createPuzzle(kind, seed);
      assert.deepEqual(solutionsOf(puzzle), [[...puzzle.solution]], `${kind}/${seed}`);
    }
  }
});

test('easy never needs a whole sum, hard does', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const simple = solve(puzzle, false).digits.every(Boolean);
      assert.equal(simple, kinds[kind].level === 'easy', `${kind}/${seed}`);
      const { digits, runSteps } = solve(puzzle, true);
      assert.deepEqual(digits, [...puzzle.solution]);
      assert.ok(runSteps >= kinds[kind].runSteps);
    }
  }
});

test('hints alone finish every puzzle, from any correct position, and each reason is true', () => {
  const met = new Set<string>();
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      // Some digits are there already, as a player might have written them.
      const some = puzzle.solution.map((digit, cell) => ((cell * 7 + seed) % 5 ? 0 : digit));
      let marks: Marks = { ...startMarks(puzzle), digits: some };
      for (let step = 0; step < 100; step++) {
        const hint = readyHint(puzzle, marks);
        if (!hint) break;
        met.add(hint.reason);
        assert.equal(hint.digit, puzzle.solution[hint.cell]);
        const { cells } = puzzle.runs[hint.run];
        const empty = cells.filter((cell) => !marks.digits[cell]);
        if (hint.reason === 'last') assert.deepEqual(empty, [hint.cell]);
        if (hint.reason === 'cross') {
          const [across, down] = puzzle.runsOf[hint.cell].map((run) =>
            waysOf(puzzle, marks, run).flat(),
          );
          assert.deepEqual(
            [...new Set(across)].filter((digit) => down.includes(digit)),
            [hint.digit],
          );
        }
        if (hint.reason === 'sum') {
          // Try every way to fill the sum with the digits that the player is shown.
          const fits = fitsIn(puzzle, marks, hint);
          assert.deepEqual([...fits.keys()], empty);
          const rest =
            puzzle.runs[hint.run].sum - cells.reduce((sum, cell) => sum + marks.digits[cell], 0);
          const here = new Set<number>();
          const visit = (index: number, left: number, used: readonly number[]) => {
            if (index === empty.length) {
              if (!left) here.add(used[empty.indexOf(hint.cell)]);
              return;
            }
            for (const digit of digitsIn(fits.get(empty[index])!)) {
              if (!used.includes(digit)) visit(index + 1, left - digit, [...used, digit]);
            }
          };
          visit(0, rest, []);
          assert.deepEqual([...here], [hint.digit]);
        }
        marks = kakuro.applyHint(marks, hint);
      }
      assert.ok(isSolved(puzzle, marks), `${kind}/${seed}`);
    }
  }
  assert.deepEqual([...met].sort(), ['cross', 'last', 'sum']);
});

test('a wrong digit is the first hint, and carrying it out takes the digit away', () => {
  const puzzle = createPuzzle(0, 1);
  const wrong = (puzzle.solution[3] % 9) + 1;
  const marks = write(puzzle, startMarks(puzzle), 3, wrong);
  assert.deepEqual(hintFor(puzzle, marks), {
    reason: 'wrong',
    cell: 3,
    digit: 0,
    run: puzzle.runsOf[3][0],
  });
  assert.equal(readyHint(puzzle, marks)!.after.digits[3], 0);
  assert.equal(hintFor(puzzle, filled(puzzle)), null);
});

test('a digit leaves the notes of both its sums, and the same digit again goes away', () => {
  const puzzle = createPuzzle(2, 1);
  const { runs, runsOf } = puzzle;
  let marks = startMarks(puzzle);
  for (const cell of puzzle.cells.keys()) {
    marks = toggleNote(toggleNote(marks, cell, 5), cell, 6);
  }
  const written = write(puzzle, marks, 0, 5);
  const near = new Set(runsOf[0].flatMap((run) => runs[run].cells));
  for (const cell of puzzle.cells.keys()) {
    const expected = cell > 0 && near.has(cell) ? bitOf(6) : bitOf(5) | bitOf(6);
    assert.equal(written.notes[cell], expected);
  }
  assert.equal(write(puzzle, written, 0, 5).digits[0], 0);
  assert.equal(write(puzzle, written, 0, 0).digits[0], 0);
  // Erasing an empty cell takes its notes; a filled cell gets none.
  assert.equal(write(puzzle, marks, 1, 0).notes[1], 0);
  assert.equal(toggleNote(written, 0, 7), written);
  assert.equal(marks.digits[0], 0, 'the old marks never change');
});

test('a sum shows when it is right and when it cannot work any more', () => {
  const puzzle = createPuzzle(0, 1);
  const start = startMarks(puzzle);
  assert.equal(stateOf(puzzle, start, 0), 'open');
  assert.equal(stateOf(puzzle, filled(puzzle), 0), 'done');
  const [one, two] = puzzle.runs[0].cells;
  assert.equal(stateOf(puzzle, write(puzzle, write(puzzle, start, one, 3), two, 3), 0), 'wrong');
  // Nothing is twice and nothing too large, but the other cells cannot make up the rest.
  const large = puzzle.runs.findIndex(({ cells, sum }) => sum > 10 + 8 * (cells.length - 2));
  const tooLittle = write(puzzle, start, puzzle.runs[large].cells[0], 1);
  assert.equal(stateOf(puzzle, tooLittle, large), 'wrong');
  const short = puzzle.runs.findIndex(({ sum }) => sum < 9);
  const over = write(puzzle, start, puzzle.runs[short].cells[0], 9);
  assert.equal(stateOf(puzzle, over, short), 'wrong');
  assert.deepEqual(waysOf(puzzle, over, short), []);
});

test('the list of ways has every set of digits and nothing else', () => {
  const puzzle = createPuzzle(4, 1);
  for (const [run, { cells, sum }] of puzzle.runs.entries()) {
    const expected = Array.from({ length: 512 }, (_, mask) => digitsIn(mask)).filter(
      (set) => set.length === cells.length && set.reduce((all, digit) => all + digit, 0) === sum,
    );
    const ways = waysOf(puzzle, startMarks(puzzle), run).map((way) => way.join(''));
    assert.deepEqual(ways.toSorted(), expected.map((way) => way.join('')).toSorted());
  }
});

test('stored marks come back, and damaged ones are refused', () => {
  const puzzle = createPuzzle(5, 3);
  const marks = toggleNote(write(puzzle, startMarks(puzzle), 0, 4), 1, 9);
  assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
  assert.deepEqual(unpackMarks(puzzle, packMarks(startMarks(puzzle))), startMarks(puzzle));
  assert.ok(packMarks(marks).length < 1_000);
  const blank = '0'.repeat(puzzle.cells.length);
  for (const bad of ['', '0', `${blank}0`, `${blank}.`, `${blank}.0`, `${blank}.${blank}`]) {
    assert.equal(unpackMarks(puzzle, bad), null, bad);
  }
  assert.equal(unpackMarks(puzzle, `x${blank.slice(1)}`), null);
  assert.equal(unpackMarks(puzzle, `${blank}.${'zz'.repeat(puzzle.cells.length)}`), null);
});

test('the daily puzzle is hard at the weekend and different every day', () => {
  const friday = dayNumber(new Date(2026, 11, 25, 12));
  assert.equal(dailyNumber(friday), 1);
  assert.equal(dailyPuzzleOf(friday).kind, kindOf(8, 'easy'));
  assert.equal(dailyPuzzleOf(friday + 1).kind, kindOf(8, 'hard'));
  assert.equal(dailyPuzzleOf(friday + 2).kind, kindOf(8, 'hard'));
  assert.equal(dailyPuzzleOf(friday + 3).kind, kindOf(8, 'easy'));
  const month = Array.from({ length: 30 }, (_, index) => dailyPuzzleOf(friday + index).seed);
  assert.equal(new Set(month).size, 30);
});

test('an unknown size or seed is refused', () => {
  for (const kind of [-1, kinds.length, 0.5, Number.NaN]) {
    assert.throws(() => createPuzzle(kind, 1), RangeError);
  }
  for (const seed of [-1, 2 ** 32, 1.5]) assert.throws(() => createPuzzle(0, seed), RangeError);
});
