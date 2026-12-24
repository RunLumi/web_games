import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { solvedOn } from '../src/lib/game/days.ts';
import { dailyNumber, dailyPuzzleOf } from '../src/apps/sea-battle-solitaire/daily.ts';
import { challengeFragment, readChallenge } from '../src/apps/sea-battle-solitaire/link.ts';
import {
  bestTime,
  emptySaved,
  parseSaved,
  saveTime,
  unpackMarks,
} from '../src/apps/sea-battle-solitaire/saved.ts';
import {
  clashes,
  createPuzzle,
  fleets,
  foundShips,
  hintFor,
  isSolved,
  levels,
  mark,
  sizes,
  startMarks,
  type Puzzle,
  type Size,
} from '../src/apps/sea-battle-solitaire/rules.ts';
import {
  deduce,
  isAnswer,
  isFull,
  pieceIn,
  runsOf,
  SHIP,
  UNKNOWN,
  WATER,
  type Mark,
} from '../src/apps/sea-battle-solitaire/solver.ts';

/** Counts answers by placing whole ships. It shares no deduction with the solver under test. */
function countAnswers(puzzle: Puzzle, limit = 2): number {
  const { size, rows, columns, givens } = puzzle;
  const fleet = fleets[size as Size];
  const pieceAt = new Map(givens.map(({ cell, piece }) => [cell, piece]));
  const shipGivens = givens.filter(({ piece }) => piece !== 'water').map(({ cell }) => cell);
  const [rowLeft, columnLeft] = [[...rows], [...columns]];
  const blocked = new Array(size * size).fill(0);
  const ships = new Set<number>();
  let answers = 0;
  const visit = (index: number, from: number) => {
    if (answers >= limit) return;
    if (index === fleet.length) {
      if (shipGivens.every((cell) => ships.has(cell))) answers++;
      return;
    }
    const length = fleet[index];
    for (let place = from; place < size * size * 2; place++) {
      const [start, isDown] = [place >> 1, place % 2 === 1];
      if (length === 1 && isDown) continue;
      const [row, column] = [Math.floor(start / size), start % size];
      if ((isDown ? row : column) + length > size) continue;
      const ship = Array.from({ length }, (_, step) => start + step * (isDown ? size : 1));
      if (ship.some((cell) => blocked[cell])) continue;
      if (ship.some((cell) => pieceAt.has(cell) && pieceAt.get(cell) !== pieceIn(size, ship, cell)))
        continue;
      const count = (sign: number) => {
        for (const cell of ship) {
          rowLeft[Math.floor(cell / size)] += sign;
          columnLeft[cell % size] += sign;
        }
      };
      count(-1);
      if (rowLeft.every((left) => left >= 0) && columnLeft.every((left) => left >= 0)) {
        const rim: number[] = [];
        for (const cell of ship) {
          const [y, x] = [Math.floor(cell / size), cell % size];
          for (let r = Math.max(0, y - 1); r <= Math.min(size - 1, y + 1); r++)
            for (let c = Math.max(0, x - 1); c <= Math.min(size - 1, x + 1); c++) rim.push(r * size + c);
        }
        for (const cell of rim) blocked[cell]++;
        for (const cell of ship) ships.add(cell);
        visit(index + 1, fleet[index + 1] === length ? place + 1 : 0);
        for (const cell of ship) ships.delete(cell);
        for (const cell of rim) blocked[cell]--;
      }
      count(1);
    }
  };
  visit(0, 0);
  return answers;
}

const setups = sizes.flatMap((size) => levels.map((level) => ({ size, level })));

test('every puzzle is a legal fleet that logic alone can find', () => {
  for (const setup of setups) {
    for (let seed = 1; seed <= 6; seed++) {
      const puzzle = createPuzzle(setup, seed);
      const name = `${setup.size} ${setup.level} ${seed}`;
      const lengths = runsOf(setup.size, puzzle.answer).map((run) => run.length);
      assert.deepEqual(
        lengths.sort((a, b) => b - a),
        [...fleets[setup.size]],
        name,
      );
      assert.ok(isAnswer(puzzle, puzzle.answer), name);
      assert.deepEqual(deduce(puzzle, 3), puzzle.answer, name);
    }
  }
});

test('a search that shares nothing with the solver finds one answer', () => {
  for (const level of levels) {
    for (let seed = 1; seed <= 8; seed++) {
      assert.equal(countAnswers(createPuzzle({ size: 6, level }, seed)), 1, `6 ${level} ${seed}`);
    }
    assert.equal(countAnswers(createPuzzle({ size: 8, level }, 3)), 1, `8 ${level}`);
  }
  // The search itself can tell: without its shown squares this puzzle has more answers.
  const puzzle = createPuzzle({ size: 6, level: 'easy' }, 1);
  assert.ok(puzzle.givens.length > 0);
  assert.equal(countAnswers({ ...puzzle, givens: [] }), 2);
});

test('each level needs the thinking it promises', () => {
  for (const size of sizes) {
    for (let seed = 1; seed <= 6; seed++) {
      assert.ok(isFull(deduce(createPuzzle({ size, level: 'easy' }, seed), 1)), `${size} ${seed}`);
      const medium = createPuzzle({ size, level: 'medium' }, seed);
      assert.ok(isFull(deduce(medium, 2)) && !isFull(deduce(medium, 1)), `medium ${size} ${seed}`);
      const hard = createPuzzle({ size, level: 'hard' }, seed);
      assert.ok(!isFull(deduce(hard, 2)), `hard ${size} ${seed}`);
    }
  }
});

test('a seed always gives the same puzzle', () => {
  const setup = { size: 8, level: 'medium' } as const;
  assert.deepEqual(createPuzzle(setup, 42), createPuzzle(setup, 42));
  assert.notDeepEqual(createPuzzle(setup, 42).answer, createPuzzle(setup, 43).answer);
});

test('hints alone solve every kind of puzzle, and each one is true', () => {
  for (const setup of setups) {
    const puzzle = createPuzzle(setup, 9);
    let marks: readonly Mark[] = startMarks(puzzle);
    for (let hint = hintFor(puzzle, marks); hint; hint = hintFor(puzzle, marks)) {
      assert.notEqual(hint.reason, 'wrong');
      assert.ok(hint.cells.length > 0);
      for (const cell of hint.cells) {
        assert.equal(marks[cell], UNKNOWN);
        assert.equal(hint.mark, puzzle.answer[cell]);
      }
      marks = mark(puzzle, marks, hint.cells, hint.mark);
    }
    assert.ok(isSolved(puzzle, marks), `${setup.size} ${setup.level}`);
  }
});

test('a wrong mark is the first hint, and shown squares never change', () => {
  const puzzle = createPuzzle({ size: 6, level: 'easy' }, 2);
  const start = startMarks(puzzle);
  const open = puzzle.answer.findIndex((value, cell) => value === WATER && start[cell] === UNKNOWN);
  const wrong = mark(puzzle, start, [open], SHIP);
  assert.deepEqual(hintFor(puzzle, wrong), { reason: 'wrong', mark: WATER, cells: [open], because: [] });
  const [{ cell }] = puzzle.givens;
  assert.equal(mark(puzzle, start, [cell], UNKNOWN), start);
  assert.throws(() => mark(puzzle, start, [36], SHIP), RangeError);
  assert.throws(() => mark(puzzle, start, [-1], SHIP), RangeError);
});

test('water is optional, and ships count as found once they are closed in', () => {
  const puzzle = createPuzzle({ size: 8, level: 'medium' }, 5);
  assert.ok(foundShips(puzzle, startMarks(puzzle)).includes(false));
  const shipsOnly = puzzle.answer.map((value): Mark => (value === SHIP ? SHIP : UNKNOWN));
  assert.ok(isSolved(puzzle, shipsOnly));
  assert.ok(foundShips(puzzle, shipsOnly).every(Boolean));
  assert.equal(isSolved(puzzle, shipsOnly.with(puzzle.answer.indexOf(WATER), SHIP)), false);
  assert.equal(isSolved(puzzle, shipsOnly.with(puzzle.answer.indexOf(SHIP), WATER)), false);
});

test('ships that touch at a corner clash', () => {
  const puzzle = createPuzzle({ size: 6, level: 'easy' }, 1);
  const empty = Array.from({ length: 36 }, (): Mark => UNKNOWN);
  assert.deepEqual([...clashes(puzzle, empty.with(0, SHIP).with(7, SHIP))], [0, 7]);
  assert.equal(clashes(puzzle, empty.with(0, SHIP).with(1, SHIP)).size, 0);
});

test('unknown setups are refused', () => {
  assert.throws(() => createPuzzle({ size: 7 as Size, level: 'easy' }, 1), RangeError);
  assert.throws(() => createPuzzle({ size: 6, level: 'expert' as 'hard' }, 1), RangeError);
  for (const seed of [-1, 1.5, 2 ** 32, NaN]) {
    assert.throws(() => createPuzzle({ size: 6, level: 'easy' }, seed), RangeError);
  }
});

test('everyone gets the same daily puzzle, and the week ends harder than it starts', () => {
  const monday = Date.UTC(2026, 11, 28) / 86_400_000;
  const week = Array.from({ length: 7 }, (_, day) => dailyPuzzleOf(monday + day));
  assert.deepEqual(
    week.map(({ level }) => level),
    ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'],
  );
  assert.equal(new Set(week.map(({ seed }) => seed)).size, 7);
  assert.equal(dailyNumber(monday), 5);
  assert.deepEqual(dailyPuzzleOf(monday), dailyPuzzleOf(monday));
});

test('a year of daily puzzles all have one logical answer', () => {
  const first = Date.UTC(2026, 11, 24) / 86_400_000;
  for (let day = first; day < first + 365; day++) {
    const { seed, ...setup } = dailyPuzzleOf(day);
    const puzzle = createPuzzle(setup, seed);
    assert.ok(isAnswer(puzzle, puzzle.answer), `day ${day}`);
  }
});

test('a run of days counts each day once and breaks after a missed day', () => {
  const start = { lastSolved: 0, streak: 0, best: 0 };
  const one = solvedOn(start, 100);
  assert.deepEqual(one, { lastSolved: 100, streak: 1, best: 1 });
  assert.equal(solvedOn(one, 100), one);
  const two = solvedOn(one, 101);
  assert.equal(two.streak, 2);
  assert.deepEqual(solvedOn(two, 103), { lastSolved: 103, streak: 1, best: 2 });
});

test('a link brings back the puzzle and the time, and damaged ones are refused', () => {
  const sent = { size: 10, level: 'hard', seed: 0xffff_ffff, time: 12_345, hints: 2 } as const;
  assert.deepEqual(readChallenge(challengeFragment(sent)), sent);
  const encode = (value: unknown) => '#p=' + encodeLinkState(value);
  for (const bad of [
    '',
    '#p=',
    '#p=v1.broken',
    challengeFragment(sent).replace('#p=', '#t='),
    encode({}),
    encode([0, 0, 1, 5]),
    encode([3, 0, 1, 5, 0]),
    encode([0, 3, 1, 5, 0]),
    encode(['length', 0, 1, 5, 0]),
    encode([0, 0, -1, 5, 0]),
    encode([0, 0, 1, 1e9, 0]),
    encode([0, 0, 1, 5, 1_000]),
  ]) {
    assert.equal(readChallenge(bad), null, bad);
  }
});

test('saved data survives a round trip, and damaged parts are dropped', () => {
  const timed = saveTime(emptySaved, { size: 8, level: 'hard' }, 5_000);
  assert.equal(bestTime(timed, { size: 8, level: 'hard' }), 5_000);
  assert.equal(saveTime(timed, { size: 8, level: 'hard' }, 5_000), timed);
  const board = { day: 20_811, marks: '012'.repeat(12), time: 30, hints: 1, done: false };
  const full = { ...timed, board, days: { lastSolved: 20_810, streak: 3, best: 4 } };
  assert.deepEqual(parseSaved(JSON.stringify(full)), full);
  assert.deepEqual(parseSaved('{'), emptySaved);
  assert.deepEqual(parseSaved('[]'), emptySaved);
  assert.deepEqual(parseSaved(null), emptySaved);
  const damaged = {
    setup: { size: 9, level: 'hard' },
    best: { '6-easy': -1, '8-hard': 5_000, other: 3 },
    board: { ...board, time: '1' },
    days: { lastSolved: 5, streak: 9, best: 4 },
  };
  assert.deepEqual(parseSaved(JSON.stringify(damaged)), timed);
  assert.equal(unpackMarks('01', 36), null);
  assert.equal(unpackMarks('3'.repeat(36), 36), null);
});
