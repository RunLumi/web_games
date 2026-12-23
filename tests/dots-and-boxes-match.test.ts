import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/dots-and-boxes/computer.ts';
import { moveFragment, readMoves } from '../src/apps/dots-and-boxes/link.ts';
import {
  MAX_LINES,
  createGame,
  edgeOf,
  latestTurn,
  lineCount,
  lineOf,
  playMove,
  replay,
  rules,
  scoreOf,
  winnerOf,
  type DotsGame,
  type Rule,
} from '../src/apps/dots-and-boxes/match.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import {
  lastMoveOf,
  lastSide,
  levels,
  moveCountOf,
  sideToMove,
  turnOf,
  type Level,
  type Side,
} from '../src/lib/game/turns.ts';

/** The four lines of the top left box: top, below, left and right. */
const box = [0, 3, 12, 13];
const open = (game: DotsGame) =>
  Array.from({ length: lineCount(game.rule) }, (_, line) => line).filter(
    (line) => !game.moves.includes(line),
  );

function finish(rule: Rule, choose: (game: DotsGame) => number, start: readonly number[] = []) {
  let game = replay(rule, start);
  while (game.status === 'playing') game = playMove(game, choose(game));
  return game;
}

test('every line has one number on both boards', () => {
  for (const rule of rules) {
    const lines = Array.from({ length: lineCount(rule) }, (_, line) => line);
    assert.deepEqual(
      lines.map((line) => lineOf(rule, edgeOf(rule, line))),
      lines,
    );
    for (const bad of [-1, 1.5, Number.NaN, lines.length]) {
      assert.throws(() => edgeOf(rule, bad), RangeError);
    }
  }
  assert.equal(lineCount('standard'), 24);
  assert.equal(MAX_LINES, 40);
});

test('closing a box keeps the turn, and the game knows who drew each line', () => {
  const three = replay('standard', box.slice(0, 3));
  assert.equal(turnOf(three), 2);
  const closed = playMove(three, box[3]);
  assert.deepEqual(scoreOf(closed), [0, 1]);
  assert.equal(turnOf(closed), 2, 'the same side moves again');
  assert.equal(lastSide(closed), 2);
  const next = playMove(closed, 23);
  assert.deepEqual(next.movers, [1, 2, 1, 2, 2]);
  assert.deepEqual(latestTurn(next), [box[3], 23]);
  assert.deepEqual(latestTurn(three), [box[2]]);
  assert.deepEqual(latestTurn(createGame('standard')), []);
  assert.equal(turnOf(next), 1);
  assert.equal(moveCountOf(next, 1), 2);
  assert.equal(moveCountOf(next, 2), 3);
  assert.equal(lastMoveOf(next, 1), 2);
  assert.equal(three.moves.length, 3, 'the earlier state is unchanged');
});

test('games that only alternate still count turns as before', () => {
  for (let length = 1; length < 12; length++) {
    const game = { moves: Array<number>(length).fill(0) };
    assert.equal(turnOf(game), sideToMove(length));
    assert.equal(lastSide(game), sideToMove(length - 1));
    assert.equal(moveCountOf(game, 1), Math.ceil(length / 2));
    assert.equal(moveCountOf(game, 2), Math.floor(length / 2));
    assert.equal(lastMoveOf(game, turnOf(game)), length - 2);
  }
});

test('the larger score wins and equal scores are a tie', () => {
  const results = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) {
    const game = finish('large', (state) => chooseMove(state, 'easy', seed));
    const [first, second] = scoreOf(game);
    assert.equal(first + second, 16);
    assert.equal(game.status, first === second ? 'draw' : 'won');
    if (game.status === 'won') assert.equal(winnerOf(game), first > second ? 1 : 2);
    results.add(game.status);
    assert.throws(() => playMove(game, 0), /finished/);
  }
  assert.deepEqual([...results].sort(), ['draw', 'won']);
});

test('every level plays legal, repeatable moves to the end', () => {
  for (const rule of rules) {
    for (const level of levels) {
      const game = finish(rule, (state) => {
        const move = chooseMove(state, level, 7);
        assert.ok(open(state).includes(move));
        assert.equal(chooseMove(state, level, 7), move);
        return move;
      });
      assert.throws(() => chooseMove(game, level, 7), /finished/);
    }
  }
});

test('medium and hard close a box and do not give one away early', () => {
  for (const level of ['medium', 'hard'] as const) {
    for (const seed of [1, 2, 3]) {
      assert.equal(chooseMove(replay('standard', box.slice(0, 3)), level, seed), box[3]);
      const reply = playMove(
        replay('standard', [0, 3]),
        chooseMove(replay('standard', [0, 3]), level, seed),
      );
      assert.ok(!reply.moves.includes(12) && !reply.moves.includes(13), 'no third side');
    }
  }
});

/** The final lead of the side to move, found by plain search through the real rules. */
function bestLead(game: DotsGame, side: Side): number {
  if (game.status !== 'playing') {
    const [first, second] = scoreOf(game);
    return side === 1 ? first - second : second - first;
  }
  const values = open(game).map((line) => bestLead(playMove(game, line), side));
  return turnOf(game) === side ? Math.max(...values) : Math.min(...values);
}

test('hard plays the end of the game perfectly', () => {
  for (let seed = 1; seed <= 12; seed++) {
    let game = createGame('standard');
    while (lineCount('standard') - game.moves.length > 7) {
      game = playMove(game, chooseMove(game, seed % 2 ? 'medium' : 'easy', seed));
    }
    const side = turnOf(game);
    const chosen = playMove(game, chooseMove(game, 'hard', seed));
    assert.equal(bestLead(chosen, side), bestLead(game, side), `seed ${seed}: ${game.moves}`);
  }
});

test('stronger levels beat weaker ones from both sides', () => {
  const wins = (strong: Level, weak: Level, rule: Rule, games: number) => {
    let won = 0;
    for (let index = 0; index < games; index++) {
      const strongSide: Side = index % 2 ? 2 : 1;
      const game = finish(rule, (state) =>
        chooseMove(state, turnOf(state) === strongSide ? strong : weak, index + 1),
      );
      if (game.status === 'won' && winnerOf(game) === strongSide) won++;
    }
    return won;
  };
  assert.ok(wins('medium', 'easy', 'standard', 20) >= 16, 'medium beats easy');
  assert.ok(wins('hard', 'medium', 'standard', 20) >= 15, 'hard beats medium');
  assert.ok(wins('hard', 'medium', 'large', 10) >= 7, 'hard beats medium on the large board');
});

test('a player cannot repeat one game against the computer', () => {
  for (const level of ['medium', 'hard'] as const) {
    const games = [1, 2, 3, 4, 5, 6].map((seed) =>
      finish('standard', (state) =>
        turnOf(state) === 1 ? open(state)[0] : chooseMove(state, level, seed),
      ).moves.join(),
    );
    assert.ok(new Set(games).size >= 5, level);
  }
});

test('a link carries the whole game and rejects anything else', () => {
  const game = replay('large', [0, 4, 20, 21, 39]);
  assert.match(moveFragment(game), /^#g=v1\.[A-Za-z0-9_-]+$/);
  assert.deepEqual(readMoves(moveFragment(game)), game);
  const forged = (value: unknown) => '#g=' + encodeLinkState(value);
  for (const bad of [
    '#g=v1.broken',
    forged(null),
    forged({ r: 0, m: [] }),
    forged({ r: 2, m: [1] }),
    forged({ r: 0, m: [24] }),
    forged({ r: 0, m: ['1'] }),
    forged({ r: 0, m: [3, 3] }),
    forged({ r: 1, m: Array.from({ length: MAX_LINES + 1 }, (_, line) => line) }),
  ]) {
    assert.equal(readMoves(bad), null, bad);
  }
  const full = finish('large', (state) => chooseMove(state, 'medium', 3));
  assert.deepEqual(readMoves(moveFragment(full)), full);
  assert.ok(moveFragment(full).length < 500);
});

test('every locale says it can be played against the computer and by link, in a short title', () => {
  const folder = 'src/apps/dots-and-boxes/locales';
  for (const file of readdirSync(folder)) {
    const copy = JSON.parse(readFileSync(`${folder}/${file}`, 'utf8')) as {
      name: string;
      title: string;
      summary: string;
      faqs: unknown[];
      ui: Record<string, string>;
    };
    const other = JSON.parse(readFileSync(`src/apps/four-in-a-row/locales/${file}`, 'utf8')) as {
      name: string;
    };
    assert.ok([...copy.title].length <= 65, `${file}: ${[...copy.title].length} characters`);
    assert.ok(copy.title.startsWith(copy.name), `${file}: ${copy.title}`);
    assert.ok(copy.ui.largeBoard.includes('4 × 4'), file);
    assert.ok(!JSON.stringify(copy).includes('9 × 7'), `${file} describes another board`);
    assert.equal(copy.faqs.length, 3, file);
    assert.ok(!JSON.stringify(copy).includes(other.name), `${file} names four in a row`);
  }
});
