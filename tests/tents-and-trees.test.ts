import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  dailyNumber,
  dailyPuzzleOf,
  packMarks,
  tentsAndTrees,
  unpackMarks,
} from '../src/apps/tents-and-trees/puzzle.ts';
import {
  applyHint,
  clashesOf,
  createPuzzle,
  cycle,
  EMPTY,
  fill,
  GRASS,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  obviousTrees,
  ruledOut,
  startMarks,
  TENT,
  tentsOf,
  type Marks,
  type Puzzle,
} from '../src/apps/tents-and-trees/rules.ts';
import { solve, type Net } from '../src/apps/tents-and-trees/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 1);
const puzzles = allKinds.flatMap((kind) => seeds.map((seed) => createPuzzle(kind, seed)));
const nameOf = ({ kind, seed }: Puzzle) => `${kind}/${seed}`;

/** How far apart two squares are, worked out without any code of the game. */
function apart(size: number, one: number, two: number): [number, number] {
  return [
    Math.abs(Math.floor(one / size) - Math.floor(two / size)),
    Math.abs((one % size) - (two % size)),
  ];
}
const isBeside = (size: number, one: number, two: number) =>
  apart(size, one, two).reduce((sum, part) => sum + part) === 1;
const isTouching = (size: number, one: number, two: number) => Math.max(...apart(size, one, two)) === 1;

/**
 * Every set of tents that obeys the rules, found by giving each tree a tent in every way.
 * It shares no code with the solver.
 */
function solutionsOf({ size, trees, counts }: Net): string[] {
  const found = new Set<string>();
  const tents: number[] = [];
  const left = [...counts];
  const open = trees.map((tree) =>
    Array.from({ length: size * size }, (_, cell) => cell).filter(
      (cell) => isBeside(size, tree, cell) && !trees.includes(cell),
    ),
  );
  const visit = (todo: readonly number[]) => {
    if (!todo.length) {
      if (left.every((count) => count === 0)) found.add(tents.toSorted((a, b) => a - b).join());
      return;
    }
    // The tree with the fewest places first, or the search takes far too long.
    const ways = todo.map((tree) =>
      open[tree].filter(
        (cell) =>
          left[Math.floor(cell / size)] > 0 &&
          left[size + (cell % size)] > 0 &&
          tents.every((tent) => tent !== cell && !isTouching(size, tent, cell)),
      ),
    );
    const best = ways.reduce((least, way, at) => (way.length < ways[least].length ? at : least), 0);
    for (const cell of ways[best]) {
      tents.push(cell);
      left[Math.floor(cell / size)]--;
      left[size + (cell % size)]--;
      visit(todo.filter((_, at) => at !== best));
      tents.pop();
      left[Math.floor(cell / size)]++;
      left[size + (cell % size)]++;
    }
  };
  visit([...trees.keys()]);
  return [...found];
}

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/tents-and-trees.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; trees: string; counts: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, trees, counts, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(puzzle.trees.join(' '), trees);
    assert.equal(puzzle.counts.join(' '), counts);
    assert.equal(puzzle.solution.join(' '), solution);
  }
});

test('a search that tries everything finds exactly one solution', () => {
  for (const puzzle of puzzles) {
    assert.deepEqual(solutionsOf(puzzle), [puzzle.solution.join()], nameOf(puzzle));
    assert.equal(puzzle.trees.length, kinds[puzzle.kind].tents);
    assert.equal(puzzle.solution.length, puzzle.trees.length);
  }
  assert.equal(
    new Set(puzzles.map(({ kind, trees, counts }) => `${kind}:${trees}:${counts}`)).size,
    puzzles.length,
  );
});

test('easy never looks further than one glance, hard always does', () => {
  for (const puzzle of puzzles) {
    const { level, hardSteps, obvious } = kinds[puzzle.kind];
    assert.equal(solve(puzzle, false).left === 0, level === 'easy', nameOf(puzzle));
    const whole = solve(puzzle, true);
    assert.equal(whole.left, 0);
    assert.ok(level === 'easy' || whole.hardSteps >= hardSteps);
    assert.ok(obviousTrees(puzzle) <= obvious);
  }
});

test('hints lead to the end, and each reason is true for what is on the board', () => {
  const told = new Set<string>();
  for (const puzzle of puzzles) {
    const { size, trees, counts, solution } = puzzle;
    let marks: Marks = startMarks(puzzle);
    for (let hint = hintFor(puzzle, marks); hint; hint = hintFor(puzzle, marks)) {
      const { reason, cells, adds, isTent, line } = hint;
      told.add(reason);
      const out = ruledOut(puzzle, marks);
      const isOpen = (cell: number) => marks[cell] === EMPTY && !out.has(cell) && !trees.includes(cell);
      const lineOf = (cell: number) => [Math.floor(cell / size), size + (cell % size)];
      const free = [...marks.keys()].filter(isOpen);
      assert.ok(adds.length && adds.every(isOpen), `${nameOf(puzzle)}: something new`);
      assert.ok(
        adds.every((cell) => solution.includes(cell) === isTent),
        nameOf(puzzle),
      );
      const places = free.filter((cell) => cells.some((tree) => isBeside(size, tree, cell)));
      if (reason === 'tree') assert.deepEqual(places, adds);
      if (reason === 'corner') {
        assert.ok(places.length > 1);
        for (const cell of adds) assert.ok(places.every((place) => isTouching(size, place, cell)));
      }
      if (reason === 'taken') {
        const beside = trees.filter((tree) => adds.some((cell) => isBeside(size, tree, cell)));
        assert.deepEqual(cells, beside, 'every tree beside them is named');
        for (const tree of cells) {
          assert.ok(
            tentsOf(marks).some((tent) => isBeside(size, tree, tent)),
            nameOf(puzzle),
          );
        }
      }
      if (line !== null) {
        const own = free.filter((cell) => lineOf(cell).includes(line));
        const need = counts[line] - tentsOf(marks).filter((cell) => lineOf(cell).includes(line)).length;
        /** The most tents that fit on these squares of one line. */
        const room = (squares: readonly number[]) => {
          let [count, last] = [0, -1];
          for (const cell of squares) {
            if (last >= 0 && isTouching(size, last, cell)) continue;
            count++;
            last = cell;
          }
          return count;
        };
        assert.ok(room(own) >= need);
        if (reason === 'rest') assert.deepEqual([own, own.length], [adds, need]);
        else assert.deepEqual(cells, own);
        for (const cell of adds) {
          if (reason === 'must') assert.ok(room(own.filter((one) => one !== cell)) < need);
          if (reason === 'room') {
            const rest = own.filter((one) => one !== cell && !isTouching(size, one, cell));
            assert.ok(room(rest) < need - (own.includes(cell) ? 1 : 0), nameOf(puzzle));
          }
        }
      } else assert.ok(cells.every((cell) => trees.includes(cell)));
      marks = applyHint(marks, hint);
    }
    assert.ok(isSolved(puzzle, marks), nameOf(puzzle));
  }
  assert.deepEqual([...told].sort(), ['corner', 'must', 'rest', 'room', 'taken', 'tree']);
});

test('a wrong mark is the first hint, a tent before grass, and carrying it out takes it away', () => {
  for (const puzzle of puzzles) {
    const wrong = [...startMarks(puzzle).keys()].find(
      (cell) => !puzzle.solution.includes(cell) && !puzzle.trees.includes(cell),
    )!;
    const grass = startMarks(puzzle).with(puzzle.solution[0], GRASS);
    const both = grass.with(wrong, TENT);
    const first = hintFor(puzzle, both)!;
    assert.deepEqual([first.reason, first.adds], ['wrong', [wrong]]);
    const second = hintFor(puzzle, applyHint(both, first))!;
    assert.deepEqual([second.reason, second.adds], ['wrong', [puzzle.solution[0]]]);
    assert.deepEqual(applyHint(grass, second), startMarks(puzzle));
  }
  const [puzzle] = puzzles;
  assert.equal(hintFor(puzzle, fill(puzzle, startMarks(puzzle), puzzle.solution, TENT)), null);
});

/** Trees at 0 and 7 of a 4 x 4 board; tents belong on 1 and 11. */
const small: Net = { size: 4, trees: [0, 7], counts: [1, 0, 1, 0, 0, 1, 0, 1] };

test('a tap gives a tent, grass and nothing, and trees never change', () => {
  const none = startMarks(small);
  const tent = cycle(small, none, 1);
  assert.equal(tent[1], TENT);
  const grass = cycle(small, tent, 1);
  assert.equal(grass[1], GRASS);
  assert.deepEqual(cycle(small, grass, 1), none);
  assert.equal(cycle(small, none, 0), none, 'a tree');
  // Square 15 is grass anyway, so the second tap only takes the tent away.
  const far = cycle(small, none, 15);
  assert.equal(far[15], TENT);
  assert.deepEqual(cycle(small, far, 15), none);
  assert.deepEqual(fill(small, none, [0, 1, 2], GRASS), none.with(1, GRASS).with(2, GRASS));
  assert.throws(() => cycle(small, none, 16), RangeError);
});

test('squares away from trees, around tents and in full lines are grass', () => {
  const start = [...ruledOut(small, startMarks(small))];
  // Only 1, 3 and 11 are beside a tree in a row and a column that need a tent.
  assert.deepEqual(start, [2, 4, 5, 6, 8, 9, 10, 12, 13, 14, 15]);
  const wide: Net = { size: 4, trees: [5, 6], counts: [1, 1, 1, 1, 1, 1, 1, 1] };
  const before = ruledOut(wide, startMarks(wide));
  const after = ruledOut(wide, startMarks(wide).with(1, TENT));
  assert.ok(!before.has(2) && after.has(2), 'beside a tent');
  assert.ok(!before.has(9) && after.has(9), 'in a full column');
});

test('tents that touch, crowd a line or have no tree of their own are marked', () => {
  const net: Net = { size: 5, trees: [6, 18], counts: [2, 1, 1, 1, 1, 1, 1, 1, 2, 1] };
  const marksOf = (...tents: number[]) => fill(net, startMarks(net), tents, TENT);
  const clashes = (...tents: number[]) => [...clashesOf(net, marksOf(...tents))].sort((a, b) => a - b);
  assert.deepEqual(clashes(1, 13), []);
  assert.deepEqual(clashes(1, 5), [1, 5], 'at a corner');
  assert.deepEqual(clashes(1, 4), [4], 'no tree beside it');
  assert.deepEqual(clashes(1, 11), [1, 11], 'two tents and one tree');
  assert.deepEqual(clashes(5, 7), [5, 7], 'too many in the row');
  // Two trees in a row and three tents: one tent can move to the other tree, a third one cannot.
  const pair: Net = { size: 5, trees: [11, 13], counts: [5, 5, 5, 5, 5, 5, 5, 5, 5, 5] };
  const at = (...tents: number[]) =>
    [...clashesOf(pair, fill(pair, startMarks(pair), tents, TENT))].sort((a, b) => a - b);
  for (const order of [
    [12, 10],
    [12, 14],
    [6, 12],
  ]) {
    if (order.includes(6)) assert.deepEqual(at(...order), [6, 12], 'they touch');
    else assert.deepEqual(at(...order), []);
  }
  assert.deepEqual(at(10, 12, 14), [10, 12, 14]);
});

test('whether tents have trees does not depend on their order', () => {
  // Compared with trying every way to give each tent a tree.
  const canAll = (net: Net, tents: readonly number[], used: readonly number[] = []): boolean =>
    !tents.length ||
    net.trees.some(
      (tree) =>
        !used.includes(tree) &&
        isBeside(net.size, tree, tents[0]) &&
        canAll(net, tents.slice(1), [...used, tree]),
    );
  let random = 7;
  const next = (below: number) => (random = (random * 48_271) % 0x7fff_ffff) % below;
  let broken = 0;
  for (let round = 0; round < 1_500; round++) {
    const cells = Array.from({ length: 25 }, (_, cell) => cell).sort(() => next(3) - 1);
    const trees = cells.slice(0, 5).sort((a, b) => a - b);
    const net: Net = { size: 5, trees, counts: new Array<number>(10).fill(5) };
    const tents = cells
      .slice(5)
      .filter((cell, at, all) => all.slice(0, at).every((other) => !isTouching(5, other, cell)))
      .slice(0, 4);
    const clashes = clashesOf(net, fill(net, startMarks(net), tents, TENT));
    if (clashes.size) broken++;
    const apartTents = tents.every((a) => tents.every((b) => a === b || !isTouching(5, a, b)));
    assert.ok(apartTents);
    assert.equal(clashes.size === 0, canAll(net, tents), `${trees} / ${tents}`);
  }
  assert.ok(broken > 100 && broken < 1_450, String(broken));
});

test('the last right tent ends the game, and grass does not matter', () => {
  for (const puzzle of puzzles) {
    const end = fill(puzzle, startMarks(puzzle), puzzle.solution, TENT);
    assert.ok(isSolved(puzzle, end));
    assert.equal(clashesOf(puzzle, end).size, 0);
    assert.ok(!isSolved(puzzle, end.with(puzzle.solution[0], EMPTY)));
    const other = [...end.keys()].find((cell) => end[cell] === EMPTY && !puzzle.trees.includes(cell))!;
    assert.ok(isSolved(puzzle, end.with(other, GRASS)));
    assert.ok(!isSolved(puzzle, end.with(other, TENT)));
  }
});

test('stored marks come back, and damaged ones do not', () => {
  for (const puzzle of puzzles) {
    const end = fill(puzzle, startMarks(puzzle), puzzle.solution, TENT);
    assert.deepEqual(tentsAndTrees.unpack(puzzle, packMarks(end)), end);
  }
  const empty = '0'.repeat(16);
  assert.ok(unpackMarks(small, empty));
  for (const bad of ['', empty + '0', empty.slice(1), '3' + empty.slice(1), 'x' + empty.slice(1)]) {
    assert.equal(unpackMarks(small, bad), null, bad);
  }
  assert.equal(unpackMarks(small, '2' + empty.slice(1)), null, 'a tent on a tree');
  assert.throws(() => createPuzzle(kinds.length, 1), RangeError);
  assert.throws(() => createPuzzle(0, -1), RangeError);
});

test('the daily puzzle is 8 x 8, hard at the weekend, and differs from day to day', () => {
  const friday = dayNumber(new Date(2027, 0, 1, 12));
  const week = Array.from({ length: 7 }, (_, index) => dailyPuzzleOf(friday + index));
  const [easy, hard] = [kindOf(8, 'easy'), kindOf(8, 'hard')];
  assert.deepEqual(
    week.map(({ kind }) => kind),
    [easy, hard, hard, easy, easy, easy, easy],
  );
  assert.equal(new Set(week.map(({ seed }) => seed)).size, 7);
  assert.deepEqual([dailyNumber(friday), dailyNumber(friday + 30), dailyNumber(1)], [1, 31, 1]);
});

test('every language has short, separate copy', () => {
  const folder = new URL('../src/apps/tents-and-trees/locales/', import.meta.url);
  const files = readdirSync(folder);
  assert.ok(!files.includes('vi.json'));
  const titles = new Set<string>();
  for (const file of files) {
    const { title, description, steps, ui } = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
    assert.ok(title.length <= 65, `${file}: ${title.length} characters`);
    assert.ok(description.length <= 170, `${file}: ${description.length} characters`);
    assert.equal(steps.length, 3, file);
    // What a hint shows, and what a screen reader says, is told apart by these words alone.
    assert.equal(new Set([ui.tent, ui.tree, ui.grass, ui.empty]).size, 4, file);
    titles.add(title);
  }
  assert.equal(titles.size, files.length);
});
