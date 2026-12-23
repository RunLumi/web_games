import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/four-in-a-row/computer.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/four-in-a-row/link.ts';
import {
  canPlay,
  createGame,
  landingSpace,
  playMove,
  replay,
  rules,
  sizes,
  type GameState,
  type Rule,
} from '../src/apps/four-in-a-row/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { levels, type Level } from '../src/lib/game/turns.ts';

const xWins = [3, 0, 3, 0, 3, 0, 3];

/** Fills the board without four in a row: pairs of columns that take turns in blocks of two. */
function fullBoardWithoutWinner(): number[] {
  const random = (() => {
    let seed = 1;
    return () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647;
  })();
  for (let attempt = 0; attempt < 5_000; attempt++) {
    let state = createGame('standard');
    while (state.status === 'playing') {
      const safe = [0, 1, 2, 3, 4, 5, 6].filter(
        (column) => canPlay(state, column) && playMove(state, column).status !== 'won',
      );
      if (!safe.length) break;
      state = playMove(state, safe[Math.floor(random() * safe.length)]);
    }
    if (state.status === 'draw') return [...state.moves];
  }
  throw new Error('No full board found.');
}

test('a disc lands on the lowest free space of its column', () => {
  const empty = createGame('standard');
  assert.equal(landingSpace(empty, 3), 5 * 7 + 3);
  const one = playMove(empty, 3);
  assert.equal(one.board[38], 1);
  assert.equal(landingSpace(one, 3), 4 * 7 + 3);
  assert.equal(empty.moves.length, 0, 'the earlier state is unchanged');
  const full = replay('standard', [0, 0, 0, 0, 0, 0]);
  assert.equal(landingSpace(full, 0), null);
  assert.equal(canPlay(full, 0), false);
  assert.throws(() => playMove(full, 0), /full/);
});

test('four in a row wins across, up and on both diagonals', () => {
  const cases: [string, Rule, number[], number[]][] = [
    ['up', 'standard', xWins, [17, 24, 31, 38]],
    ['across', 'standard', [0, 0, 1, 1, 2, 2, 3], [35, 36, 37, 38]],
    ['rising', 'standard', [0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3], [17, 23, 29, 35]],
    ['falling', 'standard', [6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3], [17, 25, 33, 41]],
    ['the right edge of the large board', 'large', [8, 0, 7, 0, 6, 0, 5], [59, 60, 61, 62]],
  ];
  for (const [name, rule, moves, line] of cases) {
    const state = replay(rule, moves);
    assert.equal(state.status, 'won', name);
    assert.deepEqual(state.line, line, name);
    assert.equal(replay(rule, moves.slice(0, -1)).status, 'playing', name);
  }
});

test('a row does not continue from one edge to the other', () => {
  // X holds the last two spaces of one row and the first two of the row below it.
  const state = replay('standard', [0, 5, 1, 6, 5, 2, 6]);
  assert.deepEqual(
    [33, 34, 35, 36].map((space) => state.board[space]).map((side) => side === 1),
    [true, true, true, true],
  );
  assert.equal(state.status, 'playing');
});

test('one disc can complete two rows and all their spaces count', () => {
  const state = replay('standard', [0, 0, 1, 1, 2, 2, 4, 4, 5, 5, 6, 6, 3]);
  assert.deepEqual(state.line, [35, 36, 37, 38, 39, 40, 41]);
});

test('a full board without four in a row is a tie', () => {
  const state = replay('standard', fullBoardWithoutWinner());
  assert.equal(state.moves.length, 42);
  assert.equal(state.status, 'draw');
  assert.deepEqual(state.line, []);
  assert.throws(() => playMove(state, 0), /finished/);
});

test('invalid moves are refused', () => {
  for (const column of [-1, 7, 1.5, Number.NaN]) {
    assert.throws(() => playMove(createGame('standard'), column), RangeError);
  }
  assert.equal(playMove(createGame('large'), 8).moves.length, 1);
  assert.throws(() => playMove(createGame('large'), 9), RangeError);
  assert.throws(() => createGame('other' as Rule), RangeError);
});

test('every level plays legal, repeatable moves to the end', () => {
  for (const rule of rules) {
    for (const level of levels) {
      let state = createGame(rule);
      while (state.status === 'playing') {
        const move = chooseMove(state, level, 7);
        assert.ok(canPlay(state, move));
        if (state.moves.length < 6) assert.equal(chooseMove(state, level, 7), move, level);
        state = playMove(state, move);
      }
      assert.throws(() => chooseMove(state, level, 7), /finished/);
    }
  }
});

test('medium and hard win when they can and block when they must', () => {
  for (const level of ['medium', 'hard'] as const) {
    for (const seed of [1, 2, 3]) {
      assert.equal(chooseMove(replay('standard', [3, 0, 3, 0, 3, 0]), level, seed), 3, 'win');
      assert.equal(chooseMove(replay('standard', [3, 0, 3, 1, 3]), level, seed), 3, 'block');
      // Winning comes before blocking.
      assert.equal(chooseMove(replay('standard', [3, 0, 3, 0, 3, 0, 6]), level, seed), 0, 'win first');
    }
  }
});

test('hard stops an open pair on the bottom row before it becomes two threats', () => {
  const state = replay('standard', [3, 3, 2]);
  for (const seed of [1, 2, 3]) {
    assert.ok([1, 4].includes(chooseMove(state, 'hard', seed)));
  }
});

test('stronger levels beat weaker ones from both sides', () => {
  const wins = (strong: Level, weak: Level, rule: Rule, games: number) => {
    let score = 0;
    for (let game = 0; game < games; game++) {
      const strongSide = game % 2;
      let state: GameState = createGame(rule);
      while (state.status === 'playing') {
        const level = state.moves.length % 2 === strongSide ? strong : weak;
        state = playMove(state, chooseMove(state, level, game + 1));
      }
      if (state.status === 'won' && (state.moves.length - 1) % 2 === strongSide) score++;
    }
    return score;
  };
  assert.ok(wins('medium', 'easy', 'standard', 10) >= 9, 'medium beats easy');
  assert.ok(wins('hard', 'medium', 'standard', 6) >= 5, 'hard beats medium');
  assert.ok(wins('hard', 'medium', 'large', 4) >= 3, 'hard beats medium on the large board');
});

test('a player cannot repeat one game against the computer move for move', () => {
  for (const rule of rules) {
    for (const level of ['medium', 'hard'] as const) {
      const games = [1, 2, 3, 4, 5, 6].map((seed) => {
        let state = createGame(rule);
        // The player always answers in the column to the right of the computer's last disc.
        while (state.status === 'playing' && state.moves.length < 12) {
          const beside = ((state.moves.at(-1) ?? 0) + 1) % sizes[rule].columns;
          const isPlayer = state.moves.length % 2 === 1 && canPlay(state, beside);
          state = playMove(state, isPlayer ? beside : chooseMove(state, level, seed));
        }
        return state.moves.join();
      });
      assert.ok(new Set(games).size >= 3, `${rule} ${level}: ${new Set(games).size} different games`);
    }
  }
});

test('a link carries the whole game and rejects anything else', () => {
  const state = replay('large', [8, 4, 4]);
  const fragment = moveFragment(state);
  assert.match(fragment, /^#g=v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(readMoves(fragment), state);
  const forged = (value: unknown) => '#g=' + encodeLinkState(value);
  for (const bad of [
    '#g=v1.broken',
    forged(null),
    forged({ r: 0, m: [] }),
    forged({ r: 2, m: [1] }),
    forged({ r: 0, m: [7] }),
    forged({ r: 0, m: ['1'] }),
    forged({ r: 0, m: [0, 0, 0, 0, 0, 0, 0] }),
    forged({ r: 0, m: Array(MAX_LINK_MOVES + 1).fill(0) }),
    forged({ r: 0, m: [...xWins, 1] }),
  ]) {
    assert.equal(readMoves(bad), null, bad);
  }
  assert.equal(MAX_LINK_MOVES, sizes.large.columns * sizes.large.rows);
  assert.ok(moveFragment(replay('standard', fullBoardWithoutWinner())).length < 500);
});

test('every locale names the game without a brand, in a short title', () => {
  const folder = 'src/apps/four-in-a-row/locales';
  const brands =
    /connect\W?(4|four)|conecta\W?4|puissance\W?(4|quatre)|(4|vier)\W?gewinnt|forza\W?(4|quattro)|lig(ue)?\W?4|score\W?4|hasbro/iu;
  for (const file of readdirSync(folder)) {
    const text = readFileSync(`${folder}/${file}`, 'utf8');
    const copy = JSON.parse(text) as { title: string; name: string; ui: { largeBoard: string } };
    assert.doesNotMatch(text, brands, file);
    assert.ok(copy.title.length <= 65, `${file}: ${copy.title.length} characters`);
    assert.ok(copy.ui.largeBoard.includes('9 × 7'), file);
  }
});
