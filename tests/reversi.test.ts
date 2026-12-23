import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/reversi/computer.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/reversi/link.ts';
import {
  createGame,
  flipsOf,
  legalMoves,
  playMove,
  replay,
  rules,
  scoreOf,
  winnerOf,
  type GameState,
  type Rule,
} from '../src/apps/reversi/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { lastSide, levels, otherSide, type Level } from '../src/lib/game/turns.ts';

/** The shortest possible game: dark takes every disc with its fifth move. */
const wipeout = [44, 29, 20, 45, 38, 43, 52, 37, 34];

function finish(rule: Rule, choose: (game: GameState) => number, start: readonly number[] = []) {
  let game = replay(rule, start);
  while (game.status === 'playing') game = playMove(game, choose(game));
  return game;
}

/** A game of arbitrary legal moves. */
const wander = (rule: Rule, salt: number) =>
  finish(rule, (game) => {
    const open = legalMoves(game);
    return open[(salt * 31 + game.moves.length * 17) % open.length];
  });

test('the first moves are the four usual ones, and a move turns the trapped discs over', () => {
  const start = createGame('standard');
  assert.deepEqual(scoreOf(start), [2, 2]);
  assert.deepEqual(legalMoves(start), [19, 26, 37, 44]);
  assert.deepEqual(flipsOf(start, 19), [27]);
  const next = playMove(start, 19);
  assert.deepEqual(scoreOf(next), [4, 1]);
  assert.deepEqual(next.flipped, [27]);
  assert.equal(next.turn, 2);
  assert.deepEqual(scoreOf(start), [2, 2], 'the earlier game is unchanged');
  assert.deepEqual(legalMoves(createGame('small')), [8, 13, 22, 27]);
});

test('the number of possible games matches the published counts', () => {
  // The usual check for move generators of this game on the 8 × 8 board.
  const count = (game: GameState, depth: number): number =>
    depth === 0
      ? 1
      : legalMoves(game).reduce((sum, cell) => sum + count(playMove(game, cell), depth - 1), 0);
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((depth) => count(createGame('standard'), depth)),
    [4, 12, 56, 244, 1396, 8200],
  );
});

test('a side without discs loses at once', () => {
  const game = replay('standard', wipeout);
  assert.equal(game.status, 'won');
  assert.equal(winnerOf(game), 1);
  assert.deepEqual(scoreOf(game), [13, 0]);
  assert.throws(() => playMove(game, 0), /finished/);
});

test('illegal moves are refused', () => {
  const start = createGame('standard');
  for (const bad of [-1, 64, 1.5, Number.NaN]) assert.throws(() => playMove(start, bad), RangeError);
  assert.throws(() => playMove(start, 27), /turn over/, 'an occupied square');
  assert.throws(() => playMove(start, 0), /turn over/, 'a move that traps nothing');
  assert.throws(() => createGame('huge' as Rule), RangeError);
});

test('whole games keep their books straight, with passes and both sizes', () => {
  let passes = 0;
  const results = new Set<string>();
  for (const rule of rules) {
    for (let salt = 0; salt < 60; salt++) {
      const game = wander(rule, salt);
      const [dark, light] = scoreOf(game);
      assert.equal(dark + light, game.moves.length + 4);
      assert.equal(game.status, dark === light ? 'draw' : 'won');
      if (game.status === 'won') assert.equal(winnerOf(game), dark > light ? 1 : 2);
      results.add(game.status === 'draw' ? 'draw' : `side ${winnerOf(game)}`);
      let step = createGame(rule);
      for (const cell of game.moves) {
        const mover = step.turn;
        step = playMove(step, cell);
        assert.equal(lastSide(step), mover);
        if (step.status !== 'playing') continue;
        assert.ok(legalMoves(step).length > 0, 'the side to move can always move');
        assert.equal(step.passed, step.turn === mover ? otherSide(mover) : null);
        if (step.passed) passes++;
      }
      assert.deepEqual(step, game);
    }
  }
  assert.ok(passes > 10, `${passes} passes`);
  assert.ok(results.has('side 1') && results.has('side 2'));
});

test('a link carries the whole game, passes included, and damaged links are ignored', () => {
  for (const rule of rules) {
    const game = wander(rule, 3);
    assert.deepEqual(readMoves(moveFragment(game)), game);
    assert.ok(game.moves.length <= MAX_LINK_MOVES);
  }
  assert.equal(moveFragment(createGame('standard')), '');
  const link = (value: unknown) => '#g=' + encodeLinkState(value);
  for (const bad of [
    '#g=nonsense',
    link({ r: 0, m: [] }),
    link({ r: 0, m: [0] }),
    link({ r: 2, m: [19] }),
    link({ r: 0, m: ['19'] }),
    link({ r: 0, m: Array(61).fill(19) }),
    link({ r: 0, m: [...wipeout, 0] }),
  ]) {
    assert.equal(readMoves(bad), null, bad);
  }
});

test('the computer plays legal moves, and the same request gives the same move', () => {
  for (const rule of rules) {
    for (const level of levels) {
      let turn = 0;
      finish(rule, (game) => {
        const quick = level === 'hard' && turn++ % 6 ? 'medium' : level;
        const cell = chooseMove(game, quick, 11);
        assert.ok(legalMoves(game).includes(cell));
        if (turn % 6 === 1) assert.equal(chooseMove(game, quick, 11), cell);
        return cell;
      });
    }
  }
  const openings = [1, 2, 3, 4, 5, 6].map((seed) => chooseMove(createGame('standard'), 'hard', seed));
  assert.ok(new Set(openings).size > 1, 'equal moves vary with the seed');
  assert.throws(() => chooseMove(replay('standard', wipeout), 'easy', 1), /finished/);
});

test('medium and hard take a free corner', () => {
  let seen = 0;
  for (let salt = 0; salt < 40 && seen < 4; salt++) {
    const { moves } = wander('small', salt);
    for (let count = 8; count < 20; count++) {
      const game = replay('small', moves.slice(0, count));
      if (game.status !== 'playing') continue;
      const corners = legalMoves(game).filter((cell) => [0, 5, 30, 35].includes(cell));
      if (!corners.length) continue;
      seen++;
      assert.ok(corners.includes(chooseMove(game, 'medium', 1)), `salt ${salt}, ${count} moves`);
      break;
    }
  }
  assert.equal(seen, 4);
});

test('hard plays the last moves perfectly', () => {
  const best = (game: GameState, side: 1 | 2): number => {
    if (game.status !== 'playing') {
      const [dark, light] = scoreOf(game);
      return side === 1 ? dark - light : light - dark;
    }
    const values = legalMoves(game).map((cell) => best(playMove(game, cell), side));
    return game.turn === side ? Math.max(...values) : Math.min(...values);
  };
  for (const salt of [1, 5, 9, 12]) {
    const { moves } = wander('small', salt);
    const game = replay('small', moves.slice(0, Math.max(0, moves.length - 7)));
    const cell = chooseMove(game, 'hard', salt);
    assert.equal(best(playMove(game, cell), game.turn), best(game, game.turn), `salt ${salt}`);
  }
});

test('each level beats the one below it on the small board', () => {
  const winsOf = (strong: Level, weak: Level, games: number) => {
    let wins = 0;
    for (let round = 0; round < games; round++) {
      const side = round % 2 ? 2 : 1;
      const game = finish('small', (now) =>
        chooseMove(now, now.turn === side ? strong : weak, round * 101 + 7),
      );
      if (game.status === 'won' && winnerOf(game) === side) wins++;
    }
    return wins;
  };
  assert.ok(winsOf('medium', 'easy', 20) >= 15);
  assert.ok(winsOf('hard', 'medium', 6) >= 4);
});

test('every locale names the game without a brand, in a short title', () => {
  const folder = 'src/apps/reversi/locales';
  const brands =
    /othell|otell?o\b|オセロ|오셀로|오델로|奥赛罗|奧賽羅|отелл?о|οθέλλο|אותלו|عطيل|اتللو|โอเทลโล|ओथेलो|megahouse/iu;
  for (const file of readdirSync(folder)) {
    const text = readFileSync(`${folder}/${file}`, 'utf8');
    const { title, ui } = JSON.parse(text) as { title: string; ui: Record<string, string> };
    assert.doesNotMatch(text, brands, file);
    assert.ok(title.length <= 65, `${file}: ${title.length} characters`);
    assert.ok(ui.smallBoard.includes('6 × 6'), file);
    assert.notEqual(ui.dark, ui.light, file);
    assert.ok(ui.pass, file);
  }
});
