import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dailyNumber,
  dailyPuzzleOf,
  packMarks,
  starBattle,
  unpackMarks,
} from '../src/apps/star-battle/puzzle.ts';
import {
  applyHint,
  clashesOf,
  createPuzzle,
  CROSS,
  cycle,
  EMPTY,
  fill,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  ruledOut,
  STAR,
  startMarks,
  type Board,
  type Marks,
} from '../src/apps/star-battle/rules.ts';
import { nextStep, solve, unitsOf } from '../src/apps/star-battle/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
/** Enough seeds to meet every reason, few enough to stay quick. */
const seeds = Array.from({ length: 8 }, (_, index) => index * 7919 + 1);

/** A drawing with one letter for each area. */
function boardFrom(rows: readonly string[], stars = 1): Board {
  const letters = [...new Set(rows.join(''))].toSorted();
  return {
    size: rows.length,
    stars,
    areas: [...rows.join('')].map((letter) => letters.indexOf(letter)),
  };
}
const drawn = ({ size, areas }: Board) =>
  Array.from({ length: size }, (_, row) =>
    areas
      .slice(row * size, (row + 1) * size)
      .map((area) => 'ABCDEFGHIJ'[area])
      .join(''),
  );

/** Every finished board, found by trying all rows; it shares no code with the solver. */
function solutionsOf({ size, stars, areas }: Board, atMost = 2): number[][] {
  const found: number[][] = [];
  const columns = new Array<number>(size).fill(0);
  const inArea = new Array<number>(size).fill(0);
  const placed: number[] = [];
  const visit = (cell: number, inRow: number) => {
    if (found.length >= atMost) return;
    const column = cell % size;
    if (cell && !column && inRow < stars) return;
    if (cell === size * size) {
      if (columns.every((count) => count === stars)) found.push([...placed]);
      return;
    }
    const own = column ? inRow : 0;
    const touches = [cell - 1, cell - size - 1, cell - size, cell - size + 1].some(
      (other) => placed.includes(other) && Math.abs((other % size) - column) <= 1,
    );
    if (own < stars && columns[column] < stars && inArea[areas[cell]] < stars && !touches) {
      columns[column]++;
      inArea[areas[cell]]++;
      placed.push(cell);
      visit(cell + 1, own + 1);
      placed.pop();
      inArea[areas[cell]]--;
      columns[column]--;
    }
    if (stars - own <= size - column - 1) visit(cell + 1, own);
  };
  visit(0, 0);
  return found;
}

test('a seed always gives the same puzzle, so that links and the daily one stay as they are', () => {
  const fixture = JSON.parse(readFileSync('tests/fixtures/star-battle.json', 'utf8')) as Record<
    string,
    string[]
  >;
  for (const [name, rows] of Object.entries(fixture)) {
    const [kind, seed] = name.split('/').map(Number);
    assert.deepEqual(drawn(createPuzzle(kind, seed)), rows, name);
  }
  assert.equal(Object.keys(fixture).length, kinds.length * 2);
});

test('every area is in one piece, and trying everything finds exactly one solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const { size, areas, solution, stars } = puzzle;
      assert.equal(new Set(areas).size, size);
      assert.equal(solution.length, size * stars);
      for (let area = 0; area < size; area++) {
        const cells = new Set(areas.flatMap((own, cell) => (own === area ? [cell] : [])));
        const group = new Set([[...cells][0]]);
        for (const cell of group) {
          const sides = [cell - size, cell + size];
          if (cell % size) sides.push(cell - 1);
          if ((cell + 1) % size) sides.push(cell + 1);
          for (const next of sides) if (cells.has(next)) group.add(next);
        }
        assert.equal(group.size, cells.size, `${kind}/${seed} area ${area}`);
      }
      assert.deepEqual(solutionsOf(puzzle), [[...solution]], `${kind}/${seed}`);
    }
  }
});

test('hints alone finish every puzzle, and only hard ones compare several rows', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      let most = 0;
      let marks = startMarks(puzzle);
      for (let hint = hintFor(puzzle, marks); hint; hint = hintFor(puzzle, marks)) {
        most = Math.max(most, hint.lines);
        assert.ok(hint.adds.length && hint.cells.length);
        const stars = new Set(puzzle.solution);
        for (const cell of hint.adds) assert.equal(stars.has(cell), hint.isStar);
        marks = applyHint(marks, hint);
      }
      assert.ok(isSolved(puzzle, marks), `${kind}/${seed}`);
      const isHard = kinds[kind].level === 'hard';
      assert.equal(most > 1, isHard, `${kind}/${seed}`);
      assert.equal(solve(puzzle, 1).left > 0, isHard, `${kind}/${seed}`);
    }
  }
});

test('every hint is right from any correct state, not only from the start', () => {
  for (const kind of allKinds) {
    const puzzle = createPuzzle(kind, 5);
    const stars = new Set(puzzle.solution);
    for (let skip = 0; skip < 9; skip++) {
      // Some right stars and crosses, as a player marks them in any order.
      let marks: Marks = puzzle.areas.map((_, cell) =>
        (cell * 7 + skip) % 5 > 1 ? EMPTY : stars.has(cell) ? STAR : CROSS,
      );
      while (!isSolved(puzzle, marks)) {
        const step = nextStep(puzzle, unitsOf(puzzle), marks);
        assert.ok(step, `${kind} ${skip}`);
        for (const cell of step.adds) assert.equal(stars.has(cell), step.isStar);
        marks = applyHint(marks, step);
      }
    }
  }
});

test('each reason is given for a board that shows it', () => {
  // The first area has one cell, so its star goes there.
  const single = boardFrom(['ABBBB', 'CCBBB', 'CDDBB', 'CDDEE', 'CCEEE']);
  const first = nextStep(single, unitsOf(single), startMarks(single));
  assert.deepEqual(first, { reason: 'only', cells: [0], adds: [0], isStar: true, lines: 0 });

  // Three cells in one row hold a star, so the rest of that row and what they all touch has none.
  const flat = boardFrom(['BBBBB', 'BAAAB', 'CCDDB', 'CCDDE', 'CCDEE']);
  const row = nextStep(flat, unitsOf(flat), startMarks(flat));
  assert.equal(row?.reason, 'room');
  assert.deepEqual(row?.cells, [6, 7, 8]);
  assert.deepEqual(row?.adds, [2, 5, 9, 12]);

  // Two stars in four cells of one row: they are at both ends, whatever the middle does.
  const ends = boardFrom(
    [...'AAABBBBBB'].map(() => 'AAABBBBBB'),
    2,
  );
  const three = startMarks(ends).map((_, cell) => (cell < 9 && cell > 2 ? CROSS : EMPTY));
  const both = nextStep(ends, unitsOf(ends), three);
  assert.equal(both?.reason, 'only');
  assert.deepEqual(both?.adds, [0, 2]);
});

test('two areas inside two rows keep the stars of both rows', () => {
  // A and B lie in the first two rows, so C has no star there. One area alone does not show it.
  const board = boardFrom(['ABABAC', 'BABABC', 'CDDDEC', 'CCDEEF', 'CCDEEF', 'CCDEFF']);
  const units = unitsOf(board);
  let known = startMarks(board);
  let step = nextStep(board, units, known);
  while (step && step.lines < 2) {
    assert.ok(!step.adds.includes(5) && !step.adds.includes(11));
    known = applyHint(known, step);
    step = nextStep(board, units, known);
  }
  assert.equal(step?.reason, 'group');
  assert.deepEqual(step?.adds, [5, 11]);
  assert.ok(step?.cells.every((cell) => cell < 12 && board.areas[cell] < 2));
});

test('a wrong star comes before a wrong cross, and both are taken away', () => {
  const puzzle = createPuzzle(kindOf(8, 'easy'), 3);
  const [star] = puzzle.solution;
  const other = puzzle.areas.findIndex((_, cell) => !puzzle.solution.includes(cell));
  const marks = fill(fill(startMarks(puzzle), [star], CROSS), [other], STAR);
  const one = hintFor(puzzle, marks)!;
  assert.deepEqual([one.reason, one.adds], ['wrong', [other]]);
  const after = applyHint(marks, one);
  const two = hintFor(puzzle, after)!;
  assert.deepEqual([two.reason, two.adds], ['wrong', [star]]);
  assert.deepEqual(applyHint(after, two), startMarks(puzzle));
});

test('a tap gives a cross, a star and nothing, and a star at once where a cross is there anyway', () => {
  const puzzle = createPuzzle(kindOf(6, 'easy'), 1);
  const cross = cycle(puzzle, startMarks(puzzle), 14);
  assert.equal(cross[14], CROSS);
  const star = cycle(puzzle, cross, 14);
  assert.equal(star[14], STAR);
  assert.ok(ruledOut(puzzle, star).has(7) && ruledOut(puzzle, star).has(12));
  assert.ok(!ruledOut(puzzle, star).has(14));
  const beside = cycle(puzzle, star, 15);
  assert.equal(beside[15], STAR);
  assert.deepEqual([...clashesOf(puzzle, beside)], [14, 15]);
  assert.deepEqual(cycle(puzzle, star, 14), startMarks(puzzle));
  assert.throws(() => cycle(puzzle, star, 36), RangeError);
});

test('stars clash when they touch or are too many, and two are fine on a two-star board', () => {
  const one = createPuzzle(kindOf(6, 'easy'), 1);
  assert.equal(clashesOf(one, fill(startMarks(one), [0, 5], STAR)).size, 2);
  assert.equal(clashesOf(one, fill(startMarks(one), one.solution, STAR)).size, 0);
  // The last cell of a row does not touch the first one of the next.
  const two = createPuzzle(kindOf(10, 'easy'), 1);
  assert.equal(clashesOf(two, fill(startMarks(two), [9, 10], STAR)).size, 0);
  assert.equal(clashesOf(two, fill(startMarks(two), [0, 2, 4], STAR)).size, 3);
  assert.equal(isSolved(two, fill(startMarks(two), two.solution, STAR)), true);
  assert.equal(isSolved(two, fill(startMarks(two), two.solution.slice(1), STAR)), false);
  const more = two.areas.findIndex((_, cell) => !two.solution.includes(cell));
  assert.equal(isSolved(two, fill(startMarks(two), [...two.solution, more], STAR)), false);
});

test('stored marks are read back, and others are refused', () => {
  const puzzle = createPuzzle(kindOf(10, 'hard'), 9);
  const marks = fill(startMarks(puzzle), puzzle.solution, STAR);
  const text = packMarks(marks);
  assert.deepEqual(unpackMarks(puzzle, text), marks);
  assert.equal(unpackMarks(puzzle, text.slice(1)), null);
  assert.equal(unpackMarks(puzzle, text.replace(/^./, '3')), null);
});

test('the daily puzzle is easy on weekdays, hard at the weekend, and never the same twice', () => {
  const friday = dayNumber(new Date(2026, 11, 25));
  assert.equal(dailyNumber(friday), 1);
  assert.equal(dailyNumber(friday - 10), 1);
  const week = Array.from({ length: 7 }, (_, after) => dailyPuzzleOf(friday + after).kind);
  const [easy, hard] = [kindOf(8, 'easy'), kindOf(8, 'hard')];
  assert.deepEqual(week, [easy, hard, hard, easy, easy, easy, easy]);
  const year = Array.from({ length: 366 }, (_, after) => dailyPuzzleOf(friday + after).seed);
  assert.equal(new Set(year).size, 366);
  // A clock that is far wrong still gets a puzzle.
  assert.ok(createPuzzle(dailyPuzzleOf(-5).kind, dailyPuzzleOf(-5).seed));
});

test('bad kinds and seeds are refused', () => {
  for (const kind of [-1, 8, 0.5, Number.NaN]) assert.throws(() => createPuzzle(kind, 1), RangeError);
  for (const seed of [-1, 2 ** 32, 1.5]) assert.throws(() => createPuzzle(0, seed), RangeError);
  assert.equal(starBattle.kindCount, kinds.length);
});
