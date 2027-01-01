import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { packBoard, readBoard } from '../src/apps/sliding-block-puzzle/board-text.ts';
import { boardTexts } from '../src/apps/sliding-block-puzzle/boards.ts';
import {
  boardsOf,
  createPuzzle,
  dailyNumber,
  dailyPuzzleOf,
  levels,
  packMarks,
  slidingBlockPuzzle,
  unpackMarks,
} from '../src/apps/sliding-block-puzzle/puzzle.ts';
import {
  boatsIn,
  cellsOf,
  hintFor,
  isSolved,
  MAX_EARLIER,
  MAX_TRAIL,
  movesOf,
  RED,
  reachOf,
  slide,
  startMarks,
  takeBack,
  type Boat,
  type Hint,
  type Marks,
  type Puzzle,
} from '../src/apps/sliding-block-puzzle/rules.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const all = levels.flatMap((_, kind) => boardsOf[kind].map((_, seed) => createPuzzle(kind, seed)));
const some = all.filter((_, index) => index % 25 === 0);
const nameOf = ({ kind, seed }: Puzzle) => `${levels[kind]}/${seed}`;

/**
 * The fewest moves, found on a drawing of the board instead of on numbers. It shares no code with
 * the game: a board is its 36 signs, and a boat is found again by looking for its sign.
 */
function fewestByDrawing({ boats, start }: Puzzle): number {
  const signs = Array<string>(36).fill('.');
  for (const [index, { isAcross, length, line }] of boats.entries()) {
    for (let part = 0; part < length; part++) {
      const along = start[index] + part;
      signs[isAcross ? line * 6 + along : along * 6 + line] = index.toString(36);
    }
  }
  const first = signs.join('');
  const seen = new Set([first]);
  let edge = [first];
  for (let moves = 0; edge.length; moves++) {
    const next: string[] = [];
    for (const drawing of edge) {
      if (drawing[17] === '0') return moves;
      for (const sign of new Set(drawing.replaceAll('.', ''))) {
        const [head, tail] = [drawing.indexOf(sign), drawing.lastIndexOf(sign)];
        const isAcross = tail - head < 6;
        for (const step of isAcross ? [-1, 1] : [-6, 6]) {
          const now = [...drawing];
          let [low, high] = [head, tail];
          for (;;) {
            const into = step < 0 ? low + step : high + step;
            const isInside = isAcross
              ? Math.floor(into / 6) === Math.floor(head / 6)
              : into >= 0 && into < 36;
            if (!isInside || now[into] !== '.') break;
            now[into] = sign;
            now[step < 0 ? high : low] = '.';
            low += step;
            high += step;
            const after = now.join('');
            if (seen.has(after)) continue;
            seen.add(after);
            next.push(after);
          }
        }
      }
    }
    edge = next;
  }
  return -1;
}

test('the boards never change, because links and days name them by number', () => {
  const made = createHash('sha256').update(boardTexts.join('\n')).digest('hex');
  assert.equal(made, '404091c0a2a7b9938b106a96457de17bdf9463992b208eda2a2d8448ba079ff1');
});

test('every board is whole, its own, and in the right level', () => {
  const ranges = [
    [6, 10],
    [12, 17],
    [20, 60],
  ];
  assert.deepEqual(
    boardsOf.map(({ length }) => length),
    [500, 500, 500],
  );
  assert.equal(new Set(boardsOf.flat().map((text) => text.slice(2))).size, all.length);
  for (const puzzle of all) {
    const { kind, seed, boats, start, fewest } = puzzle;
    assert.ok(fewest >= ranges[kind][0] && fewest <= ranges[kind][1], nameOf(puzzle));
    assert.ok(boatsIn(boats, start), nameOf(puzzle));
    assert.equal(packBoard({ boats, start, fewest }), boardsOf[kind][seed]);
    assert.ok(boats.length >= 6 && boats.length <= 13, nameOf(puzzle));
    // Nothing else lies across in the row of the red boat.
    assert.ok(boats.every(({ isAcross, line }, index) => index === RED || !isAcross || line !== 2));
  }
  assert.throws(() => createPuzzle(levels.length, 0), RangeError);
  for (const bad of ['', '06', '06h.', '06000', '06ij', '06c..c', '06c....1']) {
    assert.throws(() => readBoard(bad), RangeError, bad);
  }
});

/**
 * The boat that is the first to lie in, or cross, a cell that the first of these hints leaves, or
 * -1. The moves are followed cell by cell, from one place to the next.
 */
function userOfRoom(boats: readonly Boat[], places: readonly number[], hints: Hint[]): number {
  const [first, ...later] = hints;
  const freed = new Set(cellsOf(boats[first.boat], places[first.boat]));
  for (const cell of cellsOf(boats[first.boat], first.to)) freed.delete(cell);
  let now = first.after.places;
  for (const { boat, to, after } of later) {
    const step = Math.sign(to - now[boat]);
    for (let place = now[boat]; boat !== first.boat && place !== to + step; place += step) {
      if (cellsOf(boats[boat], place).some((cell) => freed.has(cell))) return boat;
    }
    now = after.places;
  }
  return -1;
}

test('the fewest moves are right, and hints need exactly as many', () => {
  const reasons = new Set<string>();
  for (const puzzle of some) {
    assert.equal(fewestByDrawing(puzzle), puzzle.fewest, nameOf(puzzle));
    const { boats } = puzzle;
    const steps: Marks[] = [startMarks(puzzle)];
    const hints: Hint[] = [];
    for (let hint = hintFor(puzzle, steps[0]); hint; hint = hintFor(puzzle, hint.after)) {
      hints.push(hint);
      steps.push(hint.after);
    }
    for (const [index, hint] of hints.entries()) {
      const marks = steps[index];
      const left = puzzle.fewest - index;
      reasons.add(hint.reason);
      assert.equal(hint.left, left, nameOf(puzzle));
      assert.equal(hint.reason === 'out', left === 1 && hint.boat === RED);
      const old = cellsOf(boats[hint.boat], marks.places[hint.boat]);
      if (hint.reason === 'way') {
        assert.ok(
          old.some((cell) => cell >= 12 + marks.places[RED] + 2 && cell < 18),
          nameOf(puzzle),
        );
      }
      assert.equal(hint.helps >= 0, hint.reason === 'way' || hint.reason === 'room', nameOf(puzzle));
      assert.notEqual(hint.helps, hint.boat);
      if (hint.reason === 'room' || hint.reason === 'pass') {
        const user = userOfRoom(boats, marks.places, hints.slice(index));
        assert.equal(user, hint.helps, nameOf(puzzle));
      }
    }
    assert.ok(isSolved(puzzle, steps.at(-1)!), nameOf(puzzle));
    assert.equal(hints.length, puzzle.fewest);
    assert.equal(movesOf(steps.at(-1)!), puzzle.fewest);
  }
  assert.deepEqual([...reasons].toSorted(), ['out', 'pass', 'room', 'way']);
});

/** The red boat at the left, a tall boat across its way, and a short one below that. */
const boats: Boat[] = [
  { isAcross: true, length: 2, line: 2 },
  { isAcross: false, length: 3, line: 3 },
  { isAcross: true, length: 2, line: 5 },
];
const start = [0, 0, 3];
const small: Puzzle = { kind: 0, seed: 0, boats, start, fewest: 3 };

test('a boat moves along its line and not through another one', () => {
  const marks = startMarks(small);
  assert.deepEqual(reachOf(boats, start, 0), [0, 1]);
  assert.deepEqual(reachOf(boats, start, 1), [0, 2]);
  assert.deepEqual(reachOf(boats, start, 2), [0, 4]);
  for (const [boat, place] of [
    [0, 2],
    [1, 3],
    [1, -1],
    [2, 5],
    [0, 0],
    [0, 0.5],
    [7, 1],
  ]) {
    assert.equal(slide(boats, marks, boat, place), marks, `${boat} to ${place}`);
  }
  assert.deepEqual(slide(boats, marks, 2, 1).places, [0, 0, 1]);
});

test('slides of one boat are one move, and a boat that is back has not moved', () => {
  const go = (marks: Marks, ...slides: [number, number][]) =>
    slides.reduce((now, [boat, place]) => slide(boats, now, boat, place), marks);
  const first = startMarks(small);
  assert.equal(movesOf(go(first, [2, 2], [2, 1], [2, 0])), 1);
  assert.deepEqual(go(first, [2, 2], [2, 3]), first);
  const two = go(first, [2, 1], [1, 3]);
  assert.equal(movesOf(two), 2);
  assert.deepEqual(takeBack(two), go(first, [2, 1]));
  assert.deepEqual(takeBack(takeBack(two)), first);
  assert.equal(takeBack(first), first);
  // To and fro with another boat in between: only the latest moves can be taken back.
  let long = first;
  for (let index = 0; index < 150; index++) long = go(long, [0, 1 - (index % 2)], [2, 2 + (index % 2)]);
  assert.equal(movesOf(long), 300);
  assert.deepEqual([long.trail.length, long.earlier], [MAX_TRAIL, 300 - MAX_TRAIL]);
  assert.deepEqual(unpackMarks(small, packMarks(long)), long);
  assert.equal(movesOf(go({ ...long, earlier: MAX_EARLIER }, [1, 1])), MAX_EARLIER + MAX_TRAIL);
  assert.equal(slidingBlockPuzzle.turnsOf?.({ ...long, earlier: MAX_EARLIER }), 999);
  assert.deepEqual(
    [hintFor(small, first)!, hintFor(small, go(first, [2, 1]))!, hintFor(small, two)!].map(
      ({ boat, reason, helps }) => [boat, reason, helps],
    ),
    [
      [2, 'room', 1],
      [1, 'way', 0],
      [0, 'out', -1],
    ],
  );
});

test('stored games come back, and damaged or impossible ones do not', () => {
  for (const puzzle of some) {
    let marks = startMarks(puzzle);
    for (let count = 0; count < 4; count++) marks = hintFor(puzzle, marks)!.after;
    assert.deepEqual(unpackMarks(puzzle, packMarks(marks)), marks, nameOf(puzzle));
  }
  assert.ok(unpackMarks(small, '003.0.'));
  for (const bad of [
    '',
    '003',
    '003.0',
    '03.0.',
    '0030.0.',
    '203.0.',
    '001.0.',
    '001.0.2',
    '001.0.25',
    '001.0.22',
    '003.0.23',
    '001.0.z3',
    '003.123456.',
    '003.99999.',
    '401.0.00',
  ]) {
    assert.equal(unpackMarks(small, bad), null, bad);
  }
  // Without the first moves any place could be right, but not one that the red boat can never leave.
  assert.ok(unpackMarks(small, '000.7.'));
  const shut = { ...small, boats: [boats[0], boats[0]], start: [0, 4] };
  assert.ok(unpackMarks(shut, '04.0.'));
  assert.equal(unpackMarks(shut, '03.7.'), null);
});

test('the daily puzzle is always medium, and none comes twice in 500 days', () => {
  const first = dayNumber(new Date(2027, 0, 1, 12));
  const days = Array.from({ length: 500 }, (_, index) => dailyPuzzleOf(first + index));
  assert.ok(days.every(({ kind }) => levels[kind] === 'medium'));
  assert.equal(new Set(days.map(({ seed }) => seed)).size, 500);
  assert.deepEqual([dailyNumber(first), dailyNumber(first + 30), dailyNumber(1)], [1, 31, 1]);
});

test('every language has short, separate copy', () => {
  const folder = new URL('../src/apps/sliding-block-puzzle/locales/', import.meta.url);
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
    assert.equal(new Set([ui.whyOut, ui.whyWay, ui.whyRoom, ui.whyPass, ui.tapHint]).size, 5, file);
    // The answers name two buttons as they are on the screen.
    assert.ok(faqs[3].a.includes(ui.undo), `${file}: ${ui.undo}`);
    assert.ok(faqs[5].a.includes(ui.share), `${file}: ${ui.share}`);
    if (file !== 'en.json') {
      assert.notEqual(example, english.example, file);
      assert.notEqual(ui.whyRoom, english.ui.whyRoom, file);
    }
    titles.add(title);
  }
  assert.equal(titles.size, files.length);
});
