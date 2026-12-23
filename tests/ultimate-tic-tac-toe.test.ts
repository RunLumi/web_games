import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/ultimate-tic-tac-toe/computer.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/ultimate-tic-tac-toe/link.ts';
import {
  CELLS,
  boardAfter,
  boardOf,
  canPlay,
  createGame,
  playMove,
  replay,
  type GameState,
  type Rule,
} from '../src/apps/ultimate-tic-tac-toe/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { levels, type Level } from '../src/lib/game/turns.ts';

const xWins = [80, 72, 4, 36, 5, 49, 42, 58, 43, 63, 3, 35, 79, 67, 44, 76, 78];
/** Fills every board without three in a row; both sides win the same number of boards. */
const evenTie = [
  59, 47, 20, 23, 53, 77, 49, 39, 34, 64, 16, 65, 21, 33, 58, 37, 14, 48, 35, 72, 8, 73, 9, 1, 10, 17,
  76, 42, 57, 28, 11, 22, 36, 4, 38, 18, 7, 70, 63, 6, 45, 5, 41, 24, 44, 74, 26, 69, 67, 27, 3, 29, 25,
  71, 19, 2,
];
/** No three in a row either, and the side with more boards is not the one that moves last. */
const unevenTie = [
  58, 36, 4, 37, 15, 57, 31, 39, 29, 22, 40, 38, 24, 59, 52, 70, 65, 23, 47, 25, 67, 71, 76, 0, 8, 74,
  26, 79, 69, 61, 33, 55, 14, 45, 1, 12, 7, 53, 78, 62, 75, 49, 72, 16, 19, 17, 18, 20, 21, 13, 56, 60,
  10, 9,
];

const legalMoves = (state: GameState) =>
  Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => canPlay(state, cell));
const boardsWon = (state: GameState, side: number) =>
  state.boards.filter((result) => result === side).length;

test('a square sends the other side to the board in the same place', () => {
  const first = createGame('classic');
  assert.equal(legalMoves(first).length, CELLS, 'X may start anywhere');
  const state = playMove(first, 2 * 9 + 6);
  assert.equal(state.nextBoard, 6);
  assert.deepEqual(legalMoves(state), [54, 55, 56, 57, 58, 59, 60, 61, 62]);
  assert.throws(() => playMove(state, 0), /not open/);
  assert.equal(first.moves.length, 0, 'the earlier state is unchanged');
});

test('a finished board sends the other side anywhere that is open', () => {
  let state = createGame('classic');
  let freed = 0;
  for (const move of xWins) {
    const announced = boardAfter(state, move);
    state = playMove(state, move);
    if (state.status !== 'playing') {
      assert.equal(announced, undefined, 'the winning move leads nowhere');
      break;
    }
    assert.equal(state.nextBoard, announced, 'the preview matches the move');
    if (state.nextBoard !== null) continue;
    freed++;
    const boards = new Set(legalMoves(state).map(boardOf));
    assert.deepEqual(
      [...boards],
      state.boards.flatMap((result, board) => (result === 0 ? [board] : [])),
    );
  }
  assert.ok(freed > 0);
});

test('a move that finishes the board it points to frees the other side', () => {
  // X holds squares 0 and 1 of board 2; square 2 both wins that board and points to it.
  const before = replay('classic', [18, 2, 19, 11]);
  assert.equal(before.nextBoard, 2);
  assert.equal(boardAfter(before, 20), null);
  const after = playMove(before, 20);
  assert.equal(after.boards[2], 1);
  assert.equal(after.nextBoard, null);
});

test('three boards in a row win the game', () => {
  const state = replay('classic', xWins);
  assert.equal(state.status, 'won');
  assert.equal(state.winner, 1);
  assert.deepEqual(state.line, [0, 4, 8]);
  assert.throws(() => playMove(state, 1), /finished/);
});

test('the majority rule decides only games without three boards in a row', () => {
  assert.equal(replay('classic', evenTie).status, 'draw');
  assert.equal(replay('majority', evenTie).status, 'draw', 'equal boards stay a tie');
  assert.equal(replay('classic', unevenTie).status, 'draw');
  const decided = replay('majority', unevenTie);
  assert.equal(decided.status, 'won');
  assert.deepEqual(decided.line, []);
  const winner = decided.winner as 1 | 2;
  assert.ok(boardsWon(decided, winner) > boardsWon(decided, winner === 1 ? 2 : 1));
  const lastMover = (unevenTie.length - 1) % 2 === 0 ? 1 : 2;
  assert.notEqual(winner, lastMover, 'the side that did not move last can win');
  assert.equal(replay('majority', xWins).winner, 1);
});

test('invalid moves are refused', () => {
  const state = playMove(createGame('classic'), 40);
  assert.throws(() => playMove(state, 40), /already/);
  for (const cell of [-1, CELLS, 1.5, Number.NaN]) {
    assert.throws(() => playMove(state, cell), RangeError);
  }
  assert.throws(() => createGame('other' as Rule), RangeError);
});

test('every level plays legal, repeatable moves to the end', () => {
  for (const level of levels) {
    let state = createGame('majority');
    while (state.status === 'playing') {
      const move = chooseMove(state, level, 7);
      assert.ok(canPlay(state, move));
      if (state.moves.length < 6) assert.equal(chooseMove(state, level, 7), move, level);
      state = playMove(state, move);
    }
    assert.throws(() => chooseMove(state, level, 7), /finished/);
  }
});

test('medium and hard take a win', () => {
  const before = replay('classic', xWins.slice(0, -1));
  for (const level of ['medium', 'hard'] as const) {
    assert.equal(playMove(before, chooseMove(before, level, 3)).winner, 1, level);
  }
});

test('stronger levels beat weaker ones from both sides', () => {
  const wins = (strong: Level, weak: Level, rule: Rule, games: number) => {
    let score = 0;
    for (let game = 0; game < games; game++) {
      const strongSide = game % 2;
      let state = createGame(rule);
      while (state.status === 'playing') {
        const level = state.moves.length % 2 === strongSide ? strong : weak;
        state = playMove(state, chooseMove(state, level, game + 1));
      }
      if (state.winner === strongSide + 1) score++;
    }
    return score;
  };
  assert.ok(wins('medium', 'easy', 'classic', 10) >= 9, 'medium beats easy');
  assert.ok(wins('hard', 'medium', 'majority', 4) >= 3, 'hard beats medium');
});

test('a link carries the whole game and rejects anything else', () => {
  const state = replay('majority', [40, 37, 12]);
  const fragment = moveFragment(state);
  assert.match(fragment, /^#g=v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(readMoves(fragment), state);
  const forged = (value: unknown) => '#g=' + encodeLinkState(value);
  for (const bad of [
    '#g=v1.broken',
    forged(null),
    forged({ r: 0, m: [] }),
    forged({ r: 2, m: [1] }),
    forged({ r: 0, m: [40, 0] }),
    forged({ r: 0, m: ['1'] }),
    forged({ r: 0, m: Array(MAX_LINK_MOVES + 1).fill(0) }),
    forged({ r: 0, m: [...xWins, 1] }),
  ]) {
    assert.equal(readMoves(bad), null, bad);
  }
  assert.ok(moveFragment(replay('classic', evenTie)).length < 500, 'fits in a chat message');
});
