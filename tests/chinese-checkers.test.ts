import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/chinese-checkers/computer.ts';
import { goalOf, homeOf, layouts, type Seat } from '../src/apps/chinese-checkers/layout.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/chinese-checkers/link.ts';
import {
  createGame,
  legalMoves,
  lateTurn,
  MAX_TURNS,
  moveOf,
  pathOf,
  playMove,
  readMove,
  readRule,
  recentTracks,
  replay,
  rules,
  scoreOf,
  type GameState,
  type Rule,
} from '../src/apps/chinese-checkers/rules.ts';
import { defaultTable, parseTable } from '../src/apps/chinese-checkers/settings.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { createRandom } from '../src/lib/game/random.ts';
import type { Level } from '../src/lib/game/turns.ts';
import { locales } from '../src/lib/i18n/locales.ts';

function wholeGame(rule: Rule, seed: number, table: readonly Level[]): GameState {
  let game: GameState = createGame(rule);
  while (game.status === 'playing') {
    game = playMove(game, chooseMove(game, table[(game.turn - 1) % table.length], seed));
  }
  return game;
}

/** A position with these marbles only. */
function position(rule: Rule, marbles: Record<number, Seat>, played = 0): GameState {
  const game: GameState = createGame(rule);
  const holes = game.holes.map((_, hole) => marbles[hole] ?? 0);
  return { ...game, holes, moves: Array(played).fill(0), movers: Array(played).fill(1) };
}

/**
 * The hop written a second time, from the drawing: holes are found by where they lie on the page,
 * with no list of neighbours, rays or directions.
 */
function plainTargets(game: GameState, from: number): number[] {
  const { style } = readRule(game.rule);
  const spots = layouts[style].holes.map(({ x, z }) => [2 * x + z, z] as const);
  const find = (x: number, y: number) => spots.findIndex((spot) => spot[0] === x && spot[1] === y);
  const taken = (hole: number) => hole !== from && game.holes[hole] !== 0;
  const found = new Set<number>();
  const hop = (at: number) => {
    for (let over = 0; over < spots.length; over++) {
      if (!taken(over)) continue;
      const [dx, dy] = [spots[over][0] - spots[at][0], spots[over][1] - spots[at][1]];
      // Straight lines run level or climb one row for every half step sideways.
      if (dy !== 0 && Math.abs(dx) !== Math.abs(dy)) continue;
      const gaps = dy === 0 ? Math.abs(dx) / 2 : Math.abs(dy);
      if (gaps > 1 && style !== 'leap') continue;
      const landing = find(spots[at][0] + 2 * dx, spots[at][1] + 2 * dy);
      if (landing < 0) continue;
      const between = Array.from({ length: 2 * gaps }, (_, index) => index + 1)
        .filter((step) => step !== gaps)
        .map((step) => find(spots[at][0] + (dx / gaps) * step, spots[at][1] + (dy / gaps) * step));
      if (between.some(taken) || found.has(landing) || landing === from) continue;
      found.add(landing);
      hop(landing);
    }
  };
  hop(from);
  for (const [hole, [x, y]] of spots.entries()) {
    const [dx, dy] = [Math.abs(x - spots[from][0]), Math.abs(y - spots[from][1])];
    if (!taken(hole) && ((dy === 0 && dx === 2) || (dy === 1 && dx === 1))) found.add(hole);
  }
  return [...found].sort((a, b) => a - b);
}

test('the stars have the known number of holes, and every player starts opposite the goal', () => {
  assert.equal(layouts.standard.holes.length, 121);
  assert.equal(layouts.quick.holes.length, 73);
  for (const rule of rules) {
    const { style, seats } = readRule(rule);
    const { corners, side } = layouts[style];
    const size = (side * (side + 1)) / 2;
    assert.deepEqual(
      corners.map(({ length }) => length),
      Array(6).fill(size),
    );
    const game = createGame(rule);
    assert.equal(game.holes.filter(Boolean).length, size * seats);
    const homes = Array.from({ length: seats }, (_, index) => homeOf(seats, (index + 1) as Seat));
    assert.equal(new Set(homes).size, seats);
    if (seats === 3)
      homes.forEach((_, index) => assert.ok(!homes.includes(goalOf(3, (index + 1) as Seat))));
    else homes.forEach((_, index) => assert.ok(homes.includes(goalOf(seats, (index + 1) as Seat))));
  }
});

test('the first player has 14 opening moves, or 10 in the short game', () => {
  // Four marbles in the front row step to two holes each, and three behind them hop to two each.
  assert.equal(legalMoves(createGame('standard')).length, 14);
  // Three in front with two steps each, and two behind them with two hops each.
  assert.equal(legalMoves(createGame('quick')).length, 10);
});

test('all moves match a second reading of the rules on 1,200 random boards', () => {
  const random = createRandom(11);
  for (let round = 0; round < 1200; round++) {
    const rule = (['standard', 'quick', 'leap'] as const)[round % 3];
    const empty = createGame(rule);
    const share = 0.1 + random() * 0.6;
    const holes = empty.holes.map(() => (random() < share ? 1 + Math.floor(random() * 2) : 0));
    const game = { ...empty, holes };
    const moves = legalMoves(game).map(readMove);
    for (const [from, owner] of holes.entries()) {
      const targets = moves.filter((step) => step.from === from).map(({ to }) => to);
      assert.deepEqual(
        targets.sort((a, b) => a - b),
        owner === 1 ? plainTargets(game, from) : [],
      );
    }
  }
});

test('a path goes from hole to hole by single hops', () => {
  const game = wholeGame('standard', 3, ['hard', 'medium']);
  const tracks = recentTracks(game, game.moves.length);
  assert.equal(tracks.length, game.moves.length);
  assert.ok(tracks.some(({ path }) => path.length > 3));
  tracks.toReversed().forEach(({ seat, path }, index) => {
    const { from, to } = readMove(game.moves[index]);
    assert.equal(seat, game.movers[index]);
    assert.equal(path[0], from);
    assert.equal(path.at(-1), to);
    const before = replay(game.rule, game.moves.slice(0, index));
    assert.deepEqual(path, pathOf(before, { from, to }));
    // Every hop of the way is a move of its own from where the marble then is.
    for (let hop = 1; hop < path.length; hop++) {
      const holes = before.holes.map((owner, hole) =>
        hole === from ? 0 : hole === path[hop - 1] ? seat : owner,
      );
      const there = hop === 1 ? before.holes : holes;
      assert.ok(plainTargets({ ...before, holes: there }, path[hop - 1]).includes(path[hop]));
    }
  });
});

test('filling the opposite corner wins; one marble short does not', () => {
  const { corners, rays } = layouts.standard;
  const goal = corners[goalOf(2, 1)];
  const last = goal.at(-1)!;
  const outside = rays[last]
    .map((ray) => ray[0])
    .find((hole) => hole !== undefined && !goal.includes(hole))!;
  const marbles = Object.fromEntries(goal.slice(0, -1).map((hole) => [hole, 1 as const]));
  const game = position('standard', { ...marbles, [outside]: 1, 60: 2 });
  const won = playMove(game, moveOf({ from: outside, to: last }));
  assert.equal(won.status, 'won');
  assert.equal(won.winner, 1);
  assert.deepEqual(scoreOf(won), [10, 0]);
  assert.deepEqual(legalMoves(won), []);
  assert.throws(() => playMove(won, 0), /finished/);
  const other = legalMoves(game).find((move) => readMove(move).from !== outside)!;
  assert.equal(playMove(game, other).status, 'playing');
});

test('a marble left in the goal stops a win only until the late turns', () => {
  const { corners, rays } = layouts.standard;
  const goal = corners[goalOf(2, 1)];
  const last = goal.at(-1)!;
  const outside = rays[last]
    .map((ray) => ray[0])
    .find((hole) => hole !== undefined && !goal.includes(hole))!;
  const marbles = Object.fromEntries(goal.slice(1, -1).map((hole) => [hole, 1 as const]));
  const step = moveOf({ from: outside, to: last });
  const at = (played: number) =>
    playMove(position('standard', { ...marbles, [goal[0]]: 2, [outside]: 1, 60: 2 }, played), step);
  const late = 2 * lateTurn('standard');
  assert.equal(at(late - 2).status, 'playing');
  assert.equal(at(late - 1).status, 'playing');
  assert.equal(at(late).winner, 1);
  // A corner full of someone else's marbles is no win, however late it is.
  const untouched = position(
    'standard',
    { ...Object.fromEntries(goal.map((hole) => [hole, 2])), 60: 1 },
    late,
  );
  assert.equal(playMove(untouched, legalMoves(untouched)[0]).status, 'playing');
});

test('a late move that fills the corner of someone else gives them the win', () => {
  const { corners, rays } = layouts.quick;
  const goal = corners[goalOf(2, 1)];
  const last = goal.at(-1)!;
  const outside = rays[last]
    .map((ray) => ray[0])
    .find((hole) => hole !== undefined && !goal.includes(hole))!;
  const marbles = Object.fromEntries(goal.slice(0, -1).map((hole) => [hole, 1 as const]));
  const step = moveOf({ from: outside, to: last });
  const at = (played: number): GameState => {
    const game = position('quick', { ...marbles, 40: 1, [outside]: 2 }, played);
    return { ...game, turn: 2 };
  };
  const late = 2 * lateTurn('quick');
  assert.equal(playMove(at(late - 1), step).status, 'playing');
  assert.equal(playMove(at(late), step).winner, 1);
  // The computer does not do that when it has another move.
  for (const level of ['easy', 'medium', 'hard'] as const) {
    for (let seed = 1; seed <= 10; seed++) assert.notEqual(chooseMove(at(late), level, seed), step);
  }
});

test('no level overlooks a win, also when a marble of the other side is left in the corner', () => {
  let chances = 0;
  for (const rule of ['quick', 'standard'] as const) {
    for (let seed = 1; seed <= 6; seed++) {
      let game: GameState = createGame(rule);
      const stay = layouts[rule].corners[homeOf(2, 1)].slice(-2);
      const level = (['easy', 'medium', 'hard'] as const)[seed % 3];
      while (game.status === 'playing') {
        const { turn } = game;
        const open = legalMoves(game);
        // The first side never moves two marbles out of its corner.
        const lazy = open.filter((move) => !stay.includes(readMove(move).from));
        const move = turn === 1 ? lazy[game.moves.length % lazy.length] : chooseMove(game, level, seed);
        const before = game;
        const wins = turn === 2 ? open.filter((option) => playMove(before, option).winner === 2) : [];
        if (wins.length) {
          chances++;
          assert.ok(wins.includes(move), `${rule} ${level} ${seed}`);
        }
        game = playMove(game, move);
      }
    }
  }
  assert.ok(chances >= 6, `only ${chances} chances to win`);
});

test('a player who cannot move misses the turn', () => {
  const { corners } = layouts.quick;
  const tip = corners[3][0];
  const near = layouts.quick.rays[tip].flatMap((ray) => ray.slice(0, 2));
  const wall = Object.fromEntries(near.map((hole) => [hole, 1 as const]));
  const free = corners[0].at(-1)!;
  const game = position('quick', { ...wall, [free]: 1, [tip]: 2 });
  const step = legalMoves(game).find((move) => readMove(move).from === free)!;
  const next = playMove(game, step);
  assert.equal(next.status, 'playing');
  assert.equal(next.turn, 1);
});

test('a game without a winner ends as a tie', () => {
  const { corners } = layouts.quick;
  const game = position('quick', { [corners[0][0]]: 1, [corners[3][0]]: 2 }, 2 * MAX_TURNS - 1);
  const ended = playMove(game, legalMoves(game)[0]);
  assert.equal(ended.status, 'draw');
  assert.equal(ended.winner, null);
});

test('impossible moves are refused', () => {
  const game = createGame('standard');
  for (const move of [-1, 0.5, NaN, 1e9, moveOf({ from: 60, to: 61 }), moveOf({ from: 0, to: 60 })]) {
    assert.throws(() => playMove(game, move), /not possible/);
  }
  assert.throws(() => createGame('standard-5' as Rule), RangeError);
});

test('the computer always finishes, plays legal moves and repeats itself for the same seed', () => {
  for (const rule of rules) {
    const { seats } = readRule(rule);
    const levels: Level[] = seats === 2 ? ['easy', 'medium', 'hard'] : ['medium'];
    for (const level of levels) {
      const game = wholeGame(rule, 5, [level]);
      assert.equal(game.status, 'won', `${rule} ${level}`);
      if (level === 'medium') assert.deepEqual(wholeGame(rule, 5, [level]).moves, game.moves);
    }
  }
});

test('each level beats the one below it from either side', () => {
  const pairs = [
    ['medium', 'easy'],
    ['hard', 'medium'],
  ] as const;
  for (const [strong, weak] of pairs) {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      if (wholeGame('standard', seed, [strong, weak]).winner === 1) wins++;
      if (wholeGame('standard', seed, [weak, strong]).winner === 2) wins++;
    }
    assert.ok(wins >= 9, `${strong} won ${wins} of 12 against ${weak}`);
  }
});

test('a link carries a whole game, and a damaged one is ignored', () => {
  const game = replay('leap', wholeGame('leap', 2, ['medium']).moves);
  const fragment = moveFragment(game);
  assert.ok(fragment.length < 2_000, `${fragment.length} characters`);
  assert.deepEqual(readMoves(fragment), game);
  assert.equal(moveFragment(createGame('standard')), '');
  const link = (value: unknown) => `#g=${encodeLinkState(value)}`;
  const first = legalMoves(createGame('standard'))[0];
  assert.ok(readMoves(link({ r: 0, m: [first] })));
  for (const value of [
    { r: 3, m: [first] },
    { r: 0, m: [] },
    { r: 0, m: [first, first] },
    { r: 0, m: ['1'] },
    { r: 0, m: Array(MAX_LINK_MOVES + 1).fill(first) },
    null,
  ]) {
    assert.equal(readMoves(link(value)), null);
  }
});

test('damaged settings give the usual table', () => {
  const table = { seats: 4, people: 2, style: 'leap', level: 'hard' };
  assert.deepEqual(parseTable(JSON.stringify(table)), table);
  for (const saved of [
    null,
    '{',
    '[]',
    JSON.stringify({ ...table, seats: 5 }),
    JSON.stringify({ ...table, people: 5 }),
    JSON.stringify({ ...table, people: 0 }),
    JSON.stringify({ ...table, style: 'toString' }),
  ]) {
    assert.deepEqual(parseTable(saved), defaultTable);
  }
});

test('every locale has all copy, six different colors, and help that names the real buttons', () => {
  type Copy = {
    title: string;
    steps: string[];
    faqs: { q: string; a: string }[];
    ui: Record<string, string>;
  };
  const folder = 'src/apps/chinese-checkers/locales';
  const read = (id: string): Copy => JSON.parse(readFileSync(`${folder}/${id}.json`, 'utf8'));
  const english = read('en');
  assert.equal(readdirSync(folder).length, locales.length);
  const titles = new Set<string>();
  for (const { id } of locales) {
    const copy = read(id);
    const { ui } = copy;
    assert.deepEqual(Object.keys(copy), Object.keys(english), id);
    assert.deepEqual(Object.keys(ui).sort(), Object.keys(english.ui).sort(), id);
    assert.equal(copy.steps.length, english.steps.length, id);
    assert.equal(copy.faqs.length, english.faqs.length, id);
    assert.ok(
      [...Object.values(ui), ...copy.steps, ...copy.faqs.flatMap(({ q, a }) => [q, a])].every((text) =>
        text.trim(),
      ),
      id,
    );
    assert.equal(new Set([ui.red, ui.blue, ui.yellow, ui.green, ui.purple, ui.white]).size, 6, id);
    assert.equal(new Set([ui.standard, ui.quick, ui.leap]).size, 3, id);
    assert.notEqual(ui.hopHint, ui.leapHint, id);
    const linkHelp = copy.faqs[4].a.toLowerCase();
    assert.ok(linkHelp.includes(ui.byLink.toLowerCase()), `${id}: ${ui.byLink}`);
    assert.ok(linkHelp.includes(ui.sendMove.toLowerCase()), `${id}: ${ui.sendMove}`);
    assert.ok(copy.title.length <= 65, `${id}: ${copy.title.length} characters`);
    titles.add(copy.title);
  }
  assert.equal(titles.size, locales.length);
});
