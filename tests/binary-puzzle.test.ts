import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  binaryPuzzle,
  dailyNumber,
  dailyPuzzleOf,
  packMarks,
  unpackMarks,
} from '../src/apps/binary-puzzle/puzzle.ts';
import {
  afterTap,
  clashesOf,
  createPuzzle,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  write,
  type Marks,
  type Puzzle,
} from '../src/apps/binary-puzzle/rules.ts';
import {
  finishedLines,
  isSolvable,
  linesOf,
  nextStep,
  solve,
  type Bit,
} from '../src/apps/binary-puzzle/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 1);
const read = (text: string): Marks =>
  [...text.replaceAll(/\s/g, '')].map((sign): Bit => (sign === '.' ? -1 : sign === '0' ? 0 : 1));

/** Whether a line, finished or not, breaks a rule; written apart from the solver. */
const isBad = (line: string, size: number) =>
  /000|111/.test(line) ||
  line.replaceAll(/[^0]/g, '').length > size / 2 ||
  line.replaceAll(/[^1]/g, '').length > size / 2;
const textsOf = ({ lines }: Pick<Puzzle, 'lines'>, marks: Marks) =>
  lines.map((line) => packMarks(line.map((cell) => marks[cell])));

/** Every finished board, found by trying both digits cell by cell; it shares no code with the solver. */
function solutionsOf({ size, givens }: Puzzle, atMost = 2): string[] {
  const found: string[] = [];
  const rows = Array.from({ length: size }, (_, row) =>
    packMarks(givens.slice(row * size, (row + 1) * size)),
  );
  const fills = (line: string): string[] => {
    if (isBad(line, size)) return [];
    const at = line.indexOf('.');
    if (at < 0) return [line];
    return ['0', '1'].flatMap((bit) => fills(line.slice(0, at) + bit + line.slice(at + 1)));
  };
  const options = rows.map(fills);
  const visit = (done: string[]) => {
    if (found.length >= atMost) return;
    if (done.length === size) {
      const columns = rows.map((_, column) => done.map((row) => row[column]).join(''));
      if (new Set(columns).size === size) found.push(done.join(''));
      return;
    }
    for (const row of options[done.length]) {
      if (done.includes(row)) continue;
      const next = [...done, row];
      const isOpen = rows.every((_, column) => {
        const rest = rows.slice(next.length).map((given) => given[column]);
        return !isBad([...next.map((one) => one[column]), ...rest].join(''), size);
      });
      if (isOpen) visit(next);
    }
  };
  visit([]);
  return found;
}

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/binary-puzzle.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; givens: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, givens, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(packMarks(puzzle.givens), givens);
    assert.equal(packMarks(puzzle.solution), solution);
  }
});

test('every finished board keeps the three rules', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const { size, givens, solution } = puzzle;
      const texts = textsOf(puzzle, solution);
      assert.equal(solution.length, size * size);
      assert.equal(texts.length, size * 2);
      assert.ok(texts.every((line) => !line.includes('.') && !isBad(line, size)));
      assert.equal(new Set(texts.slice(0, size)).size, size);
      assert.equal(new Set(texts.slice(size)).size, size);
      assert.ok(givens.every((bit, cell) => bit < 0 || bit === solution[cell]));
      assert.equal(clashesOf(puzzle, solution).size, 0);
      assert.ok(givens.filter((bit) => bit >= 0).length < solution.length * 0.4);
    }
  }
});

test('a search that tries everything finds exactly one solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds.slice(0, 5)) {
      const puzzle = createPuzzle(kind, seed);
      assert.deepEqual(solutionsOf(puzzle), [packMarks(puzzle.solution)], `${kind}/${seed}`);
    }
  }
});

test('easy never needs a whole line, hard does', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const isSimple = solve(puzzle, puzzle.givens, false).bits.every((bit) => bit >= 0);
      assert.equal(isSimple, kinds[kind].level === 'easy', `${kind}/${seed}`);
      const { bits, lineSteps } = solve(puzzle, puzzle.givens, true);
      assert.deepEqual(bits, [...puzzle.solution]);
      assert.ok(lineSteps >= kinds[kind].lineSteps);
    }
  }
});

test('hints alone finish every puzzle, and what each reason says is true', () => {
  const met = new Set<string>();
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const { size, lines, solution, givens } = puzzle;
      // Some cells are there already, as a player might have written them.
      let marks: Marks = solution.map((bit, cell) =>
        seed % 2 && (cell * 7 + seed) % 6 === 0 ? bit : givens[cell],
      );
      for (let step = 0; step < 100; step++) {
        const hint = hintFor(puzzle, marks);
        if (!hint) break;
        met.add(hint.reason);
        assert.equal(hint.bit, solution[hint.cell]);
        assert.equal(marks[hint.cell], -1);
        const wrong = (1 - hint.bit) as Bit;
        const against = marks.with(hint.cell, wrong);
        const mine = lines.filter((line) => line.includes(hint.cell));
        const ways = (line: readonly number[]) =>
          finishedLines(size).filter((way) =>
            line.every((cell, at) => against[cell] < 0 || against[cell] === way[at]),
          );
        const line = mine.find((cells) => hint.cells.every((cell) => cells.includes(cell)));
        const shown = hint.cells.map((cell) => marks[cell]);
        if (hint.reason === 'pair' || hint.reason === 'gap') {
          assert.deepEqual(shown, [wrong, wrong]);
          assert.match(packMarks(line!.map((cell) => against[cell])), /000|111/);
          const places = [...hint.cells, hint.cell].map((cell) => line!.indexOf(cell));
          assert.equal(Math.max(...places) - Math.min(...places), 2);
          const [one, two] = places;
          assert.equal(Math.abs(one - two), hint.reason === 'pair' ? 1 : 2);
        }
        if (hint.reason === 'full') {
          assert.equal(shown.length, size / 2);
          assert.ok(line && shown.every((bit) => bit === wrong));
        }
        if (hint.reason === 'line') {
          assert.ok(line && shown.every((bit) => bit >= 0));
          assert.deepEqual(ways(line), []);
        }
        if (hint.reason === 'twin') {
          assert.ok(shown.every((bit) => bit >= 0));
          assert.ok(lines.some((cells) => cells === hint.cells));
          // Exactly the marked line, or the sentence would not be true.
          const twin = packMarks(shown);
          const isTwin = (cells: readonly number[]) => {
            const left = ways(cells).map((way) => packMarks(way));
            const isBeside = lines.indexOf(cells) < size === lines.indexOf(hint.cells) < size;
            return isBeside && left.length > 0 && left.every((way) => way === twin);
          };
          assert.ok(mine.some(isTwin));
        }
        marks = binaryPuzzle.applyHint(marks, hint);
      }
      assert.ok(isSolved(puzzle, marks), `${kind}/${seed}`);
    }
  }
  assert.deepEqual([...met].sort(), ['full', 'gap', 'line', 'pair', 'twin']);
});

test('the quick check agrees with the steps that a player sees', () => {
  for (const kind of allKinds) {
    for (const seed of seeds.slice(0, 6)) {
      const puzzle = createPuzzle(kind, seed);
      assert.ok(isSolvable(puzzle, puzzle.givens));
      for (const cell of puzzle.givens.keys()) {
        if (puzzle.givens[cell] < 0) continue;
        const fewer = puzzle.givens.with(cell, -1);
        const isDone = solve(puzzle, fewer, true).bits.every((bit) => bit >= 0);
        assert.equal(isSolvable(puzzle, fewer), isDone, `${kind}/${seed}/${cell}`);
      }
    }
  }
});

test('the easiest reason comes first', () => {
  const net = { size: 6, lines: linesOf(6) };
  const rest = '......'.repeat(5);
  const at = (row: string) => {
    const step = nextStep(net, read(row + rest));
    return step && [step.reason, step.cell, step.bit];
  };
  assert.deepEqual(at('.11...'), ['pair', 0, 0]);
  assert.deepEqual(at('011...'), ['pair', 3, 0]);
  assert.deepEqual(at('0.0...'), ['gap', 1, 1]);
  // Three 1s are there, so the open cells are 0.
  assert.deepEqual(at('10110.'), ['full', 5, 0]);
  // Only 100101 and 101001 are left, so the second cell is 0.
  assert.deepEqual(at('1..0.1'), ['line', 1, 0]);
  assert.deepEqual(at('......'), null);
});

test('a finished line rules out a twin', () => {
  const net = { size: 6, lines: linesOf(6) };
  const empty = '......';
  const marks = read(`010011${empty}${empty}01.0.1${empty}${empty}`);
  // 0 and 1 in the two open cells would make this row the same as the first one.
  assert.deepEqual(nextStep(net, marks), {
    reason: 'twin',
    cell: 20,
    bit: 1,
    cells: [0, 1, 2, 3, 4, 5],
  });
  assert.equal(nextStep(net, marks, false), null);
});

test('a wrong cell is the first hint, and carrying it out empties the cell', () => {
  const puzzle = createPuzzle(2, 1);
  const cell = puzzle.givens.indexOf(-1);
  const marks = write(puzzle, puzzle.givens, cell, (1 - puzzle.solution[cell]) as Bit);
  const hint = hintFor(puzzle, marks)!;
  assert.deepEqual(hint, { reason: 'wrong', cell, bit: -1, cells: [] });
  assert.deepEqual(binaryPuzzle.applyHint(marks, hint), puzzle.givens);
  assert.equal(hintFor(puzzle, puzzle.solution), null);
});

test('a tap goes round, and a cell of the puzzle never changes', () => {
  assert.deepEqual(([-1, 0, 1] as const).map(afterTap), [0, 1, -1]);
  const puzzle = createPuzzle(0, 1);
  const { givens } = puzzle;
  const fixed = givens.findIndex((bit) => bit >= 0);
  const free = givens.indexOf(-1);
  assert.equal(write(puzzle, givens, fixed, -1), givens);
  assert.equal(write(puzzle, givens, free, -1), givens);
  assert.equal(write(puzzle, givens, free, 1)[free], 1);
  assert.equal(givens[free], -1, 'the old marks never change');
});

test('three together, too many in a line and two equal lines are shown', () => {
  const net = { size: 6, lines: linesOf(6) };
  const at = (rows: string) =>
    [...clashesOf(net, read(rows.padEnd(36, '.')))].toSorted((one, two) => one - two);
  assert.deepEqual(at(''), []);
  assert.deepEqual(at('110011'), [0, 1, 4, 5]);
  assert.deepEqual(at('0001'), [0, 1, 2]);
  assert.deepEqual(at('1.....1.....1'), [0, 6, 12]);
  assert.deepEqual(at('010011' + '......' + '010011'), [0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17]);
  assert.deepEqual(at('01001.' + '......' + '01001.'), []);
  // A row and a column may be the same.
  assert.deepEqual(at('010011' + '1.....0.....0.....1.....1.....'.slice(0, 30)), []);
});

test('stored marks come back, and damaged ones are refused', () => {
  const puzzle = createPuzzle(5, 7);
  const start = packMarks(puzzle.givens);
  const marks = write(puzzle, puzzle.givens, puzzle.givens.indexOf(-1), 1);
  assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
  assert.deepEqual(unpackMarks(puzzle, start), [...puzzle.givens]);
  for (const bad of ['', '0', `${start}.`, start.replace('.', '2'), start.replace('.', '-')]) {
    assert.equal(unpackMarks(puzzle, bad), null, bad);
  }
  assert.equal(unpackMarks(puzzle, '.'.repeat(100)), null, 'without the cells of the puzzle');
});

test('the daily puzzle is hard at the weekend and different every day', () => {
  const friday = dayNumber(new Date(2027, 0, 1, 12));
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
