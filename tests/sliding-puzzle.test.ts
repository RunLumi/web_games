import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  dailyNumber,
  dailyPuzzleOf,
  packMarks,
  slidingPuzzle,
  unpackMarks,
} from '../src/apps/sliding-puzzle/puzzle.ts';
import {
  applyHint,
  canBeSolved,
  createPuzzle,
  fewestMoves,
  hintFor,
  isSolved,
  kindOf,
  lineTo,
  MAX_MOVES,
  sizes,
  slide,
  stagesOf,
  startMarks,
  type Marks,
  type Puzzle,
} from '../src/apps/sliding-puzzle/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const seeds = Array.from({ length: 40 }, (_, index) => index * 7919 + 1);
const puzzles = sizes.flatMap((_, kind) => seeds.map((seed) => createPuzzle(kind, seed)));
const nameOf = ({ kind, seed }: Puzzle) => `${kind}/${seed}`;
const done = (size: number) =>
  Array.from({ length: size * size }, (_, cell) => (cell + 1) % (size * size));

/**
 * How many slides every 3 x 3 board is away from the finished one, found by walking backwards from
 * it to all boards. It shares no code with the game.
 */
function walkAll(): Map<string, number> {
  const far = new Map([['123456780', 0]]);
  for (const [board, steps] of far) {
    const gap = board.indexOf('0');
    for (const [down, right] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const [row, column] = [Math.floor(gap / 3) + down, (gap % 3) + right];
      if (row < 0 || row > 2 || column < 0 || column > 2) continue;
      const signs = [...board];
      [signs[gap], signs[row * 3 + column]] = [signs[row * 3 + column], '0'];
      const next = signs.join('');
      if (!far.has(next)) far.set(next, steps + 1);
    }
  }
  return far;
}
const far = walkAll();

test('half of all 3 x 3 orders can be solved, and the game knows which', () => {
  assert.equal(far.size, 181_440);
  assert.equal(Math.max(...[...far.values()].slice(-10)), 31);
  // Every 500th board can be solved, and with two tiles exchanged it cannot.
  for (const [index, board] of [...far.keys()].entries()) {
    if (index % 500) continue;
    const tiles = [...board].map(Number);
    assert.ok(canBeSolved(3, tiles), board);
    const [one, two] = [tiles.indexOf(1), tiles.indexOf(2)];
    assert.ok(!canBeSolved(3, tiles.with(one, 2).with(two, 1)), board);
  }
});

test('the fewest moves are exact, also for the farthest boards', () => {
  const boards = [...far.entries()];
  const some = [...boards.filter((_, index) => index % 1_500 === 0), ...boards.slice(-5)];
  for (const [board, steps] of some) assert.equal(fewestMoves(3, [...board].map(Number)), steps, board);
  assert.equal(fewestMoves(3, [2, 1, 3, 4, 5, 6, 7, 8, 0]), null);
  assert.equal(fewestMoves(4, done(4)), null);
});

test('a seed always gives the same board, well shuffled and solvable', () => {
  const kept = JSON.parse(
    readFileSync(new URL('./fixtures/sliding-puzzle.json', import.meta.url), 'utf8'),
  ) as { kind: number; seed: number; start: string }[];
  assert.ok(kept.length >= 9);
  for (const { kind, seed, start } of kept) {
    assert.equal(createPuzzle(kind, seed).start.join(' '), start, `${kind}/${seed}`);
  }
  for (const puzzle of puzzles) {
    const { size, start } = puzzle;
    assert.deepEqual(
      start.toSorted((one, two) => one - two),
      [...start.keys()],
    );
    assert.equal(start.at(-1), 0);
    assert.ok(canBeSolved(size, start), nameOf(puzzle));
    if (size === 3) assert.ok(far.get(start.join(''))! >= 12, nameOf(puzzle));
  }
  assert.equal(new Set(puzzles.map(({ start }) => start.join())).size, puzzles.length);
  assert.throws(() => createPuzzle(sizes.length, 1), RangeError);
});

test('a press slides the whole line to the gap, and nothing else moves', () => {
  const start: Marks = { tiles: done(4), moves: 5 };
  // The gap is at the bottom right: the whole last row, the whole last column.
  assert.deepEqual(lineTo(4, start.tiles, 12), [14, 13, 12]);
  assert.deepEqual(slide(4, start, 12), {
    tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 0, 13, 14, 15],
    moves: 8,
  });
  assert.deepEqual(slide(4, start, 3).tiles, [1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8, 13, 14, 15, 12]);
  // And back again.
  assert.deepEqual(slide(4, slide(4, start, 12), 15).tiles, start.tiles);
  for (const cell of [0, 5, 10, 15]) assert.equal(slide(4, start, cell), start);
  // 3 and 4 are neighbours in the list but not on the board.
  const edge: Marks = { tiles: [1, 2, 3, 0, 4, 5, 6, 7, 8], moves: 0 };
  assert.equal(slide(3, edge, 2), edge);
  assert.equal(slide(4, { ...start, moves: MAX_MOVES }, 12).moves, MAX_MOVES);
});

test('hints lead every board home and never disturb what is finished', () => {
  const reasons = new Set<string>();
  for (const puzzle of puzzles) {
    const { size } = puzzle;
    let marks = startMarks(puzzle);
    let count = 0;
    for (let hint = hintFor(puzzle, marks); hint; hint = hintFor(puzzle, marks)) {
      reasons.add(hint.reason);
      assert.ok(++count <= stagesOf(size).length, nameOf(puzzle));
      assert.ok(hint.path.length > 0);
      const after = applyHint(size, marks, hint);
      // Each press moves one tile.
      assert.equal(after.moves, marks.moves + hint.path.length);
      for (const [index, goal] of hint.goals.entries()) {
        assert.equal(after.tiles[goal], hint.tiles[index], nameOf(puzzle));
      }
      const before = stagesOf(size).slice(
        0,
        stagesOf(size).findIndex((stage) => stage[0] === hint.tiles[0]),
      );
      for (const tile of before.flat()) assert.equal(after.tiles[tile - 1], tile, nameOf(puzzle));
      marks = after;
    }
    assert.ok(isSolved(puzzle, marks), nameOf(puzzle));
  }
  assert.deepEqual([...reasons].toSorted(), ['end', 'pair', 'tile']);
  for (const size of sizes) {
    assert.deepEqual(
      stagesOf(size)
        .flat()
        .toSorted((one, two) => one - two),
      done(size).slice(0, -1),
    );
  }
  assert.equal(hintFor({ size: 4 }, { tiles: done(4) }), null);
});

test('stored boards come back, and damaged or impossible ones do not', () => {
  for (const puzzle of puzzles) {
    const marks = { tiles: puzzle.start, moves: 123 };
    assert.deepEqual(slidingPuzzle.unpack(puzzle, packMarks(marks)), marks);
  }
  const three = { size: 3 };
  assert.ok(unpackMarks(three, '123456780.0'));
  for (const bad of [
    '',
    '123456780',
    '123456780.',
    '123456780.x',
    '123456780.123456',
    '12345678.0',
    '1234567809.0',
    '113456780.0',
    '923456780.0',
    // Two tiles changed places, so it can never be solved.
    '213456780.0',
  ]) {
    assert.equal(unpackMarks(three, bad), null, bad);
  }
});

test('the daily puzzle is always 4 x 4 and differs from day to day', () => {
  const first = dayNumber(new Date(2027, 0, 1, 12));
  const week = Array.from({ length: 7 }, (_, index) => dailyPuzzleOf(first + index));
  assert.ok(week.every(({ kind }) => kind === kindOf(4)));
  assert.equal(new Set(week.map(({ seed }) => seed)).size, 7);
  assert.deepEqual([dailyNumber(first), dailyNumber(first + 30), dailyNumber(1)], [1, 31, 1]);
});

test('every language has short, separate copy', () => {
  const folder = new URL('../src/apps/sliding-puzzle/locales/', import.meta.url);
  const files = readdirSync(folder);
  const read = (file: string) => JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
  const english = read('en.json');
  assert.ok(!files.includes('vi.json'));
  const titles = new Set<string>();
  for (const file of files) {
    const { title, description, steps, example, faqs, ui } = read(file);
    assert.ok([...title].length <= 65, `${file}: ${title}`);
    assert.ok([...description].length <= 170, `${file}: ${description}`);
    assert.deepEqual([steps.length, faqs.length], [3, 7], file);
    // The three reasons are told apart by these words alone.
    assert.equal(new Set([ui.whyTile, ui.whyPair, ui.whyEnd, ui.tapHint]).size, 4, file);
    if (file !== 'en.json') {
      assert.notEqual(example, english.example, file);
      assert.notEqual(ui.whyPair, english.ui.whyPair, file);
    }
    titles.add(title);
  }
  assert.equal(titles.size, files.length);
});
