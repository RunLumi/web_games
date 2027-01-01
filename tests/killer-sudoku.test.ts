import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boxPath, cagePath } from '../src/apps/killer-sudoku/lines.ts';
import {
  dailyNumber,
  dailyPuzzleOf,
  killerSudoku,
  readyHint,
  unpackMarks,
} from '../src/apps/killer-sudoku/puzzle.ts';
import {
  clashesOf,
  createPuzzle,
  fitsIn,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  startMarks,
  stateOf,
  waysOf,
  write,
  type Hint,
  type Puzzle,
} from '../src/apps/killer-sudoku/rules.ts';
import { solve, totalOf } from '../src/apps/killer-sudoku/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { packMarks, toggleNote, type Marks } from '../src/lib/game/digit-marks.ts';
import { digitsIn } from '../src/lib/game/digit-sets.ts';
import { neighboursOf, tintsOf } from '../src/lib/game/sudoku.ts';

const allKinds = kinds.map((_, kind) => kind);
/** Enough seeds to meet every reason, few enough to stay quick. */
const seeds = Array.from({ length: 10 }, (_, index) => index * 7919 + 1);
const puzzles = allKinds.flatMap((kind) => seeds.map((seed) => createPuzzle(kind, seed)));
const nameOf = ({ kind, seed }: Puzzle) => `${kind}/${seed}`;
const filled = (puzzle: Puzzle): Marks => ({ ...startMarks(puzzle), digits: puzzle.solution });

/** The rules written once more, without any code of the game: may this digit stand here? */
function isAllowed(
  { size, cages, cageOf }: Puzzle,
  digits: readonly number[],
  at: number,
  digit: number,
) {
  const [tall, wide] = size === 6 ? [2, 3] : [3, 3];
  const [row, column] = [Math.floor(at / size), at % size];
  for (const [cell, other] of digits.entries()) {
    if (other !== digit || cell === at) continue;
    const [down, right] = [Math.floor(cell / size), cell % size];
    const isSameBox =
      Math.floor(down / tall) === Math.floor(row / tall) &&
      Math.floor(right / wide) === Math.floor(column / wide);
    if (down === row || right === column || isSameBox || cageOf[cell] === cageOf[at]) return false;
  }
  const { cells, sum } = cages[cageOf[at]];
  const others = cells.filter((cell) => cell !== at);
  const left = sum - digit - others.reduce((all, cell) => all + digits[cell], 0);
  const open = others.filter((cell) => !digits[cell]).length;
  // The other cells need different digits that are not in the cage yet.
  const used = new Set([digit, ...others.map((cell) => digits[cell])]);
  const free = Array.from({ length: size }, (_, index) => index + 1).filter((one) => !used.has(one));
  const total = (some: readonly number[]) => some.reduce((all, one) => all + one, 0);
  if (free.length < open) return false;
  return left >= total(free.slice(0, open)) && left <= total(open ? free.slice(-open) : []);
}

const optionsOf = (puzzle: Puzzle, digits: readonly number[], cell: number) =>
  Array.from({ length: puzzle.size }, (_, index) => index + 1).filter((digit) =>
    isAllowed(puzzle, digits, cell, digit),
  );

/** Which digits can be in `open` more cells that need `left`, without the used ones: all ways tried. */
const reach = new Map<number, number>();
function reachOf(size: number, open: number, left: number, used: number): number {
  if (left < 0 || (!open && left)) return -1;
  if (!open) return 0;
  const key = ((used * 50 + left) * 10 + open) * 2 + (size === 9 ? 1 : 0);
  const known = reach.get(key);
  if (known !== undefined) return known;
  let found = -1;
  for (let digit = 1; digit <= size; digit++) {
    if (used & (1 << digit)) continue;
    const rest = reachOf(size, open - 1, left - digit, used | (1 << digit));
    if (rest >= 0) found = Math.max(found, 0) | (1 << digit) | rest;
  }
  reach.set(key, found);
  return found;
}

/** Every finished board, found by trying all digits; it shares no code with the solver. */
function solutionsOf({ size, cages, cageOf, solution }: Puzzle, atMost = 2): number[][] {
  const found: number[][] = [];
  const [tall, wide] = size === 6 ? [2, 3] : [3, 3];
  const digits = solution.map(() => 0);
  const groupsOf = digits.map((_, cell) => {
    const [row, column] = [Math.floor(cell / size), cell % size];
    const box = Math.floor(row / tall) * tall + Math.floor(column / wide);
    return [row, size + column, 2 * size + box];
  });
  const used = Array.from({ length: 3 * size }, () => 0);
  const state = cages.map(({ cells, sum }) => ({ open: cells.length, left: sum, used: 0 }));
  const visit = () => {
    if (found.length >= atMost) return;
    let [best, options, fewest] = [-1, 0, Infinity];
    for (let cell = 0; cell < digits.length; cell++) {
      if (digits[cell]) continue;
      const cage = state[cageOf[cell]];
      const [row, column, box] = groupsOf[cell];
      const can = reachOf(size, cage.open, cage.left, cage.used);
      const free = can < 0 ? 0 : can & ~(used[row] | used[column] | used[box]);
      let count = 0;
      for (let left = free; left; left &= left - 1) count++;
      if (count < fewest) [best, options, fewest] = [cell, free, count];
      if (!count) return;
    }
    if (best < 0) {
      found.push([...digits]);
      return;
    }
    const cage = state[cageOf[best]];
    for (let digit = 1; digit <= size; digit++) {
      const bit = 1 << digit;
      if (!(options & bit)) continue;
      digits[best] = digit;
      for (const group of groupsOf[best]) used[group] |= bit;
      [cage.open, cage.left, cage.used] = [cage.open - 1, cage.left - digit, cage.used | bit];
      visit();
      [cage.open, cage.left, cage.used] = [cage.open + 1, cage.left + digit, cage.used & ~bit];
      for (const group of groupsOf[best]) used[group] &= ~bit;
    }
    digits[best] = 0;
  };
  visit();
  return found;
}

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/killer-sudoku.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; cages: string; sums: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, cages, sums, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(puzzle.cageOf.join(' '), cages);
    assert.equal(puzzle.cages.map(({ sum }) => sum).join(' '), sums);
    assert.equal(puzzle.solution.join(''), solution);
  }
});

test('every cage is in one piece, without a digit twice, and holds its sum', () => {
  for (const puzzle of puzzles) {
    const { size, cages, cageOf, solution, houses } = puzzle;
    const shape = kinds[puzzle.kind];
    assert.deepEqual(
      cages.flatMap(({ cells }) => cells).toSorted((one, two) => one - two),
      [...solution.keys()],
    );
    assert.ok(cages.filter(({ cells }) => cells.length === 1).length <= shape.singles);
    for (const [cage, { cells, sum }] of cages.entries()) {
      assert.ok(cells.length <= Math.max(...shape.cages));
      const digits = cells.map((cell) => solution[cell]);
      assert.equal(new Set(digits).size, digits.length);
      assert.equal(
        digits.reduce((all, digit) => all + digit, 0),
        sum,
      );
      const seen = new Set([cells[0]]);
      for (const cell of seen) {
        for (const next of neighboursOf(size, cell)) if (cageOf[next] === cage) seen.add(next);
      }
      assert.equal(seen.size, cells.length);
    }
    assert.equal(houses.length, 3 * size);
    for (const house of houses) assert.equal(new Set(house.map((cell) => solution[cell])).size, size);
  }
});

test('a search that tries everything finds exactly one solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds.slice(0, 4)) {
      const puzzle = createPuzzle(kind, seed);
      assert.deepEqual(solutionsOf(puzzle), [[...puzzle.solution]], nameOf(puzzle));
    }
  }
});

test('easy never needs whole cages, hard does', () => {
  for (const puzzle of puzzles) {
    const shape = kinds[puzzle.kind];
    const isSimple = solve(puzzle, false).digits.every(Boolean);
    assert.equal(isSimple, shape.level === 'easy', nameOf(puzzle));
    const { digits, hardSteps } = solve(puzzle, true);
    assert.deepEqual(digits, [...puzzle.solution]);
    assert.ok(hardSteps >= shape.hardSteps);
  }
});

/** Every way to fill the empty cells of a cage with the digits that each of them can have. */
function fillingsOf(puzzle: Puzzle, digits: readonly number[], cage: number) {
  const { cells, sum } = puzzle.cages[cage];
  const empty = cells.filter((cell) => !digits[cell]);
  const used = cells.map((cell) => digits[cell]).filter(Boolean);
  const total = sum - used.reduce((all, digit) => all + digit, 0);
  const found: number[][] = [];
  const visit = (taken: readonly number[], left: number) => {
    if (taken.length === empty.length) {
      if (!left) found.push([...taken]);
      return;
    }
    for (const digit of optionsOf(puzzle, digits, empty[taken.length])) {
      if (!taken.includes(digit)) visit([...taken, digit], left - digit);
    }
  };
  visit([], total);
  return { empty, found };
}

/** Check what the sentence of a hint says, without the code that made it. */
function assertTrue(puzzle: Puzzle, marks: Marks, hint: Hint) {
  const { digits } = marks;
  const { cell, digit, because, reason } = hint;
  const about = `${nameOf(puzzle)} ${reason} at ${cell}`;
  const shown = fitsIn(marks, hint);
  if (reason === 'last') {
    assert.deepEqual(because, puzzle.cages[puzzle.cageOf[cell]].cells, about);
    assert.deepEqual(
      because.filter((other) => !digits[other]),
      [cell],
      about,
    );
  }
  if (reason === 'only') {
    const blocked = new Set(because.map((other) => digits[other]).filter(Boolean));
    const ways = new Set(waysOf(puzzle, marks, puzzle.cageOf[cell]).flat());
    assert.deepEqual(
      [...ways].filter((way) => !blocked.has(way)),
      [digit],
      about,
    );
    // Everything that rules a digit out is marked, the cage too.
    assert.ok(
      puzzle.cages[puzzle.cageOf[cell]].cells.every((other) => because.includes(other)),
      about,
    );
  }
  if (reason === 'place') {
    assert.equal(because.length, puzzle.size, about);
    const homes = because.filter((other) => digitsIn(shown.get(other) ?? 0).includes(digit));
    assert.deepEqual(homes, [cell], about);
  }
  if (reason === 'rest') {
    const house = because.slice(0, puzzle.size);
    assert.ok(
      puzzle.houses.some((one) => one.join() === house.join()),
      about,
    );
    const outside = because.slice(puzzle.size);
    const touched = [...new Set(house.map((other) => puzzle.cageOf[other]))];
    const total = (cells: readonly number[]) => cells.reduce((all, other) => all + digits[other], 0);
    if (outside.length) {
      const sums = touched.reduce((all, cage) => all + puzzle.cages[cage].sum, 0);
      assert.equal(sums - totalOf(puzzle) - total(outside), digit, about);
    } else {
      const inner = touched.filter((cage) =>
        puzzle.cages[cage].cells.every((other) => house.includes(other)),
      );
      const crossing = house.filter((other) => !inner.includes(puzzle.cageOf[other]));
      const sums = inner.reduce((all, cage) => all + puzzle.cages[cage].sum, 0);
      assert.equal(totalOf(puzzle) - sums - total(crossing), digit, about);
    }
  }
  if (reason === 'sum') {
    const { empty, found } = fillingsOf(puzzle, digits, puzzle.cageOf[cell]);
    assert.deepEqual([...new Set(found.map((taken) => taken[empty.indexOf(cell)]))], [digit], about);
  }
  if (reason === 'taken') {
    // The cages that are marked, apart from the cell itself, need every other digit it could have.
    const { empty, found } = fillingsOf(puzzle, digits, puzzle.cageOf[cell]);
    const possible =
      empty.length > 4 ? optionsOf(puzzle, digits, cell) : found.map((t) => t[empty.indexOf(cell)]);
    const takers = new Set(because.slice(1).map((other) => puzzle.cageOf[other]));
    const needed = [...takers].flatMap((cage) => {
      const ways = fillingsOf(puzzle, digits, cage).found;
      return ways[0].filter((one) => ways.every((way) => way.includes(one)));
    });
    assert.deepEqual(
      [...new Set(possible)].filter((one) => !needed.includes(one)),
      [digit],
      about,
    );
  }
}

test('hints alone finish every puzzle, from any correct position, and each reason is true', () => {
  const met = new Set<string>();
  for (const puzzle of puzzles) {
    for (const start of [0, 1]) {
      // Some digits are there already, as a player might have written them.
      const some = puzzle.solution.map((digit, cell) =>
        start && (cell * 7 + puzzle.seed) % 5 === 0 ? digit : 0,
      );
      let marks: Marks = { ...startMarks(puzzle), digits: some };
      for (let step = 0; step < 100; step++) {
        const hint = readyHint(puzzle, marks);
        if (!hint) break;
        met.add(hint.reason);
        assert.equal(hint.digit, puzzle.solution[hint.cell]);
        assertTrue(puzzle, marks, hint);
        marks = killerSudoku.applyHint(marks, hint);
      }
      assert.ok(isSolved(puzzle, marks), nameOf(puzzle));
    }
  }
  assert.deepEqual([...met].sort(), ['last', 'only', 'place', 'rest', 'sum', 'taken']);
});

test('a wrong digit is the first hint, and carrying it out takes the digit away', () => {
  const puzzle = createPuzzle(0, 1);
  const wrong = (puzzle.solution[3] % 6) + 1;
  const marks = write(puzzle, startMarks(puzzle), 3, wrong);
  assert.deepEqual(hintFor(puzzle, marks), { reason: 'wrong', cell: 3, digit: 0, because: [3] });
  assert.equal(readyHint(puzzle, marks)!.after.digits[3], 0);
  assert.equal(hintFor(puzzle, filled(puzzle)), null);
});

test('a digit leaves the notes of its row, column, box and cage only', () => {
  const puzzle = createPuzzle(2, 1);
  let marks = startMarks(puzzle);
  for (const cell of puzzle.solution.keys()) marks = toggleNote(marks, cell, 5);
  const written = write(puzzle, marks, 40, 5);
  for (const cell of puzzle.solution.keys()) {
    const alone = startMarks(puzzle).digits.with(40, 5);
    const isNear =
      Math.floor(cell / 9) === 4 ||
      cell % 9 === 4 ||
      (Math.floor(cell / 27) === 1 && Math.floor((cell % 9) / 3) === 1) ||
      puzzle.cageOf[cell] === puzzle.cageOf[40];
    assert.equal(alone[40], 5);
    assert.equal(written.notes[cell] > 0, cell === 40 || !isNear, String(cell));
  }
  assert.equal(write(puzzle, written, 40, 5).digits[40], 0);
  assert.equal(marks.digits[40], 0, 'the old marks never change');
});

test('a digit that is there twice and a sum that cannot work are found', () => {
  const puzzle = createPuzzle(2, 1);
  const start = startMarks(puzzle);
  assert.equal(clashesOf(puzzle, filled(puzzle)).size, 0);
  const twice = write(puzzle, write(puzzle, start, 0, 4), 8, 4);
  assert.deepEqual([...clashesOf(puzzle, twice)].toSorted(), [0, 8]);
  assert.equal(clashesOf(puzzle, write(puzzle, write(puzzle, start, 0, 4), 80, 4)).size, 0);
  for (const cage of puzzle.cages.keys()) {
    assert.equal(stateOf(puzzle, start, cage), 'open');
    assert.equal(stateOf(puzzle, filled(puzzle), cage), 'done');
  }
  const pair = puzzle.cages.findIndex(({ cells, sum }) => cells.length === 2 && sum < 9);
  const over = write(puzzle, start, puzzle.cages[pair].cells[0], 9);
  assert.equal(stateOf(puzzle, over, pair), 'wrong');
  assert.deepEqual(waysOf(puzzle, over, pair), []);
});

test('the list of ways has every set of digits and nothing else', () => {
  for (const kind of [1, 3]) {
    const puzzle = createPuzzle(kind, 1);
    for (const [cage, { cells, sum }] of puzzle.cages.entries()) {
      const expected = Array.from({ length: 1 << puzzle.size }, (_, mask) => digitsIn(mask)).filter(
        (set) => set.length === cells.length && set.reduce((all, digit) => all + digit, 0) === sum,
      );
      const ways = waysOf(puzzle, startMarks(puzzle), cage).map((way) => way.join(''));
      assert.deepEqual(ways.toSorted(), expected.map((way) => way.join('')).toSorted());
    }
  }
});

test('neighbouring cages have different papers, and the lines stay on the board', () => {
  for (const puzzle of puzzles) {
    const { size, cageOf } = puzzle;
    const tints = tintsOf(size, cageOf);
    for (const cell of cageOf.keys()) {
      for (const next of neighboursOf(size, cell)) {
        if (cageOf[cell] === cageOf[next]) continue;
        assert.notEqual(tints[cageOf[cell]], tints[cageOf[next]], nameOf(puzzle));
      }
    }
    for (const path of [cagePath(puzzle), boxPath(puzzle)]) {
      const numbers = path.match(/[\d.-]+/g)!.map(Number);
      assert.ok(numbers.every((value) => value >= 0 && value <= size));
    }
  }
  // Two cells side by side: four sides, and the long ones run on without a gap in the middle.
  const pair = cagePath({ size: 2, cageOf: [0, 0, 1, 2] });
  assert.ok(pair.startsWith('M0.06 0.06L1 0.06'));
});

test('stored marks come back, and damaged ones are refused', () => {
  const puzzle = createPuzzle(0, 3);
  const marks = toggleNote(write(puzzle, startMarks(puzzle), 0, 4), 1, 6);
  assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
  assert.deepEqual(unpackMarks(puzzle, packMarks(startMarks(puzzle))), startMarks(puzzle));
  const blank = '0'.repeat(36);
  // The small board has no 7, neither as a digit nor as a note.
  const seven = `7${blank.slice(1)}`;
  const note = `${blank}.1s${'00'.repeat(35)}`;
  for (const bad of ['', '0', `${blank}0`, `${blank}.`, `${blank}.${blank}`, seven, note]) {
    assert.equal(unpackMarks(puzzle, bad), null, bad);
  }
  assert.equal(unpackMarks(puzzle, `${blank}.${'zz'.repeat(36)}`), null);
});

test('the daily puzzle is hard at the weekend and different every day', () => {
  const friday = dayNumber(new Date(2027, 0, 1, 12));
  assert.equal(dailyNumber(friday), 1);
  assert.equal(dailyPuzzleOf(friday).kind, kindOf(9, 'easy'));
  assert.equal(dailyPuzzleOf(friday + 1).kind, kindOf(9, 'hard'));
  assert.equal(dailyPuzzleOf(friday + 2).kind, kindOf(9, 'hard'));
  assert.equal(dailyPuzzleOf(friday + 3).kind, kindOf(9, 'easy'));
  const month = Array.from({ length: 30 }, (_, index) => dailyPuzzleOf(friday + index).seed);
  assert.equal(new Set(month).size, 30);
});

test('an unknown size or seed is refused', () => {
  for (const kind of [-1, kinds.length, 0.5, Number.NaN]) {
    assert.throws(() => createPuzzle(kind, 1), RangeError);
  }
  for (const seed of [-1, 2 ** 32, 1.5]) assert.throws(() => createPuzzle(0, seed), RangeError);
});
