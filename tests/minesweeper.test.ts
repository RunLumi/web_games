import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { dailyNumber, dailyPuzzleOf } from '../src/apps/minesweeper/daily.ts';
import { challengeFragment, readChallenge } from '../src/apps/minesweeper/link.ts';
import {
  applyHint,
  createPuzzle,
  explainMine,
  hintFor,
  isCleared,
  levels,
  mineCounts,
  openCells,
  shapes,
  sizes,
  startSeen,
  targetsOf,
  toggleFlag,
  type Puzzle,
  type Size,
} from '../src/apps/minesweeper/rules.ts';
import {
  bestTime,
  emptySaved,
  packSeen,
  parseSaved,
  saveTime,
  unpackSeen,
  withBoard,
} from '../src/apps/minesweeper/saved.ts';
import { CLOSED, deduce, FLAG, neighbours, stepsOf, type Seen } from '../src/apps/minesweeper/solver.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';

const setups = sizes.flatMap((size) => levels.map((level) => ({ size, level })));

/**
 * Can the mines lie so that `cell` holds one, or does not? It fills the edge square by square and
 * shares no deduction with the solver under test.
 */
function canBe(puzzle: Puzzle, seen: Seen, cell: number, hasMine: boolean): boolean {
  const near = neighbours(puzzle);
  const mines = new Map([[cell, hasMine]]);
  const numbers = seen.flatMap((value, at) => (value > 0 ? [at] : []));
  const hidden = seen.flatMap((value, at) => (value < 0 && at !== cell ? [at] : []));
  const isEdge = (at: number) => near[at].some((other) => seen[other] > 0);
  const edge = [...new Set(numbers.flatMap((at) => near[at].filter((other) => hidden.includes(other))))];
  const rest = hidden.filter((at) => !isEdge(at)).length;
  const fits = (at: number) => {
    let [sure, open] = [0, 0];
    for (const other of near[at]) {
      if (seen[other] >= 0) continue;
      if (!mines.has(other)) open++;
      else if (mines.get(other)) sure++;
    }
    return sure <= seen[at] && sure + open >= seen[at];
  };
  const fill = (index: number, used: number): boolean => {
    if (used > puzzle.mines) return false;
    if (index === edge.length) return puzzle.mines - used <= rest;
    const at = edge[index];
    const isPossible = [false, true].some((mine) => {
      mines.set(at, mine);
      return near[at].every((other) => seen[other] <= 0 || fits(other)) && fill(index + 1, used + +mine);
    });
    mines.delete(at);
    return isPossible;
  };
  return numbers.every(fits) && fill(0, hasMine ? 1 : 0);
}

test('hints alone clear every kind of board, and no step is a guess', () => {
  const used = new Set<string>();
  for (const setup of setups) {
    for (let seed = 1; seed <= (setup.size === '16x30' ? 1 : 4); seed++) {
      const puzzle = createPuzzle(setup, seed);
      const name = `${setup.size} ${setup.level} ${seed}`;
      let seen = startSeen(puzzle);
      for (let hint = hintFor(puzzle, seen); hint; hint = hintFor(puzzle, seen)) {
        used.add(hint.reason);
        assert.ok(hint.cells.length > 0, name);
        for (const cell of hint.cells) {
          assert.equal(seen[cell], CLOSED, name);
          assert.equal(puzzle.isMine[cell], !hint.isSafe, `${name}: ${hint.reason}`);
          assert.equal(canBe(puzzle, seen, cell, hint.isSafe), false, `${name}: ${hint.reason} guesses`);
        }
        seen = applyHint(puzzle, seen, hint);
      }
      assert.ok(isCleared(puzzle, seen), name);
    }
  }
  assert.deepEqual([...used].sort(), ['count', 'full', 'need', 'pair', 'try']);
});

test('the proof itself can tell a guess from a deduction', () => {
  const puzzle = createPuzzle({ size: '9x9', level: 'easy' }, 1);
  const seen = startSeen(puzzle);
  const settled = new Set([...stepsOf(puzzle, seen)].flatMap(({ cells }) => cells));
  const open = seen.findIndex((value, cell) => value === CLOSED && !settled.has(cell));
  assert.ok(canBe(puzzle, seen, open, true) && canBe(puzzle, seen, open, false));
});

test('boards have the promised size and mines, and begin with an open area', () => {
  for (const setup of setups) {
    for (let seed = 1; seed <= 10; seed++) {
      const puzzle = createPuzzle(setup, seed);
      const { rows, columns } = shapes[setup.size];
      assert.equal(puzzle.numbers.length, rows * columns);
      assert.equal(puzzle.isMine.filter(Boolean).length, mineCounts[setup.size][setup.level]);
      assert.equal(puzzle.numbers[puzzle.start], 0);
      assert.ok(!isCleared(puzzle, startSeen(puzzle)));
    }
  }
});

test('each level needs the thinking it promises', () => {
  for (const size of sizes) {
    for (let seed = 1; seed <= 10; seed++) {
      const reaches = (level: (typeof levels)[number], reach: 1 | 2 | 3) => {
        const puzzle = createPuzzle({ size, level }, seed);
        return !deduce(puzzle, puzzle.numbers, puzzle.start, reach).includes(CLOSED);
      };
      assert.ok(reaches('easy', 1), `easy ${size} ${seed}`);
      assert.ok(reaches('medium', 2) && !reaches('medium', 1), `medium ${size} ${seed}`);
      assert.ok(reaches('hard', 3) && !reaches('hard', 2), `hard ${size} ${seed}`);
    }
  }
});

test('boards that were already sent never change', () => {
  const sent = JSON.parse(readFileSync('tests/fixtures/minesweeper.json', 'utf8')) as string[][];
  assert.equal(sent.length, setups.length);
  setups.forEach((setup, index) => {
    const { start, isMine } = createPuzzle(setup, 20_811);
    const mines = isMine.flatMap((mine, cell) => (mine ? [cell] : []));
    assert.deepEqual([start, ...mines].join(' '), sent[index].join(' '), `${setup.size} ${setup.level}`);
  });
});

test('a tap opens an area, a number with its flags opens the rest, and a mine opens nothing', () => {
  const puzzle = createPuzzle({ size: '9x9', level: 'easy' }, 1);
  const seen = startSeen(puzzle);
  const mine = puzzle.isMine.indexOf(true);
  assert.deepEqual(openCells(puzzle, seen, [mine]), { seen, hit: mine });

  const at = seen.findIndex(
    (value, cell) => value > 0 && neighbours(puzzle)[cell].some((other) => !puzzle.isMine[other]),
  );
  assert.deepEqual(targetsOf(puzzle, seen, at), []);
  const flagged = neighbours(puzzle)
    [at].filter((cell) => puzzle.isMine[cell])
    .reduce(toggleFlag, seen);
  const targets = targetsOf(puzzle, flagged, at);
  assert.ok(targets.every((cell) => flagged[cell] === CLOSED && !puzzle.isMine[cell]));

  // A flag is safe from taps, and an open square takes no flag.
  assert.deepEqual(targetsOf(puzzle, toggleFlag(seen, mine), mine), []);
  assert.equal(toggleFlag(seen, puzzle.start), seen);
  assert.deepEqual(toggleFlag(toggleFlag(seen, mine), mine), seen);
  for (const bad of [-1, 81, 0.5]) assert.throws(() => targetsOf(puzzle, seen, bad), RangeError);
});

test('a board is cleared without any flags', () => {
  const puzzle = createPuzzle({ size: '9x16', level: 'medium' }, 5);
  const safe = puzzle.isMine.flatMap((mine, cell) => (mine ? [] : [cell]));
  const { seen, hit } = openCells(puzzle, startSeen(puzzle), safe);
  assert.equal(hit, null);
  assert.ok(isCleared(puzzle, seen) && !seen.includes(FLAG));
  assert.equal(hintFor(puzzle, seen), null);
});

test('a wrong flag is the first hint, and a mine is explained by what gave it away', () => {
  const puzzle = createPuzzle({ size: '9x9', level: 'medium' }, 3);
  const seen = startSeen(puzzle);
  const safe = seen.findIndex((value, cell) => value === CLOSED && !puzzle.isMine[cell]);
  const wrong = toggleFlag(seen, safe);
  const hint = hintFor(puzzle, wrong)!;
  assert.deepEqual(hint, { reason: 'wrong', isSafe: true, cells: [safe], because: [] });
  assert.ok(applyHint(puzzle, wrong, hint)[safe] >= 0);

  const known = [...stepsOf(puzzle, seen)].find(({ isSafe }) => !isSafe)!;
  const lesson = explainMine(puzzle, seen, known.cells[0])!;
  assert.ok(!lesson.isSafe && lesson.cells.includes(known.cells[0]));
  // Any other mine still teaches something that was there to find.
  const far = puzzle.isMine.findIndex((mine, cell) => mine && !known.cells.includes(cell));
  assert.ok(explainMine(puzzle, seen, far));
});

test('a year of daily boards is the same for everyone and never needs a guess', () => {
  const monday = Date.UTC(2026, 11, 28) / 86_400_000;
  const week = Array.from({ length: 7 }, (_, day) => dailyPuzzleOf(monday + day));
  assert.deepEqual(
    week.map(({ level }) => level),
    ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'],
  );
  assert.equal(dailyNumber(monday), 5);
  const seeds = new Set<number>();
  for (let day = monday; day < monday + 365; day++) {
    const { seed, ...setup } = dailyPuzzleOf(day);
    seeds.add(seed);
    const puzzle = createPuzzle(setup, seed);
    assert.ok(!deduce(puzzle, puzzle.numbers, puzzle.start, 3).includes(CLOSED), `day ${day}`);
  }
  assert.equal(seeds.size, 365);
});

test('unknown setups are refused', () => {
  assert.throws(() => createPuzzle({ size: '8x8' as Size, level: 'easy' }, 1), RangeError);
  assert.throws(() => createPuzzle({ size: '9x9', level: 'expert' as 'hard' }, 1), RangeError);
  for (const seed of [-1, 1.5, 2 ** 32, NaN]) {
    assert.throws(() => createPuzzle({ size: '9x9', level: 'easy' }, seed), RangeError);
  }
});

test('a link brings back the board and the result, and damaged ones are refused', () => {
  const sent = {
    size: '16x30',
    level: 'hard',
    seed: 0xffff_ffff,
    time: 12_345,
    hints: 2,
    mistakes: 1,
  } as const;
  assert.deepEqual(readChallenge(challengeFragment(sent)), sent);
  const encode = (value: unknown) => '#m=' + encodeLinkState(value);
  for (const bad of [
    '',
    '#m=',
    '#m=v1.broken',
    challengeFragment(sent).replace('#m=', '#p='),
    encode({}),
    encode([0, 0, 1, 5, 0]),
    encode([4, 0, 1, 5, 0, 0]),
    encode([0, 3, 1, 5, 0, 0]),
    encode(['length', 0, 1, 5, 0, 0]),
    encode([0, 0, -1, 5, 0, 0]),
    encode([0, 0, 1, 1e9, 0, 0]),
    encode([0, 0, 1, 5, 1_000, 0]),
    encode([0, 0, 1, 5, 0, -1]),
  ]) {
    assert.equal(readChallenge(bad), null, bad);
  }
});

test('a stored board comes back as it was, and never with an open mine', () => {
  const puzzle = createPuzzle({ size: '9x16', level: 'medium' }, 5);
  const first = startSeen(puzzle);
  const seen = applyHint(puzzle, first, hintFor(puzzle, first)!);
  const mine = puzzle.isMine.indexOf(true);
  const left = seen[mine] === CLOSED ? toggleFlag(seen, mine) : seen;
  assert.deepEqual(unpackSeen(puzzle, packSeen(left)), left);
  // A flag on a safe square beside an area that opened later is still there.
  const small = createPuzzle({ size: '9x9', level: 'easy' }, 0);
  const flagged = small.numbers.flatMap((number, cell) => {
    const before = toggleFlag(startSeen(small), cell);
    if (before[cell] !== FLAG || small.isMine[cell]) return [];
    const zeros = small.numbers.flatMap((n, at) =>
      n === 0 && !small.isMine[at] && at !== cell ? [at] : [],
    );
    return [openCells(small, before, zeros).seen];
  });
  assert.ok(flagged.length > 0);
  for (const kept of flagged) assert.deepEqual(unpackSeen(small, packSeen(kept)), kept);
  const all = unpackSeen(puzzle, '1'.repeat(144))!;
  assert.ok(isCleared(puzzle, all) && all.every((value, cell) => !puzzle.isMine[cell] || value < 0));
  assert.equal(unpackSeen(puzzle, '01'), null);
  assert.equal(unpackSeen(puzzle, '3'.repeat(144)), null);
});

test('two tabs on one daily board lose neither progress nor mistakes', () => {
  const board = { day: 100, squares: '0120', time: 50, hints: 0, mistakes: 1, done: false };
  const first = withBoard(emptySaved, board, 100);
  assert.deepEqual(first.board, board);
  const stale = { ...board, squares: '1000', time: 40, hints: 2, mistakes: 0 };
  assert.deepEqual(withBoard(first, stale, 100).board, {
    ...board,
    squares: '1100',
    hints: 2,
  });
  const done = { ...emptySaved, board: { ...board, done: true } };
  assert.equal(withBoard(done, stale, 100), done);
  // An old tab does not replace the next day, but a clock that was far ahead does not block today.
  assert.equal(withBoard(first, { ...stale, day: 99 }, 100), first);
  assert.equal(withBoard(first, { ...stale, day: 90 }, 90).board?.day, 90);
});

test('saved data survives a round trip, and damaged parts are dropped', () => {
  const setup = { size: '16x16', level: 'hard' } as const;
  const timed = saveTime(emptySaved, setup, 5_000);
  assert.equal(bestTime(timed, setup), 5_000);
  assert.equal(saveTime(timed, setup, 5_000), timed);
  const board = {
    day: 20_811,
    squares: '012'.repeat(48),
    time: 30,
    hints: 1,
    mistakes: 2,
    done: false,
  };
  const full = { ...timed, board, days: { lastSolved: 20_810, streak: 3, best: 4 } };
  assert.deepEqual(parseSaved(JSON.stringify(full)), full);
  for (const text of ['{', '[]', null, '5']) assert.deepEqual(parseSaved(text), emptySaved);
  const damaged = {
    setup: { size: '9x10', level: 'hard' },
    best: { '9x9-easy': -1, '16x16-hard': 5_000, other: 3 },
    board: { ...board, mistakes: '1' },
    days: { lastSolved: 5, streak: 9, best: 4 },
  };
  assert.deepEqual(parseSaved(JSON.stringify(damaged)), timed);
});
