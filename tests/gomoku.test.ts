import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseMove, type Level } from '../src/apps/gomoku/computer.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/gomoku/link.ts';
import {
  CELLS,
  SIZE,
  cellAt,
  createGame,
  playMove,
  replay,
  type Rule,
} from '../src/apps/gomoku/rules.ts';
import { emptyRecord, parseRecord, recordResult } from '../src/apps/gomoku/record.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';

const at = (row: number, col: number) => cellAt(row, col);

/** Alternate the two lists: X plays the first one, O the second. */
function interleave(x: number[], o: number[]) {
  return x.flatMap((cell, index) => (index < o.length ? [cell, o[index]] : [cell]));
}

/** X marks that never line up, to give O extra turns. */
const far = [at(14, 0), at(14, 2), at(14, 4), at(14, 6), at(14, 8), at(14, 10)];

test('five in a row wins across, down and on both diagonals', () => {
  const lines = [
    [0, 1, 2, 3, 4].map((step) => at(3, 3 + step)),
    [0, 1, 2, 3, 4].map((step) => at(3 + step, 3)),
    [0, 1, 2, 3, 4].map((step) => at(3 + step, 3 + step)),
    [0, 1, 2, 3, 4].map((step) => at(3 + step, 11 - step)),
  ];
  for (const line of lines) {
    const before = replay('free', interleave(line.slice(0, 4), far.slice(0, 4)));
    assert.equal(before.status, 'playing');
    const after = playMove(before, line[4]);
    assert.equal(after.status, 'won');
    assert.deepEqual(
      [...after.line].sort((a, b) => a - b),
      [...line].sort((a, b) => a - b),
    );
    assert.equal(before.moves.length, 8, 'the earlier state is unchanged');
  }
});

test('a row never wraps from one edge of the board to the other', () => {
  const wrapped = [at(2, 12), at(2, 13), at(2, 14), at(3, 0), at(3, 1)];
  assert.equal(replay('free', interleave(wrapped, far.slice(0, 4))).status, 'playing');
});

test('the blocked rule changes only an exact five closed at both ends', () => {
  const five = [3, 4, 5, 6, 7].map((col) => at(5, col));
  const closed = [at(5, 2), at(5, 8), far[0], far[1]];
  assert.equal(replay('free', interleave(five, closed)).status, 'won');
  assert.equal(replay('blocked', interleave(five, closed)).status, 'playing');

  const oneEnd = [at(5, 2), far[0], far[1], far[2]];
  assert.equal(replay('blocked', interleave(five, oneEnd)).status, 'won');

  const atEdge = [0, 1, 2, 3, 4].map((col) => at(5, col));
  assert.equal(
    replay('blocked', interleave(atEdge, [at(5, 5), far[0], far[1], far[2]])).status,
    'won',
    'the edge is not a block',
  );

  const six = [3, 4, 5, 7, 8, 6].map((col) => at(5, col));
  const sixClosed = [at(5, 2), at(5, 9), far[0], far[1], far[2]];
  const long = replay('blocked', interleave(six, sixClosed));
  assert.equal(long.status, 'won');
  assert.equal(long.line.length, 6);
});

test('a full board without a row is a draw', () => {
  const x: number[] = [];
  const o: number[] = [];
  for (let row = 0; row < SIZE; row++) {
    for (let col = 0; col < SIZE; col++) {
      ((Math.floor(col / 2) + row) % 2 === 0 ? x : o).push(at(row, col));
    }
  }
  const state = replay('free', interleave(x, o));
  assert.equal(state.moves.length, CELLS);
  assert.equal(state.status, 'draw');
});

test('invalid moves are refused', () => {
  const state = playMove(createGame('free'), 0);
  assert.throws(() => playMove(state, 0), /already/);
  for (const cell of [-1, CELLS, 1.5, Number.NaN])
    assert.throws(() => playMove(state, cell), RangeError);
  const won = replay('free', interleave([0, 1, 2, 3, 4], far.slice(0, 4)));
  assert.throws(() => playMove(won, 100), /finished/);
  assert.throws(() => createGame('other' as Rule), RangeError);
});

const levels: Level[] = ['easy', 'medium', 'hard'];

test('every level opens in the centre and only plays legal, repeatable moves', () => {
  for (const level of levels) {
    assert.equal(chooseMove(createGame('free'), level, 1), at(7, 7));
    let state = createGame('blocked');
    for (let turn = 0; turn < 12 && state.status === 'playing'; turn++) {
      const move = chooseMove(state, level, 7);
      assert.equal(chooseMove(state, level, 7), move, `${level} is repeatable`);
      state = playMove(state, move);
    }
  }
});

test('every level takes a win and medium and hard stop a four', () => {
  const four = [3, 4, 5, 6].map((col) => at(5, col));
  const mine = replay('free', interleave(four, [at(5, 2), far[0], far[1], far[2]]));
  for (const level of levels) assert.equal(chooseMove(mine, level, 3), at(5, 7), level);
  const theirs = replay('free', interleave(four, [at(5, 2), far[0], far[1]]));
  for (const level of ['medium', 'hard'] as const) {
    assert.equal(chooseMove(theirs, level, 3), at(5, 7), level);
  }
});

test('the computer knows that a closed five does not win under the blocked rule', () => {
  const four = [3, 4, 5, 6].map((col) => at(5, col));
  const closed = replay('blocked', interleave(four, [at(5, 2), at(5, 8), far[0], far[1]]));
  assert.notEqual(chooseMove(closed, 'hard', 3), at(5, 7));
});

test('hard finds a win through a chain of fours', () => {
  // A row of three and a column of three, each closed at one end, that meet at (7, 7).
  const x = [at(7, 4), at(7, 5), at(7, 6), at(4, 7), at(5, 7), at(6, 7)];
  const o = [at(7, 3), at(3, 7), far[0], far[1], far[2], far[3]];
  let state = replay('free', interleave(x, o));
  while (state.status === 'playing' && state.moves.length < 20) {
    state = playMove(state, chooseMove(state, 'hard', 1));
  }
  assert.equal(state.status, 'won');
  assert.equal(state.moves.length % 2, 1, 'X wins');
  assert.ok(state.moves.length <= 17, 'without a detour');
});

test('stronger levels beat weaker ones from both sides', () => {
  const wins = (strong: Level, weak: Level, rule: Rule) => {
    let score = 0;
    for (let game = 0; game < 6; game++) {
      const strongSide = game % 2;
      let state = createGame(rule);
      while (state.status === 'playing') {
        const level = state.moves.length % 2 === strongSide ? strong : weak;
        state = playMove(state, chooseMove(state, level, game + 1));
      }
      if (state.status === 'won' && (state.moves.length - 1) % 2 === strongSide) score++;
    }
    return score;
  };
  assert.ok(wins('medium', 'easy', 'free') >= 5, 'medium beats easy');
  assert.ok(wins('hard', 'easy', 'blocked') >= 5, 'hard beats easy');
});

test('a link carries the whole game and rejects anything else', () => {
  const state = replay('blocked', [112, 113, 98]);
  const fragment = moveFragment(state);
  assert.match(fragment, /^#g=v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(readMoves(fragment), state);
  assert.equal(moveFragment(createGame('free')), '', 'nothing to send yet');

  const forged = (value: unknown) => '#g=' + encodeLinkState(value);
  for (const bad of [
    '',
    '#main',
    '#g=v1.broken',
    forged(null),
    forged({ r: 0, m: [] }),
    forged({ r: 2, m: [1] }),
    forged({ r: 0, m: 'abc' }),
    forged({ r: 0, m: [1, 1] }),
    forged({ r: 0, m: [225] }),
    forged({ r: 0, m: ['1'] }),
    forged({ r: 0, m: Array(MAX_LINK_MOVES + 1).fill(0) }),
    // A move after the game was already won.
    forged({ r: 0, m: [...interleave([0, 1, 2, 3, 4], far.slice(0, 4)), 100] }),
  ]) {
    assert.equal(readMoves(bad), null, bad);
  }
});

test('the longest possible link still fits in a chat message', () => {
  const x: number[] = [];
  const o: number[] = [];
  for (let cell = 0; cell < CELLS; cell++) {
    ((Math.floor((cell % SIZE) / 2) + Math.floor(cell / SIZE)) % 2 === 0 ? x : o).push(cell);
  }
  const fragment = moveFragment(replay('free', interleave(x, o)));
  assert.ok(fragment.length < 1500, String(fragment.length));
  assert.equal(readMoves(fragment)?.status, 'draw');
});

test('win streaks are kept per level and damaged storage starts clean', () => {
  let record = emptyRecord('free');
  record = recordResult(record, 'hard', 'won');
  record = recordResult(record, 'hard', 'won');
  assert.deepEqual(record.streaks.hard, { now: 2, best: 2 });
  record = recordResult(record, 'hard', 'draw');
  assert.deepEqual(record.streaks.hard, { now: 2, best: 2 }, 'a draw keeps the streak');
  record = recordResult(record, 'hard', 'lost');
  assert.deepEqual(record.streaks.hard, { now: 0, best: 2 });
  assert.deepEqual(record.streaks.easy, { now: 0, best: 0 });

  assert.deepEqual(parseRecord(JSON.stringify(record), 'free'), record);
  for (const bad of [
    null,
    '',
    '{',
    'null',
    '{"level":"x"}',
    JSON.stringify({ ...record, streaks: { easy: { now: -1, best: 2 } } }),
  ]) {
    assert.deepEqual(parseRecord(bad, 'blocked'), emptyRecord('blocked'), String(bad));
  }
});

test('links and records from before the shared turn code still open', () => {
  assert.deepEqual(
    readMoves('#g=v1.H4sIAM2FK2sAA6tWKlKyMtRRylWyijY0NNIxNDTWsbSIrQUAteSGjRgAAAA'),
    replay('blocked', [112, 113, 98]),
  );
  assert.deepEqual(
    readMoves('#g=v1.H4sIAM2FK2sAA6tWKlKyMtBRylWyijY0NNIxNDSOrQUAnWACchUAAAA'),
    replay('free', [112, 113]),
  );
  const saved =
    '{"rule":"blocked","level":"hard","streaks":{"easy":{"now":0,"best":0},"medium":{"now":1,"best":2},"hard":{"now":3,"best":3}}}';
  assert.deepEqual(parseRecord(saved, 'free'), JSON.parse(saved));
});
