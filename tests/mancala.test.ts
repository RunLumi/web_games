import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/mancala/computer.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/mancala/link.ts';
import {
  createGame,
  landingOf,
  legalMoves,
  pitsOf,
  playMove,
  replay,
  rules,
  scoreOf,
  stepsOf,
  STONES,
  storeOf,
  sweep,
  winnerOf,
  type GameState,
  type Rule,
} from '../src/apps/mancala/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { lastSide, levels, otherSide, type Level, type Side } from '../src/lib/game/turns.ts';

const shortGame = [2, 5, 8, 9, 0, 10, 0, 11, 0, 12];
const drawnGame = [
  0, 7, 2, 12, 12, 8, 1, 11, 2, 5, 12, 3, 11, 12, 3, 0, 10, 3, 8, 0, 9, 2, 11, 9, 3, 7, 4, 0, 8, 0, 10,
  11, 1, 12, 3, 7, 1, 7, 5, 7, 3, 10, 4, 9, 5,
];

const sum = (stones: readonly number[]) => stones.reduce((total, count) => total + count, 0);

/** A made-up position. */
const position = (rule: Rule, turn: Side, board: readonly number[]): GameState => ({
  ...createGame(rule),
  turn,
  board,
});

function finish(rule: Rule, choose: (game: GameState) => number, start = createGame(rule)) {
  let game = start;
  while (game.status === 'playing') game = playMove(game, choose(game));
  return game;
}

/** A game of arbitrary legal moves. */
const wander = (rule: Rule, salt: number) =>
  finish(rule, (game) => {
    const open = legalMoves(game);
    return open[(salt * 31 + game.moves.length * 17 + sum(open)) % open.length];
  });

test('stones go round one by one, and a last stone in the store gives another turn', () => {
  const start = createGame('capture');
  assert.equal(sum(start.board), STONES);
  assert.deepEqual(legalMoves(start), [0, 1, 2, 3, 4, 5]);
  const third = playMove(start, 2);
  assert.deepEqual(third.board, [4, 4, 0, 5, 5, 5, 1, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(third.turn, 1);
  assert.equal(third.again, true);
  const first = playMove(start, 0);
  assert.deepEqual(first.board, [0, 5, 5, 5, 5, 4, 0, 4, 4, 4, 4, 4, 4, 0]);
  assert.equal(first.turn, 2);
  assert.equal(first.again, false);
  assert.deepEqual(legalMoves(first), [7, 8, 9, 10, 11, 12]);
  assert.equal(sum(start.board.slice(0, 6)), 24, 'the earlier game is unchanged');
});

test("a long move skips the other player's store", () => {
  const board = [0, 0, 0, 0, 0, 9, 0, 1, 1, 1, 1, 1, 1, 0];
  const game = playMove(position('capture', 1, board), 5);
  // Store, six pits, then pits 0 and 1. The last one lands in an empty pit facing two stones.
  assert.deepEqual(game.board, [1, 0, 0, 0, 0, 0, 4, 2, 2, 2, 2, 0, 2, 0]);
  const second = playMove(position('capture', 2, [1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 8, 0]), 12);
  assert.deepEqual(second.board, [2, 2, 2, 2, 2, 0, 0, 0, 0, 1, 0, 0, 0, 4]);
});

test('an empty pit of your own takes the stones opposite, and only then', () => {
  const taken = playMove(position('capture', 1, [1, 0, 0, 0, 0, 3, 0, 1, 1, 1, 1, 7, 1, 2]), 0);
  assert.deepEqual(taken.board, [0, 0, 0, 0, 0, 3, 8, 1, 1, 1, 1, 0, 1, 2]);
  assert.equal(taken.landed, 1);
  const nothingOpposite = playMove(
    position('capture', 1, [1, 0, 0, 0, 0, 3, 0, 1, 1, 1, 1, 0, 1, 2]),
    0,
  );
  assert.deepEqual(nothingOpposite.board, [0, 1, 0, 0, 0, 3, 0, 1, 1, 1, 1, 0, 1, 2]);
  const otherSideOfBoard = playMove(
    position('capture', 1, [4, 1, 0, 0, 0, 2, 0, 0, 1, 1, 1, 1, 1, 2]),
    5,
  );
  assert.deepEqual(otherSideOfBoard.board, [4, 1, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 2]);
});

test('an avalanche carries on from every filled pit and takes nothing', () => {
  // Followed by hand: twelve pits are picked up before the last stone reaches an empty one.
  const game = playMove(createGame('avalanche'), 0);
  assert.deepEqual(game.board, [1, 4, 1, 10, 1, 1, 5, 3, 0, 2, 9, 2, 9, 0]);
  assert.equal(game.landed, 4);
  assert.equal(game.turn, 2);
  assert.equal(playMove(createGame('avalanche'), 5).again, true);
});

test('when one side has nothing left, the other side keeps its own stones', () => {
  const game = playMove(position('capture', 1, [0, 0, 0, 0, 0, 1, 20, 2, 0, 3, 0, 0, 0, 22]), 5);
  assert.equal(game.status, 'won');
  assert.deepEqual(scoreOf(game), [21, 27]);
  assert.equal(winnerOf(game), 2);
  assert.equal(game.again, false, 'nobody plays again after the end');
  assert.throws(() => playMove(game, 7), /finished/);
  const draw = replay('avalanche', drawnGame);
  assert.equal(draw.status, 'draw');
  assert.deepEqual(scoreOf(draw), [24, 24]);
});

test('illegal moves are refused', () => {
  const start = createGame('capture');
  for (const bad of [-1, 6, 7, 13, 14, 1.5, Number.NaN]) {
    assert.throws(() => playMove(start, bad), RangeError, String(bad));
  }
  assert.throws(() => playMove(replay('capture', [2]), 2), /empty/);
  assert.throws(() => createGame('huge' as Rule), RangeError);
});

test('whole games keep every stone, and the preview and the steps agree with the rules', () => {
  const results = new Set<string>();
  let longest = 0;
  for (const rule of rules) {
    for (let salt = 0; salt < 150; salt++) {
      const game = wander(rule, salt);
      assert.equal(sum(scoreOf(game)), STONES);
      longest = Math.max(longest, game.moves.length);
      results.add(game.status === 'draw' ? 'draw' : `side ${winnerOf(game)}`);
      let step = createGame(rule);
      for (const pit of game.moves) {
        const mover = step.turn;
        const landing = landingOf(step, pit);
        const pictures = stepsOf(step, pit);
        const next = playMove(step, pit);
        assert.equal(next.landed, landing);
        assert.equal(lastSide(next), mover);
        assert.equal(sum(next.board), STONES);
        const last = [...pictures.at(-1)!.board];
        sweep(last);
        assert.deepEqual(last, next.board);
        if (next.status === 'playing') {
          assert.ok(legalMoves(next).length > 0, 'the side to move can always move');
          assert.equal(next.turn, landing === storeOf(mover) ? mover : otherSide(mover));
        }
        step = next;
      }
      assert.deepEqual(step, game);
    }
  }
  assert.ok(results.has('side 1') && results.has('side 2'));
  assert.ok(longest * 3 < MAX_LINK_MOVES, `${longest} moves`);
});

test('a link carries the whole game, and damaged links are ignored', () => {
  for (const rule of rules) {
    const game = wander(rule, 3);
    assert.deepEqual(readMoves(moveFragment(game)), game);
  }
  assert.equal(moveFragment(createGame('capture')), '');
  const link = (value: unknown) => '#g=' + encodeLinkState(value);
  for (const bad of [
    '#g=nonsense',
    link({ r: 0, m: [] }),
    link({ r: 0, m: [7] }),
    link({ r: 2, m: [2] }),
    link({ r: 0, m: ['2'] }),
    link({ r: 0, m: Array(MAX_LINK_MOVES + 1).fill(2) }),
    link({ r: 0, m: [...shortGame, 0] }),
  ]) {
    assert.equal(readMoves(bad), null, bad);
  }
});

test('the computer plays legal moves, and the same request gives the same move', () => {
  for (const rule of rules) {
    for (const level of levels) {
      finish(rule, (game) => {
        const quick = level === 'hard' && game.moves.length % 10 ? 'medium' : level;
        const pit = chooseMove(game, quick, 11);
        assert.ok(legalMoves(game).includes(pit));
        if (game.moves.length % 10 === 0) assert.equal(chooseMove(game, quick, 11), pit);
        return pit;
      });
    }
  }
  for (const rule of rules) {
    for (const level of ['medium', 'hard'] as const) {
      const starts = [1, 2, 3, 4, 5].map((seed) => {
        let game = createGame(rule);
        while (game.status === 'playing' && game.moves.length < 16)
          game = playMove(game, chooseMove(game, level, seed * 7919));
        return game.moves.join();
      });
      assert.ok(new Set(starts).size > 1, `${rule}, ${level}: games vary with the seed`);
    }
  }
  assert.throws(() => chooseMove(replay('capture', shortGame), 'easy', 1), /finished/);
});

test('medium takes a big capture, and hard keeps the result of a capture ending', () => {
  const capture = position('capture', 1, [1, 0, 0, 0, 0, 3, 5, 1, 1, 1, 1, 9, 1, 5]);
  assert.equal(chooseMove(capture, 'medium', 1), 0);

  const best = (game: GameState, side: Side): number => {
    if (game.status !== 'playing') {
      const [first, second] = scoreOf(game);
      return side === 1 ? first - second : second - first;
    }
    const values = legalMoves(game).map((pit) => best(playMove(game, pit), side));
    return game.turn === side ? Math.max(...values) : Math.min(...values);
  };
  let checked = 0;
  for (const rule of ['capture'] as const) {
    for (let salt = 0; salt < 40; salt++) {
      const { moves } = wander(rule, salt);
      // Few enough stones left for a plain search through the real rules.
      const count = moves.findIndex((_, index) => {
        const { board } = replay(rule, moves.slice(0, index));
        return board[6] + board[13] >= STONES - 8 && Math.max(board[6], board[13]) <= STONES / 2;
      });
      if (count < 0) continue;
      const game = replay(rule, moves.slice(0, count));
      const value = best(game, game.turn);
      const reached = best(playMove(game, chooseMove(game, 'hard', salt)), game.turn);
      // It may give up part of a stone for variety, never the result.
      assert.equal(Math.sign(reached), Math.sign(value), `${rule}, salt ${salt}`);
      checked++;
    }
  }
  assert.ok(checked >= 4, `${checked} endings`);
});

test('the player always gets a fair turn before the computer can win', () => {
  for (const rule of rules) {
    for (const level of levels) {
      for (let seed = 1; seed <= 12; seed++) {
        let game = createGame(rule);
        while (game.status === 'playing' && game.turn === 1) {
          game = playMove(game, chooseMove(game, level, seed * 7919));
        }
        assert.equal(game.status, 'playing');
        assert.ok(scoreOf(game)[0] < STONES / 2, `${rule}, ${level}: ${scoreOf(game)[0]} stones`);
      }
    }
  }
});

test('each level beats the one below it', () => {
  const winsOf = (rule: Rule, strong: Level, weak: Level, games: number) => {
    let wins = 0;
    for (let round = 0; round < games; round++) {
      const side = round % 2 ? 2 : 1;
      const game = finish(rule, (now) =>
        chooseMove(now, now.turn === side ? strong : weak, round * 101 + 7),
      );
      if (game.status === 'won' && winnerOf(game) === side) wins++;
    }
    return wins;
  };
  assert.ok(winsOf('capture', 'medium', 'easy', 20) >= 15);
  // Long chains make avalanche wilder, so it takes more games to see the difference.
  assert.ok(winsOf('avalanche', 'medium', 'easy', 200) >= 115);
  assert.ok(winsOf('capture', 'hard', 'medium', 6) >= 4);
  assert.ok(winsOf('avalanche', 'hard', 'medium', 200) >= 125);
});

test('every locale names the game, keeps the title short and calls it by no traditional cousin', () => {
  const folder = 'src/apps/mancala/locales';
  const files = readdirSync(folder);
  assert.equal(files.length, 122);
  for (const file of files) {
    const text = readFileSync(`${folder}/${file}`, 'utf8');
    const copy = JSON.parse(text) as { name: string; title: string; ui: Record<string, string> };
    assert.doesNotMatch(text, /gamepigeon|imessage/iu, file);
    // Their rules differ, so the name would promise another game.
    assert.doesNotMatch(copy.name, /congkl?ak|sungka|ăn quan|oware|mangala|bao\b|pallan/iu, file);
    assert.ok(copy.title.length <= 65, `${file}: ${copy.title.length} characters`);
    for (const key of ['again', 'avalanche', 'player']) assert.ok(copy.ui[key], `${file}: ${key}`);
  }
});

test('the pits of a side are its own', () => {
  assert.deepEqual(pitsOf(1), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(pitsOf(2), [7, 8, 9, 10, 11, 12]);
});
