import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { cellsOf, edgeBetween, viewOf, type Lines } from '../src/apps/number-path/grid.ts';
import { dailyNumber, dailyPuzzleOf, numberPath } from '../src/apps/number-path/puzzle.ts';
import {
  applyHint,
  clashesOf,
  createPuzzle,
  draw,
  erase,
  hintFor,
  isSolved,
  kindOf,
  kinds,
  linesAlong,
  noLines,
  packLines,
  reached,
  unpackLines,
  type Puzzle,
} from '../src/apps/number-path/rules.ts';
import { solve } from '../src/apps/number-path/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 1);
const puzzles = allKinds.flatMap((kind) => seeds.map((seed) => createPuzzle(kind, seed)));
const nameOf = ({ kind, seed }: Puzzle) => `${kind}/${seed}`;

/** Neighbours without a wall, worked out without any code of the game. */
function openTo({ size, walls }: Puzzle, cell: number): number[] {
  const near: number[] = [];
  if (cell % size < size - 1 && !walls.has(2 * cell)) near.push(cell + 1);
  if (cell % size > 0 && !walls.has(2 * (cell - 1))) near.push(cell - 1);
  if (cell + size < size * size && !walls.has(2 * cell + 1)) near.push(cell + size);
  if (cell >= size && !walls.has(2 * (cell - size) + 1)) near.push(cell - size);
  return near;
}

/** Every line from 1 that obeys the rules, found by trying all ways. It shares no code with the solver. */
function solutionsOf(puzzle: Puzzle, atMost = 2): number[][] {
  const { numbers } = puzzle;
  const last = Math.max(...numbers);
  const near = numbers.map((_, cell) => openTo(puzzle, cell));
  const found: number[][] = [];
  const isUsed = numbers.map(() => false);
  const path: number[] = [];
  const visit = (cell: number, next: number) => {
    if (found.length >= atMost) return;
    const number = numbers[cell];
    if (number && number !== next) return;
    if (number === last && path.length < numbers.length - 1) return;
    isUsed[cell] = true;
    path.push(cell);
    if (path.length === numbers.length) found.push([...path]);
    // An empty cell that is not beside the line and has fewer than two ways left ends the search.
    else if (
      numbers.every((other, at) => {
        if (isUsed[at]) return true;
        const ways = near[at].filter((to) => !isUsed[to] || to === cell).length;
        return ways >= (other === last ? 1 : 2);
      })
    ) {
      for (const to of near[cell]) if (!isUsed[to]) visit(to, number ? next + 1 : next);
    }
    path.pop();
    isUsed[cell] = false;
  };
  visit(numbers.indexOf(1), 1);
  return found;
}

test('a seed always gives the same puzzle, also in links already sent', () => {
  const fixture = JSON.parse(
    readFileSync(new URL('./fixtures/number-path.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; numbers: string; walls: string; solution: string }[];
  assert.deepEqual([...new Set(fixture.map(({ kind }) => kind))], allKinds);
  for (const { kind, seed, numbers, walls, solution } of fixture) {
    const puzzle = createPuzzle(kind, seed);
    assert.equal(puzzle.numbers.join(' '), numbers);
    assert.equal([...puzzle.walls].sort((one, other) => one - other).join(' '), walls);
    assert.equal(packLines(linesAlong(puzzle.size, puzzle.path)), solution);
  }
});

test('the line of every puzzle goes through each cell once and meets the numbers in order', () => {
  for (const puzzle of puzzles) {
    const { size, path, numbers } = puzzle;
    assert.equal(path.length, size * size);
    assert.equal(new Set(path).size, size * size);
    for (const [index, cell] of path.entries()) {
      if (index) assert.ok(openTo(puzzle, path[index - 1]).includes(cell), nameOf(puzzle));
    }
    const met = path.map((cell) => numbers[cell]).filter(Boolean);
    const amount = kinds[puzzle.kind].numbers;
    assert.deepEqual(
      met,
      Array.from({ length: amount }, (_, index) => index + 1),
    );
    assert.ok(numbers[path[0]] === 1 && numbers[path.at(-1)!] === amount);
  }
  assert.equal(new Set(puzzles.map(({ kind, path }) => `${kind}:${path.join()}`)).size, puzzles.length);
});

test('a search that tries everything finds exactly one solution', () => {
  for (const puzzle of puzzles) {
    assert.deepEqual(solutionsOf(puzzle), [[...puzzle.path]], nameOf(puzzle));
  }
});

test('easy never needs a look ahead, hard always does, and no wall is left over', () => {
  for (const puzzle of puzzles) {
    const isHard = kinds[puzzle.kind].level === 'hard';
    assert.equal(isSolved(puzzle, solve(puzzle, noLines(puzzle), false).lines), !isHard);
    assert.ok(isSolved(puzzle, solve(puzzle, noLines(puzzle), true).lines), nameOf(puzzle));
    for (const wall of puzzle.walls) {
      const shape = { ...puzzle, walls: new Set([...puzzle.walls].filter((one) => one !== wall)) };
      assert.ok(!isSolved(shape, solve(shape, noLines(shape), isHard).lines), nameOf(puzzle));
    }
  }
});

test('hints lead to the end, and each reason is true for what is on the board', () => {
  const told = new Map<string, number>();
  for (const puzzle of puzzles) {
    const answer = linesAlong(puzzle.size, puzzle.path);
    const last = Math.max(...puzzle.numbers);
    const roomOf = (cell: number) => ([1, last].includes(puzzle.numbers[cell]) ? 1 : 2);
    let lines: Lines = noLines(puzzle);
    for (let hint = hintFor(puzzle, lines); hint; hint = hintFor(puzzle, lines)) {
      const { cell, edges, reason, because } = hint;
      told.set(reason, (told.get(reason) ?? 0) + 1);
      assert.ok(edges.length && edges.every((edge) => answer[edge] && !lines[edge]), nameOf(puzzle));
      assert.ok(edges.every((edge) => cellsOf(puzzle.size, edge)!.includes(cell)));
      const { degrees, pieceOf } = viewOf(puzzle, lines);
      assert.equal(degrees[cell] + edges.length, roomOf(cell));
      const others = openTo(puzzle, cell).filter((to) => {
        const edge = edgeBetween(puzzle.size, cell, to)!;
        return !lines[edge] && !edges.includes(edge) && degrees[to] < roomOf(to);
      });
      if (reason === 'ways') assert.deepEqual(others, [], 'another way is open');
      const isOut = (from: number, to: number, now: Lines) =>
        clashesOf(puzzle, now.with(edgeBetween(puzzle.size, from, to)!, true)).size > 0;
      const isEarly = (from: number, to: number, now: Lines) => {
        const view = viewOf(puzzle, now).pieceOf;
        if (view[from] === view[to]) return true;
        const ends = [...view[from].numbers, ...view[to].numbers];
        const length = view[from].cells.length + view[to].cells.length;
        return ends.includes(1) && ends.includes(last) && length < puzzle.numbers.length;
      };
      const isBanned = (from: number, to: number, now: Lines) =>
        isEarly(from, to, now) || isOut(from, to, now);
      if (reason === 'early') {
        assert.ok(others.length && others.every((to) => isEarly(cell, to, lines)), nameOf(puzzle));
      }
      if (reason === 'order') {
        assert.ok(
          others.every((to) => isBanned(cell, to, lines)),
          nameOf(puzzle),
        );
        assert.ok(others.some((to) => pieceOf[to] !== pieceOf[cell] && isOut(cell, to, lines)));
      }
      if (reason === 'trap') {
        const free = others.filter((to) => !isBanned(cell, to, lines));
        assert.ok(free.length);
        for (const to of free) {
          // After this line one of the named cells has too few ways that the rules allow.
          const then = lines.with(edgeBetween(puzzle.size, cell, to)!, true);
          const after = viewOf(puzzle, then).degrees;
          const isStuck = because.some((one) => {
            const ways = openTo(puzzle, one).filter(
              (next) =>
                !then[edgeBetween(puzzle.size, one, next)!] &&
                after[next] < roomOf(next) &&
                !isBanned(one, next, then),
            );
            return ways.length < roomOf(one) - after[one];
          });
          assert.ok(isStuck, nameOf(puzzle));
        }
      }
      assert.equal(because.length > 0, reason === 'trap');
      assert.ok(!because.some((one) => degrees[one] >= roomOf(one)), 'a finished cell is not stuck');
      lines = applyHint(lines, hint);
    }
    assert.ok(isSolved(puzzle, lines), nameOf(puzzle));
  }
  assert.deepEqual([...told.keys()].sort(), ['early', 'order', 'trap', 'ways']);
});

test('a wrong line is the first hint, and carrying it out takes the line away', () => {
  for (const puzzle of puzzles) {
    const answer = linesAlong(puzzle.size, puzzle.path);
    const wrong = [...answer.keys()].find(
      (edge) => !answer[edge] && !puzzle.walls.has(edge) && cellsOf(puzzle.size, edge),
    )!;
    const lines = draw(puzzle, noLines(puzzle), ...cellsOf(puzzle.size, wrong)!)!;
    const hint = hintFor(puzzle, lines)!;
    assert.deepEqual([hint.reason, hint.edges], ['wrong', [wrong]]);
    assert.deepEqual(applyHint(lines, hint), noLines(puzzle));
  }
  const [puzzle] = puzzles;
  assert.equal(hintFor(puzzle, linesAlong(puzzle.size, puzzle.path)), null);
});

/** A board of 3 x 3 with 1 top left, 2 in the middle and 3 bottom right, and a wall below cell 2. */
const small = { size: 3, numbers: [1, 0, 0, 0, 2, 0, 0, 0, 3], walls: new Set([5]) };
const along = (...cells: number[]) => linesAlong(3, cells);

test('lines obey walls, rings, full cells and the edge', () => {
  const none = noLines(small);
  assert.equal(draw(small, none, 2, 5), null, 'through a wall');
  assert.equal(draw(small, none, 2, 3), null, 'around the edge');
  assert.equal(draw(small, none, 0, 4), null, 'across');
  assert.equal(draw(small, along(0, 1, 4, 3), 3, 0), null, 'the first number has one line only');
  assert.equal(draw(small, along(3, 4, 7, 6), 6, 3), null, 'a ring');
  assert.equal(draw(small, along(3, 4, 5), 1, 4), null, 'into a full cell');
  assert.deepEqual(draw(small, along(0, 1), 0, 1), along(0, 1));
  assert.deepEqual(erase(along(0, 1), 0), none);
});

test('a line out of a full cell cuts off what is behind it', () => {
  // What comes from 1 stays, whichever way the line was drawn.
  assert.deepEqual(draw(small, along(0, 1, 4, 5), 4, 7), along(0, 1, 4, 7));
  assert.deepEqual(draw(small, along(5, 4, 1, 0), 4, 7), along(0, 1, 4, 7));
  // A new line from 1 drops the old one.
  assert.deepEqual(draw(small, along(0, 1, 2), 0, 3), along(0, 3));
  // What comes from the last number stays, or else the longer part.
  assert.deepEqual(draw(small, along(8, 7, 4, 1), 4, 5), along(8, 7, 4, 5));
  assert.deepEqual(draw(small, along(3, 6, 7, 4), 7, 8), along(3, 6, 7, 8));
});

test('numbers out of order are marked, and the end counts only when all is right', () => {
  const order = { ...small, numbers: [1, 3, 0, 0, 2, 0, 0, 0, 4], walls: new Set<number>() };
  assert.deepEqual([...clashesOf(order, along(0, 1, 2))].sort(), [0, 1]);
  assert.equal(clashesOf(order, along(0, 3, 4, 1)).size, 0);
  // Downwards, from 3 to 2, is in order too.
  assert.equal(clashesOf(order, along(1, 4, 3)).size, 0);
  const whole = { ...small, walls: new Set<number>() };
  const end = along(0, 1, 2, 5, 4, 3, 6, 7, 8);
  assert.ok(isSolved(whole, end));
  assert.equal(reached(whole, end), 9);
  assert.ok(!isSolved(whole, along(0, 1, 4, 7, 8)), 'cells are left over');
  assert.equal(reached(whole, along(0, 1, 4, 7, 8)), 5);
  assert.ok(!isSolved(whole, noLines(whole)));
  const mixed = { ...whole, numbers: [1, 3, 0, 0, 2, 0, 0, 0, 4] };
  assert.ok(!isSolved(mixed, end), 'through every cell, but in the wrong order');
});

test('stored lines come back, and damaged ones do not', () => {
  const lines = along(0, 1, 4, 5);
  assert.equal(packLines(lines), '120010000');
  assert.deepEqual(unpackLines(small, packLines(lines)), lines);
  for (const bad of [
    '',
    '12001000',
    '1200100000',
    '12001000x',
    '400000000',
    // Through the wall, off the board on both sides, twice from the first number, and a ring.
    '002000000',
    '001000000',
    '000000020',
    '300000000',
    '000320100',
    // A ring with a tail: following it would never end.
    '330100000',
    '032010000',
  ]) {
    assert.equal(unpackLines(small, bad), null, bad);
  }
  for (const puzzle of puzzles) {
    const end = linesAlong(puzzle.size, puzzle.path);
    assert.deepEqual(numberPath.unpack(puzzle, numberPath.pack(end)), end);
  }
});

test('the daily puzzle is 7 x 7, hard at the weekend, and differs from day to day', () => {
  const friday = dayNumber(new Date(2027, 0, 1, 12));
  const week = Array.from({ length: 7 }, (_, index) => dailyPuzzleOf(friday + index));
  const [easy, hard] = [kindOf(7, 'easy'), kindOf(7, 'hard')];
  assert.deepEqual(
    week.map(({ kind }) => kind),
    [easy, hard, hard, easy, easy, easy, easy],
  );
  assert.equal(new Set(week.map(({ seed }) => seed)).size, 7);
  assert.deepEqual([dailyNumber(friday), dailyNumber(friday + 30), dailyNumber(1)], [1, 31, 1]);
});

test('every language has short, separate copy, and no brand in it', () => {
  const folder = new URL('../src/apps/number-path/locales/', import.meta.url);
  const files = readdirSync(folder);
  assert.ok(!files.includes('vi.json'));
  const titles = new Set<string>();
  for (const file of files) {
    const text = readFileSync(new URL(file, folder), 'utf8');
    const { title, description, ui } = JSON.parse(text);
    assert.ok(title.length <= 65, `${file}: ${title.length} characters`);
    assert.ok(description.length <= 170, `${file}: ${description.length} characters`);
    assert.equal(new Set([ui.up, ui.down, ui.left, ui.right]).size, 4, file);
    assert.doesNotMatch(text, /\b(zip|linkedin|hidato|numbrix)\b/i, file);
    titles.add(title);
  }
  assert.equal(titles.size, files.length);
});
