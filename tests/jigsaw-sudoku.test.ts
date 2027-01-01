import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { creasePath, piecePath } from '../src/apps/jigsaw-sudoku/lines.ts';
import {
  dailyNumber,
  dailyPuzzleOf,
  jigsawSudoku,
  readyHint,
  unpackMarks,
} from '../src/apps/jigsaw-sudoku/puzzle.ts';
import {
  clashesOf,
  createPuzzle,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  sameFor,
  startMarks,
  write,
  type Hint,
  type Puzzle,
} from '../src/apps/jigsaw-sudoku/rules.ts';
import { netOf, nextStep, solve } from '../src/apps/jigsaw-sudoku/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';
import { packMarks, toggleNote, type Marks } from '../src/lib/game/digit-marks.ts';
import { digitsIn } from '../src/lib/game/digit-sets.ts';
import { createRandom } from '../src/lib/game/random.ts';
import { fillGrid, gridOf, neighboursOf, tintsOf } from '../src/lib/game/sudoku.ts';

const allKinds = kinds.map((_, kind) => kind);
/** Enough seeds to meet every reason, few enough to stay quick. */
const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 1);
const puzzles = allKinds.flatMap((kind) => seeds.map((seed) => createPuzzle(kind, seed)));
const nameOf = ({ kind, seed }: Puzzle) => `${kind}/${seed}`;
const upTo = (count: number) => Array.from({ length: count }, (_, index) => index);

/** The rules written once more, without any code of the game: the digits that may stand here. */
function optionsOf({ size, areas }: Puzzle, digits: readonly number[], at: number): number[] {
  if (digits[at]) return [];
  const near = digits.filter(
    (_, cell) =>
      Math.floor(cell / size) === Math.floor(at / size) ||
      cell % size === at % size ||
      areas[cell] === areas[at],
  );
  return upTo(size)
    .map((index) => index + 1)
    .filter((digit) => !near.includes(digit));
}

/** Rows, columns and areas, without any code of the game. */
function housesOf({ size, areas }: Puzzle): number[][] {
  const cells = upTo(size * size);
  return [
    ...upTo(size).map((row) => cells.filter((cell) => Math.floor(cell / size) === row)),
    ...upTo(size).map((column) => cells.filter((cell) => cell % size === column)),
    ...upTo(size).map((area) => cells.filter((cell) => areas[cell] === area)),
  ];
}

/** Finished boards, found by trying all digits; it shares no code with the solver. */
function solutionsOf(puzzle: Puzzle, atMost = 2): number[][] {
  const found: number[][] = [];
  const digits = [...puzzle.givens];
  const visit = () => {
    if (found.length >= atMost) return;
    let best: { cell: number; options: number[] } | null = null;
    for (const cell of digits.keys()) {
      if (digits[cell]) continue;
      const options = optionsOf(puzzle, digits, cell);
      if (!best || options.length < best.options.length) best = { cell, options };
      if (!options.length) return;
    }
    if (!best) return void found.push([...digits]);
    for (const digit of best.options) {
      digits[best.cell] = digit;
      visit();
    }
    digits[best.cell] = 0;
  };
  visit();
  return found;
}

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/jigsaw-sudoku.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; areas: string; givens: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, areas, givens, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(puzzle.areas.join(''), areas);
    assert.equal(puzzle.givens.join(''), givens);
    assert.equal(puzzle.solution.join(''), solution);
  }
});

test('every area is one crooked piece with each digit once', () => {
  for (const puzzle of puzzles) {
    const { size, areas, solution, givens } = puzzle;
    const shape = kinds[puzzle.kind];
    for (const [index, house] of housesOf(puzzle).entries()) {
      assert.equal(house.length, size, nameOf(puzzle));
      assert.equal(new Set(house.map((cell) => solution[cell])).size, size, nameOf(puzzle));
      if (index < 2 * size) continue;
      const seen = new Set([house[0]]);
      for (const cell of seen) {
        for (const next of neighboursOf(size, cell)) if (areas[next] === areas[cell]) seen.add(next);
      }
      assert.equal(seen.size, size, `${nameOf(puzzle)} has an area in two pieces`);
      assert.ok(new Set(house.map((cell) => cell % size)).size > 1, 'an area is a column');
      assert.ok(new Set(house.map((cell) => Math.floor(cell / size))).size > 1, 'an area is a row');
    }
    assert.ok(Math.min(...solution) === 1 && Math.max(...solution) === size);
    assert.ok(givens.every((digit, cell) => !digit || digit === solution[cell]));
    assert.ok(givens.filter(Boolean).length >= shape.givens);
    // Given digits always come in pairs, opposite each other.
    assert.ok(givens.every((digit, cell) => !digit === !givens[givens.length - 1 - cell]));
  }
  const looks = new Set(puzzles.map(({ areas }) => areas.join('')));
  assert.ok(looks.size > puzzles.length * 0.45, 'the areas hardly change');
});

test('a search that tries everything finds exactly one solution', () => {
  for (const puzzle of puzzles) {
    assert.deepEqual(solutionsOf(puzzle), [[...puzzle.solution]], nameOf(puzzle));
  }
});

test('easy never needs a comparison of groups, hard does', () => {
  for (const puzzle of puzzles) {
    const shape = kinds[puzzle.kind];
    const isSimple = solve(puzzle, puzzle.givens, false).digits.every(Boolean);
    assert.equal(isSimple, shape.level === 'easy', nameOf(puzzle));
    const { digits, hardSteps } = solve(puzzle, puzzle.givens, true);
    assert.deepEqual(digits, [...puzzle.solution]);
    assert.ok(hardSteps >= shape.hardSteps);
    if (shape.level === 'hard') assert.ok(puzzle.twins.length, 'the help page promises such a pair');
  }
});

test('two cells left over between lines and areas have the same digit in every full board', () => {
  for (const puzzle of puzzles) {
    for (const { cells, because } of puzzle.twins) {
      const [one, two] = cells;
      assert.equal(puzzle.solution[one], puzzle.solution[two], nameOf(puzzle));
      assert.ok(because.includes(one) && because.includes(two));
      assert.equal(because.length % puzzle.size, 1);
    }
  }
  // Two rows, and two areas that swap one cell with the rows below.
  const areas = [0, 0, 0, 1, 1, 1, 0, 0, 2, 1, 1, 1, 0, 2, 2, 3, 3, 3, 2, 2, 2, 3, 3, 3];
  const more = [4, 4, 4, 5, 5, 5, 4, 4, 4, 5, 5, 5];
  const net = netOf(6, [...areas, ...more]);
  assert.ok(net.twins.some(({ cells }) => cells.join() === '8,12'));
  const digits = Array.from({ length: 36 }, () => 0).with(8, 5);
  assert.deepEqual(nextStep(net, digits), {
    reason: 'twin',
    cell: 12,
    digit: 5,
    because: net.twins.find(({ cells }) => cells.join() === '8,12')!.because,
    twin: 8,
  });
});

/** Check what the sentence of a hint says, without the code that made it. */
function assertTrue(puzzle: Puzzle, marks: Marks, hint: Hint) {
  const { digits } = marks;
  const { cell, digit, because, reason } = hint;
  const about = `${nameOf(puzzle)} ${reason} at ${cell}`;
  const houses = housesOf(puzzle);
  const keeps = (reason !== 'wrong' && hint.keeps) || new Map<number, number>();
  const isHouse = houses.some((house) => house.join() === because.join());
  const mine = houses.filter((house) => house.includes(cell));

  if (reason === 'last') {
    assert.ok(isHouse, about);
    assert.deepEqual(
      because.filter((other) => !digits[other]),
      [cell],
      about,
    );
  }
  if (reason === 'only') {
    assert.deepEqual(new Set(because), new Set(mine.flat()), about);
    assert.deepEqual(optionsOf(puzzle, digits, cell), [digit], about);
  }
  if (reason === 'place') {
    assert.ok(isHouse, about);
    const homes = because.filter((other) => optionsOf(puzzle, digits, other).includes(digit));
    assert.deepEqual(homes, [cell], about);
  }
  if (reason === 'twin') {
    assert.equal(digits[hint.twin!], digit, about);
    assert.deepEqual([...sameFor(marks, hint)], [hint.twin], about);
    // The marked lines without one of the two, or with the other, are as many whole areas.
    const lines = because.slice(0, -1);
    const outer = because.at(-1)!;
    const inner = outer === cell ? hint.twin! : cell;
    assert.ok([cell, hint.twin].includes(outer) && lines.includes(inner), about);
    const covered = new Set([...lines.filter((other) => other !== inner), outer]);
    const areas = new Set([...covered].map((other) => puzzle.areas[other]));
    assert.equal(areas.size * puzzle.size, covered.size, about);
  }
  if (reason === 'taken' || reason === 'kept') {
    // One cell alone never needs a digit for itself: that would be its digit.
    assert.ok(keeps.size > 1, about);
    if (reason === 'taken') assert.ok(!keeps.has(cell), about);
    /** Whether these digits must be in these cells: no finished house can do without them. */
    const mustKeep = (cells: readonly number[], own: readonly number[]) =>
      houses.some(
        (house) =>
          cells.every((other) => house.includes(other)) &&
          ((own.length === 1 &&
            house.every(
              (other) => cells.includes(other) || !optionsOf(puzzle, digits, other).includes(own[0]),
            )) ||
            (own.length === cells.length &&
              cells.every((other) =>
                optionsOf(puzzle, digits, other).every((one) => own.includes(one)),
              ))),
      );
    /** The cells that keep this digit from another cell share a house with it. */
    const isKeptFrom = (other: number, lost: number) =>
      houses
        .filter((house) => house.includes(other))
        .some((house) => {
          const keepers = [...keeps].filter(
            ([at, mask]) => house.includes(at) && at !== other && digitsIn(mask).includes(lost),
          );
          const single = keepers.map(([at]) => at);
          const pairs = keepers.flatMap(([one, mask], index) =>
            keepers
              .slice(index + 1)
              .filter(([, otherMask]) => otherMask === mask)
              .map(([two]) => [[one, two], digitsIn(mask)] as const),
          );
          // Some of them may belong to another reason, so every group of two or more is tried.
          const groups = upTo(1 << single.length)
            .map((bits) => single.filter((_, index) => bits & (1 << index)))
            .filter(({ length }) => length > 1);
          return (
            groups.some((cells) => mustKeep(cells, [lost])) ||
            pairs.some(([cells, own]) => mustKeep(cells, own))
          );
        });
    if (reason === 'taken') {
      assert.deepEqual(new Set(because), new Set(mine.flat()), about);
      const left = optionsOf(puzzle, digits, cell).filter((one) => !isKeptFrom(cell, one));
      assert.deepEqual(left, [digit], about);
    } else {
      assert.ok(isHouse, about);
      const homes = because.filter(
        (other) =>
          optionsOf(puzzle, digits, other).includes(digit) &&
          (other === cell || !isKeptFrom(other, digit)),
      );
      assert.deepEqual(homes, [cell], about);
    }
  }
}

test('hints alone finish every puzzle, from any correct position, and each reason is true', () => {
  const met = new Set<string>();
  for (const puzzle of puzzles) {
    for (const start of [0, 1]) {
      // Some digits are there already, as a player might have written them.
      const some = puzzle.givens.map((digit, cell) =>
        start && (cell * 7 + puzzle.seed) % 5 === 0 ? puzzle.solution[cell] : digit,
      );
      let marks: Marks = { ...startMarks(puzzle), digits: some };
      for (let step = 0; step < 100; step++) {
        const hint = readyHint(puzzle, marks);
        if (!hint) break;
        met.add(hint.reason);
        assert.equal(hint.digit, puzzle.solution[hint.cell]);
        assertTrue(puzzle, marks, hint);
        marks = jigsawSudoku.applyHint(marks, hint);
      }
      assert.ok(isSolved(puzzle, marks), nameOf(puzzle));
    }
  }
  assert.deepEqual([...met].sort(), ['kept', 'last', 'only', 'place', 'taken', 'twin']);
});

test('a hint leaves the marked cell out of the cells that need the digit, if it can', () => {
  const own = { some: 0, all: 0 };
  for (const seed of seeds) {
    const board = createPuzzle(5, seed);
    let marks = startMarks(board);
    for (let hint = readyHint(board, marks); hint; hint = readyHint(board, marks)) {
      if (hint.reason === 'kept') {
        own.all++;
        if (hint.keeps!.has(hint.cell)) own.some++;
      }
      marks = hint.after;
    }
  }
  assert.ok(own.all > 20 && own.some < own.all / 10, JSON.stringify(own));
});

test('digits stay readable on every glass and shade', () => {
  const css = readFileSync(new URL('../src/apps/jigsaw-sudoku/game.css', import.meta.url), 'utf8');
  const colour = (pattern: RegExp) => css.match(pattern)![1];
  const parts = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  const ink = parts(colour(/--ink: (#\w{6})/));
  const light = (rgb: readonly number[]) => {
    const [red, green, blue] = rgb
      .map((value) => value / 255)
      .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const glasses = [...css.matchAll(/fill: (#\w{6})/g)].map(([, hex]) => parts(hex));
  const shades = [...css.matchAll(/--shade: rgb\(17 52 63 \/ (\d+)%\)/g)].map(([, part]) =>
    Number(part),
  );
  assert.equal(glasses.length, 4);
  assert.ok(shades.length >= 2);
  const inks = [colour(/--mark: (#\w{6})/), colour(/color: (#0a\w{4})/)].map(parts);
  for (const text of [...inks, ink]) {
    for (const glass of glasses) {
      for (const shade of [0, ...shades]) {
        const back = glass.map((value, at) => value + ((ink[at] - value) * shade) / 100);
        const contrast = (light(back) + 0.05) / (light(text) + 0.05);
        assert.ok(contrast >= 4.5, `${text} on ${glass} at ${shade}%: ${contrast}`);
      }
    }
  }
});

test('a wrong digit is the first hint, and carrying it out takes the digit away', () => {
  const puzzle = createPuzzle(0, 1);
  const at = puzzle.givens.indexOf(0);
  const marks = write(puzzle, startMarks(puzzle), at, (puzzle.solution[at] % 6) + 1);
  assert.deepEqual(hintFor(puzzle, marks), { reason: 'wrong', cell: at, digit: 0, because: [at] });
  assert.equal(readyHint(puzzle, marks)!.after.digits[at], 0);
  assert.equal(hintFor(puzzle, { ...marks, digits: puzzle.solution }), null);
});

test('a given digit cannot be changed, and a new one leaves the notes near it', () => {
  const puzzle = createPuzzle(4, 1);
  const start = startMarks(puzzle);
  const given = puzzle.givens.findIndex(Boolean);
  for (const digit of [0, 1, 2, puzzle.givens[given]]) {
    assert.equal(write(puzzle, start, given, digit), start);
  }
  let marks = start;
  for (const cell of puzzle.solution.keys()) marks = toggleNote(marks, cell, 5);
  assert.equal(marks.notes[given], 0, 'a given digit has no notes');
  const at = puzzle.givens.indexOf(0);
  const written = write(puzzle, marks, at, 5);
  for (const cell of puzzle.solution.keys()) {
    if (puzzle.givens[cell] || cell === at) continue;
    const isNear =
      Math.floor(cell / 9) === Math.floor(at / 9) ||
      cell % 9 === at % 9 ||
      puzzle.areas[cell] === puzzle.areas[at];
    assert.equal(written.notes[cell] > 0, !isNear, String(cell));
  }
  assert.equal(write(puzzle, written, at, 5).digits[at], 0);
  assert.equal(marks.digits[at], 0, 'the old marks never change');
});

test('a digit that is there twice in a row, column or area is found', () => {
  const puzzle = createPuzzle(5, 1);
  assert.equal(clashesOf(puzzle, startMarks(puzzle)).size, 0);
  for (const house of housesOf(puzzle)) {
    const [one, two] = house;
    const digits = puzzle.solution.map(() => 0).with(one, 4);
    const marks = { ...startMarks(puzzle), digits: digits.with(two, 4) };
    assert.deepEqual(new Set(clashesOf(puzzle, marks)), new Set([one, two]));
  }
});

test('each area is drawn as one piece that stays inside its own cells', () => {
  for (const puzzle of puzzles) {
    const { size, areas } = puzzle;
    for (const area of upTo(size)) {
      const points = [...piecePath(puzzle, area).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [
        Number(x),
        Number(y),
      ]);
      assert.ok(points.length >= 12);
      for (const [x, y] of points) {
        assert.equal(areas[Math.floor(y) * size + Math.floor(x)], area, nameOf(puzzle));
      }
      // Twice the surface of the corners of the curves, without the gap: the number of cells.
      const corners = points.filter((_, index) => index % 3 === 1);
      const twice = corners.reduce((sum, [x, y], index) => {
        const [nextX, nextY] = corners[(index + 1) % corners.length];
        return sum + x * nextY - nextX * y;
      }, 0);
      assert.ok(Math.abs(twice / 2 - size) < 0.9, `${nameOf(puzzle)}: ${twice / 2}`);
    }
    const tints = tintsOf(size, areas);
    for (const cell of areas.keys()) {
      for (const next of neighboursOf(size, cell)) {
        if (areas[cell] !== areas[next]) {
          assert.notEqual(tints[areas[cell]], tints[areas[next]], nameOf(puzzle));
        }
      }
    }
  }
  // Two cells of an area that only touch at a corner do not join there.
  const pinched = { size: 3, areas: [0, 0, 0, 0, 1, 1, 0, 0, 1] };
  assert.equal(piecePath(pinched, 1).match(/Q/g)!.length, 6);
  assert.equal(creasePath({ size: 2, areas: [0, 0, 1, 1] }), 'M1 0.12v.76M1 1.12v.76');
});

test('a board that cannot be filled is given up', () => {
  const grid = gridOf(2, [0, 1, 1, 0]);
  assert.equal(fillGrid(grid, createRandom(1)), null);
  assert.equal(
    fillGrid(gridOf(4, [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3]), createRandom(1), 3),
    null,
  );
});

test('stored marks come back, and damaged ones are refused', () => {
  const puzzle = createPuzzle(0, 3);
  const [one, two] = [...puzzle.givens.keys()].filter((cell) => !puzzle.givens[cell]);
  const marks = toggleNote(write(puzzle, startMarks(puzzle), one, 4), two, 6);
  assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks);
  const start = packMarks(startMarks(puzzle));
  assert.deepEqual(unpackMarks(puzzle, start), startMarks(puzzle));
  const given = puzzle.givens.findIndex(Boolean);
  const other = String((puzzle.givens[given] % 6) + 1);
  const changed = start.slice(0, given) + other + start.slice(given + 1);
  // The small board has no 7, and a given digit never changes.
  const seven = start.slice(0, one) + '7' + start.slice(one + 1);
  for (const bad of ['', '0', `${start}0`, `${start}.`, '0'.repeat(36), changed, seven]) {
    assert.equal(unpackMarks(puzzle, bad), null, bad);
  }
  assert.equal(unpackMarks(puzzle, `${start}.${'zz'.repeat(36)}`), null);
});

test('the daily puzzle is hard at the weekend and different every day', () => {
  const friday = dayNumber(new Date(2027, 0, 1, 12));
  assert.equal(dailyNumber(friday), 1);
  assert.equal(dailyPuzzleOf(friday).kind, kindOf(9, 'easy'));
  assert.equal(dailyPuzzleOf(friday + 1).kind, kindOf(9, 'hard'));
  assert.equal(dailyPuzzleOf(friday + 3).kind, kindOf(9, 'easy'));
  const month = upTo(30).map((index) => dailyPuzzleOf(friday + index).seed);
  assert.equal(new Set(month).size, 30);
});

test('an unknown size or seed is refused', () => {
  for (const kind of [-1, kinds.length, 0.5, Number.NaN]) {
    assert.throws(() => createPuzzle(kind, 1), RangeError);
  }
  for (const seed of [-1, 2 ** 32, 1.5]) assert.throws(() => createPuzzle(0, seed), RangeError);
});
