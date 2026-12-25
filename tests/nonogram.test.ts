import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { dailyNumber, dailyPuzzleOf } from '../src/apps/nonogram/daily.ts';
import { challengeFragment, readChallenge } from '../src/apps/nonogram/link.ts';
import { draw, pictureCount } from '../src/apps/nonogram/pictures.ts';
import {
  applyHint,
  createPuzzle,
  CROSSED,
  FILLED,
  hintFor,
  isSolved,
  OPEN,
  paintCells,
  seedForTurn,
  seenMarks,
  sizes,
  startMarks,
  strokeCells,
  type Mark,
  type Marks,
  type Puzzle,
  type Size,
} from '../src/apps/nonogram/rules.ts';
import {
  emptySaved,
  packMarks,
  parseSaved,
  saveTime,
  unpackMarks,
  withDaily,
  withTurn,
  type DailyBoard,
} from '../src/apps/nonogram/saved.ts';
import { smallPictures } from '../src/apps/nonogram/small-pictures.ts';
import { agree, clueOf, cluesOf, nextStep, solveByLines } from '../src/apps/nonogram/solver.ts';
import { createRandom } from '../src/lib/game/random.ts';

const read = (text: string): Mark[] =>
  [...text].map((mark) => ({ '.': OPEN, '#': FILLED, x: CROSSED })[mark] as Mark);
const solutionOf = ({ picture }: Puzzle): Marks =>
  picture.map((colour) => (colour > 0 ? FILLED : CROSSED));

test('a clue lists the groups of a line', () => {
  const of = (text: string) => clueOf(read(text).map((mark) => mark === FILLED));
  assert.deepEqual(of('##.#..###'), [2, 1, 3]);
  assert.deepEqual(of('.....'), [0]);
  assert.deepEqual(of('#####'), [5]);
});

test('a line tells what all ways to place its groups agree on', () => {
  const line = (clue: number[], text: string) => agree(clue, read(text));
  assert.deepEqual(line([4], '.....'), read('.###.'));
  assert.deepEqual(line([2, 2], '.....'), read('##x##'));
  assert.deepEqual(line([0], '...'), read('xxx'));
  assert.deepEqual(line([1], '..#..'), read('xx#xx'));
  assert.deepEqual(line([3], 'x....'), read('x.##.'));
  assert.equal(line([1], '#.#'), null);
  assert.equal(line([3], '.x.'), null);
});

test('the line logic matches trying every way, on random lines', () => {
  const random = createRandom(11);
  for (let round = 0; round < 1500; round++) {
    const size = 1 + Math.floor(random() * 9);
    const answer = Array.from({ length: size }, () => random() < 0.55);
    // Now and then the marks contradict the clue.
    const lies = random() < 0.2;
    const marks = answer.map((isFilled) =>
      random() < 0.35 ? ((isFilled !== (lies && random() < 0.5) ? FILLED : CROSSED) as Mark) : OPEN,
    );
    const clue = clueOf(answer);
    const ways: boolean[][] = [];
    for (let bits = 0; bits < 2 ** size; bits++) {
      const way = answer.map((_, at) => Boolean(bits & (1 << at)));
      const fits = marks.every((mark, at) => mark === OPEN || (mark === FILLED) === way[at]);
      if (fits && String(clueOf(way)) === String(clue)) ways.push(way);
    }
    const expected = ways.length
      ? marks.map((_, at) =>
          ways.every((way) => way[at]) ? FILLED : ways.some((way) => way[at]) ? OPEN : CROSSED,
        )
      : null;
    assert.deepEqual(agree(clue, marks), expected);
  }
});

test('every puzzle has one answer that needs no guess, and the hints alone reach it', () => {
  for (const size of sizes) {
    for (let round = 0; round < 60; round++) {
      const puzzle = createPuzzle(size, round * 7_654_321);
      assert.deepEqual(solveByLines(size, puzzle.clues), solutionOf(puzzle));
      let marks = startMarks(puzzle);
      for (let steps = 0; !isSolved(puzzle, marks); steps++) {
        const hint = hintFor(puzzle, marks);
        assert.ok(hint && steps < size * size, `${size}: the hints stop`);
        for (const cell of hint.cells) assert.equal(puzzle.picture[cell] > 0, hint.isFilled);
        marks = applyHint(marks, hint);
      }
      assert.equal(hintFor(puzzle, marks), null);
    }
  }
});

test('the reasons of a hint are true', () => {
  const check = (rows: string[], marks: string[], reason: string, cells: number[]) => {
    const clues = cluesOf(
      5,
      read(rows.join('')).map((mark) => mark === FILLED),
    );
    const step = nextStep(5, clues, read(marks.join('')));
    assert.equal(step?.reason, reason);
    assert.deepEqual(step.cells, cells);
  };
  const picture = ['####.', '#...#', '.#.#.', '.....', '....#'];
  const known = ['.....', 'x...x', 'xxxxx', 'xxxxx', 'xxxxx'];
  check(picture, known, 'slide', [1, 2, 3]);
  const blank: string[] = Array(5).fill('.....');
  check(['##.##', '#....', '....#', '.#...', '...#.'], blank, 'fit', [0, 1, 3, 4]);
  const below: string[] = Array(4).fill('xxxxx');
  check(['.###.', ...blank.slice(1)], ['x...x', ...below], 'rest', [1, 2, 3]);
  // The filled square is the end of the 3; an empty line would only show its middle.
  check(['..###', ...blank.slice(1)], ['....#', ...blank.slice(1)], 'agree', [2, 3]);
});

test('a wrong mark is the first hint, and the hint takes it away', () => {
  const puzzle = createPuzzle(10, 5);
  for (const [isFilled, mark] of [
    [false, FILLED],
    [true, CROSSED],
  ] as const) {
    const cell = puzzle.picture.findIndex((colour) => colour > 0 === isFilled);
    const marks = startMarks(puzzle).with(cell, mark);
    const hint = hintFor(puzzle, marks);
    assert.equal(hint?.reason, 'wrong');
    assert.deepEqual(hint.cells, [cell]);
    assert.deepEqual(applyHint(marks, hint), startMarks(puzzle));
  }
});

test('a finished line shows crosses, which go away with it', () => {
  const puzzle = createPuzzle(5, 4);
  const solved = solutionOf(puzzle).map((mark) => (mark === FILLED ? FILLED : OPEN)) as Marks;
  assert.deepEqual(seenMarks(puzzle, solved), solutionOf(puzzle));
  assert.ok(isSolved(puzzle, solved), 'crosses are optional');
  assert.ok(!isSolved(puzzle, solved.with(solved.indexOf(FILLED), OPEN)));
  assert.ok(
    !isSolved(
      puzzle,
      solved.map(() => FILLED as Mark),
    ),
  );
});

test('a stroke stays in one line and changes only squares like the first', () => {
  assert.deepEqual(strokeCells(10, 12, 15), [12, 13, 14, 15]);
  assert.deepEqual(strokeCells(10, 15, 12), [15, 14, 13, 12]);
  assert.deepEqual(strokeCells(10, 12, 43), [12, 22, 32, 42]);
  assert.deepEqual(strokeCells(10, 12, 12), [12]);
  assert.deepEqual(paintCells(read('..x#.'), [0, 1, 2, 3, 4], FILLED), read('##x##'));
  assert.deepEqual(paintCells(read('##x#.'), [0, 1, 2, 3, 4], FILLED), read('..x..'));
  assert.deepEqual(paintCells(read('x....'), [0], FILLED), read('.....'));
  assert.throws(() => paintCells(read('.....'), [7], FILLED), RangeError);
});

test('every small picture is drawn right and can be solved as it is', () => {
  for (const [at, text] of smallPictures.entries()) {
    const rows = text.split(' ');
    assert.equal(rows.length, 10, `picture ${at}`);
    for (const row of rows) assert.match(row, /^[.TCGLP]{10}$/, `picture ${at}`);
  }
  for (let which = 0; which < pictureCount(5); which++) {
    const isFilled = draw(which, 5, createRandom(1)).map((colour) => colour > 0);
    assert.ok(!solveByLines(5, cluesOf(5, isFilled))?.includes(OPEN), `tile ${which}`);
  }
});

test('every picture gets a turn before one comes back', () => {
  for (const size of sizes) {
    const seen = new Set<number>();
    for (let turn = 0; turn < pictureCount(size); turn++) {
      const seed = seedForTurn(size, turn, turn * 991);
      seen.add(Math.floor(createRandom(seed)() * pictureCount(size)));
    }
    assert.equal(seen.size, pictureCount(size), `${size}`);
  }
  assert.ok(seedForTurn(20, 3, 0xffff_ffff) <= 0xffff_ffff);
});

test('the daily puzzle is larger at the weekend and does not repeat for weeks', () => {
  const friday = Date.UTC(2026, 11, 25) / 86_400_000;
  assert.equal(dailyNumber(friday), 1);
  const week = Array.from({ length: 7 }, (_, step) => dailyPuzzleOf(friday + step).size);
  assert.deepEqual(week, [10, 15, 15, 10, 10, 10, 10]);
  const shown = Array.from({ length: 49 }, (_, step) => dailyPuzzleOf(friday + step));
  const names = shown.map(
    ({ size, seed }) => `${size}-${Math.floor(createRandom(seed)() * pictureCount(size))}`,
  );
  assert.equal(new Set(names).size, 49);
  assert.ok(dailyPuzzleOf(0).seed >= 0);
});

test('pictures never change, because links and the daily puzzle name them by seed', () => {
  const file = new URL('./fixtures/nonogram.json', import.meta.url);
  const now = sizes.flatMap((size) =>
    [0, 4, 123_456_789, 0xffff_ffff].map((seed) => {
      const { picture } = createPuzzle(size, seed);
      return { size, seed, picture: picture.join('') };
    }),
  );
  if (process.env.UPDATE_FIXTURES) writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
  assert.deepEqual(now, JSON.parse(readFileSync(file, 'utf8')));
});

test('a puzzle refuses sizes and seeds it does not know', () => {
  assert.throws(() => createPuzzle(7 as Size, 1), RangeError);
  for (const seed of [-1, 1.5, 2 ** 32, Number.NaN])
    assert.throws(() => createPuzzle(5, seed), RangeError);
});

test('a link brings back the challenge and refuses damaged ones', () => {
  const sent = { size: 15, seed: 0xffff_ffff, time: 12_345, hints: 2 } as const;
  assert.deepEqual(readChallenge(challengeFragment(sent)), sent);
  assert.equal(readChallenge(''), null);
  assert.equal(readChallenge('#n='), null);
  assert.equal(readChallenge('#n=%%%'), null);
  assert.equal(readChallenge(challengeFragment(sent).slice(0, -3)), null);
  for (const bad of [{ size: 7 }, { seed: -1 }, { time: 1e12 }, { hints: 1.5 }, { size: 'length' }]) {
    assert.equal(readChallenge(challengeFragment({ ...sent, ...bad } as never)), null);
  }
});

test('damaged storage is dropped part by part', () => {
  assert.equal(parseSaved(null), emptySaved);
  assert.equal(parseSaved('{'), emptySaved);
  const own = { size: 5, seed: 9, marks: '0'.repeat(25), time: 5, hints: 0, rival: null } as const;
  const linked = { ...own, rival: { time: 9, hints: 1 } };
  const daily: DailyBoard = { day: 20_812, marks: '0'.repeat(100), time: 7, hints: 1, done: false };
  const good = {
    ...emptySaved,
    size: 10,
    best: { 10: 500 },
    turns: { 5: 3 },
    daily,
    free: { 5: own },
    linked,
    last: 'linked',
  } as const;
  assert.deepEqual(parseSaved(JSON.stringify(good)), good);
  const bad = {
    ...good,
    size: 11,
    best: { 10: -1, 99: 5 },
    turns: { 5: 'x' },
    free: { 5: { ...own, marks: '7' }, 10: own },
    linked: own,
    last: 'x',
    daily: { ...daily, time: 'soon' },
  };
  assert.deepEqual(parseSaved(JSON.stringify(bad)), emptySaved);
});

test('marks survive storage, and only a faster time counts', () => {
  const marks = read('.#x..'.repeat(5));
  assert.deepEqual(unpackMarks(5, packMarks(marks)), marks);
  assert.equal(unpackMarks(5, '000'), null);
  assert.equal(unpackMarks(5, '3'.repeat(25)), null);
  const first = saveTime(emptySaved, 5, 300);
  assert.equal(saveTime(first, 5, 300), first);
  assert.equal(saveTime(first, 5, 200).best[5], 200);
  // The first small picture was already shown on the first visit.
  assert.equal(withTurn(withTurn(emptySaved, 5), 5).turns[5], 3);
  assert.equal(withTurn(emptySaved, 10).turns[10], 1);
});

test('a finished daily puzzle stays finished in every tab', () => {
  const board: DailyBoard = { day: 100, marks: '1', time: 5, hints: 0, done: true };
  const done = withDaily(emptySaved, board, 100);
  assert.equal(withDaily(done, { ...board, done: false, marks: '0' }, 100), done);
  assert.equal(withDaily(done, { ...board, day: 101, done: false }, 101).daily?.day, 101);
  // A day far ahead comes from a wrong clock.
  const wrong = withDaily(emptySaved, { ...board, day: 900 }, 900);
  assert.equal(withDaily(wrong, board, 100).daily?.day, 100);
});
