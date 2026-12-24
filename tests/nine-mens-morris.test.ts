import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { chooseMove } from '../src/apps/nine-mens-morris/computer.ts';
import { MAX_LINK_MOVES, moveFragment, readMoves } from '../src/apps/nine-mens-morris/link.ts';
import {
  createGame,
  layouts,
  legalMoves,
  millPoints,
  ownerOf,
  phaseOf,
  playMove,
  readStep,
  replay,
  rules,
  scoreOf,
  stepOf,
  winnerOf,
  type GameState,
  type Rule,
} from '../src/apps/nine-mens-morris/rules.ts';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import { createRandom } from '../src/lib/game/random.ts';
import { otherSide, turnCountOf, type Level, type Side } from '../src/lib/game/turns.ts';
import { locales } from '../src/lib/i18n/locales.ts';

const bits = (points: number[]) => points.reduce((mask, point) => mask | (1 << point), 0);

/** A position after all pieces have been placed. */
function position(rule: Rule, first: number[], second: number[], turn: Side = 1): GameState {
  return { ...createGame(rule), masks: { 1: bits(first), 2: bits(second) }, hand: { 1: 0, 2: 0 }, turn };
}
const place = (to: number) => stepOf({ from: null, to });
const take = (from: number) => stepOf({ from, to: null });
const move = (from: number, to: number) => stepOf({ from, to });
const targets = (game: GameState, from: number) =>
  legalMoves(game)
    .map(readStep)
    .filter((step) => step.from === from)
    .map(({ to }) => to)
    .sort((a, b) => a! - b!);

function wholeGame(rule: Rule, seed: number, first: Level = 'medium', second: Level = first) {
  let game = createGame(rule);
  while (game.status === 'playing') {
    game = playMove(game, chooseMove(game, game.turn === 1 ? first : second, seed));
  }
  return game;
}

/**
 * The rules written a second time, from the drawing: points are found by where they are on the grid,
 * not by their number. It shares nothing with the game except the coordinates of the points.
 */
function plainRules(rule: Rule) {
  const { points } = layouts[rule];
  const hasDiagonals = rule === 'twelve';
  const middle = rule === 'six' ? 2 : 3;
  const rows = new Map<string, number[]>();
  const add = (key: string, point: number) => rows.set(key, [...(rows.get(key) ?? []), point]);
  points.forEach(([row, column], point) => {
    // The hole in the middle cuts the two center lines in half.
    add(`row ${row} ${row === middle ? column > middle : ''}`, point);
    add(`column ${column} ${column === middle ? row > middle : ''}`, point);
    if (hasDiagonals && Math.abs(row - middle) === Math.abs(column - middle)) {
      add(`corner ${row > middle} ${column > middle}`, point);
    }
  });
  const lines = [...rows.values()].map((line) =>
    line.toSorted((a, b) => points[a][0] - points[b][0] || points[a][1] - points[b][1]),
  );
  const inMill = (owner: (Side | null)[], point: number) =>
    lines.some(
      (line) =>
        line.length === 3 && line.includes(point) && line.every((at) => owner[at] === owner[point]),
    );
  const ownersOf = (game: GameState) => points.map((_, point) => ownerOf(game, point));
  const movesOf = (game: GameState): number[] => {
    const owner = ownersOf(game);
    const all = points.map((_, point) => point);
    const own = all.filter((point) => owner[point] === game.turn);
    const empty = all.filter((point) => owner[point] === null);
    if (game.isTaking) {
      const others = all.filter((point) => owner[point] === otherSide(game.turn));
      const loose = others.filter((point) => !inMill(owner, point));
      return (loose.length ? loose : others).map(take);
    }
    if (game.hand[game.turn]) return empty.map(place);
    const flies = own.length === 3 && (rule === 'nine' || rule === 'twelve');
    const isNext = (a: number, b: number) =>
      lines.some(
        (line) =>
          line.includes(a) && Math.abs(line.indexOf(a) - line.indexOf(b)) === 1 && line.includes(b),
      );
    return own.flatMap((from) =>
      empty.filter((to) => flies || isNext(from, to)).map((to) => move(from, to)),
    );
  };
  /** Checks what a step led to: a mill, the next side, and a win. */
  const checkResult = (after: GameState, step: number, side: Side) => {
    const owner = ownersOf(after);
    const { to } = readStep(step);
    const madeMill = to !== null && inMill(owner, to);
    assert.equal(after.isTaking, madeMill);
    assert.equal(after.turn, madeMill ? side : otherSide(side));
    if (madeMill) return;
    const left = owner.filter((at) => at === after.turn).length + after.hand[after.turn];
    const isFull = owner.every((at) => at !== null);
    const isLost = left < 3 || (!isFull && !movesOf(after).length);
    assert.equal(after.status === 'won', isLost);
    if (isFull && !isLost) assert.equal(after.status, 'draw');
  };
  return { movesOf, checkResult };
}

test('each board has its usual points, lines and mills', () => {
  const count = (rule: Rule) => {
    const { points, mills, neighbors, pieces } = layouts[rule];
    const links = neighbors.join().split(',').map(Number);
    const steps = links.reduce((sum, mask) => sum + mask.toString(2).replaceAll('0', '').length, 0);
    return [pieces, points.length, mills.length, steps / 2];
  };
  assert.deepEqual(count('nine'), [9, 24, 16, 32]);
  assert.deepEqual(count('grounded'), [9, 24, 16, 32]);
  assert.deepEqual(count('six'), [6, 16, 8, 20]);
  assert.deepEqual(count('twelve'), [12, 24, 20, 40]);
});

test('random games allow the same moves and end the same way as the rules written a second time', () => {
  for (const rule of rules) {
    const { movesOf, checkResult } = plainRules(rule);
    for (let seed = 1; seed <= 60; seed++) {
      const random = createRandom(seed);
      let game = createGame(rule);
      while (game.status === 'playing' && game.moves.length < 160) {
        const open = [...legalMoves(game)].sort((a, b) => a - b);
        assert.deepEqual(
          open,
          movesOf(game).sort((a, b) => a - b),
          `${rule} ${seed} ${game.moves}`,
        );
        const step = open[Math.floor(random() * open.length)];
        const side = game.turn;
        game = playMove(game, step);
        checkResult(game, step, side);
      }
    }
  }
});

test('a mill takes one piece, and the same side then ends its turn', () => {
  let game = replay('nine', [0, 8, 1, 10].map(place));
  assert.equal(phaseOf(game), 'place');
  game = playMove(game, place(2));
  assert.equal(phaseOf(game), 'take');
  assert.equal(game.turn, 1);
  assert.deepEqual(millPoints(game, 2), [0, 1, 2]);
  assert.throws(() => playMove(game, place(5)), /may be taken/);
  assert.throws(() => playMove(game, take(0)), /may be taken/);
  game = playMove(game, take(8));
  assert.equal(game.turn, 2);
  assert.deepEqual(scoreOf(game), [9, 8]);
  assert.equal(ownerOf(game, 8), null);
  assert.equal(turnCountOf(game, 1), 3);
});

test('two mills at once still take only one piece', () => {
  // Point 1 completes the top side (0, 1, 2) and the upper center line (1, 9, 17).
  let game = position('grounded', [0, 2, 9, 17, 12], [4, 5, 7, 11, 20]);
  game = { ...game, hand: { 1: 1, 2: 1 } };
  game = playMove(game, place(1));
  assert.deepEqual(
    [...millPoints(game, 1)].sort((a, b) => a - b),
    [0, 1, 2, 9, 17],
  );
  game = playMove(game, take(4));
  assert.equal(game.turn, 2);
});

test('a piece in a mill is safe unless every piece is in one', () => {
  const taking = (second: number[]) =>
    legalMoves({ ...position('nine', [8, 9, 10, 20], second), isTaking: true }).map(
      (step) => readStep(step).from,
    );
  assert.deepEqual(taking([4, 5, 6, 0]), [0]);
  assert.deepEqual(taking([4, 5, 6]).toSorted(), [4, 5, 6]);
});

test('only a side with three pieces flies, and only where the rules have it', () => {
  const few = [0, 9, 20];
  const many = [2, 4, 6, 12];
  assert.equal(phaseOf(position('nine', few, many)), 'fly');
  assert.equal(targets(position('nine', few, many), 0).length, 24 - 7);
  assert.equal(phaseOf(position('grounded', few, many)), 'move');
  assert.deepEqual(targets(position('grounded', few, many), 0), [1, 7]);
  assert.equal(phaseOf(position('nine', few, many, 2)), 'move');
  assert.equal(phaseOf(position('six', [0, 9, 12], [2, 4, 6, 14])), 'move');
});

test('diagonal lines exist only with twelve pieces', () => {
  const [first, second] = [
    [0, 12, 20, 22],
    [2, 4, 6, 14],
  ];
  assert.deepEqual(targets(position('twelve', first, second), 0), [1, 7, 8]);
  assert.deepEqual(targets(position('nine', first, second), 0), [1, 7]);
});

test('a side loses with two pieces left or without a move', () => {
  const short = playMove({ ...position('nine', [0, 1, 2, 12], [8, 20, 22]), isTaking: true }, take(20));
  assert.equal(short.status, 'won');
  assert.equal(winnerOf(short), 1);
  assert.deepEqual(legalMoves(short), []);
  assert.throws(() => playMove(short, move(8, 9)), /finished/);
  // The corner pieces of side 2 are shut in by the last move.
  const shut = playMove(position('grounded', [1, 7, 5, 11, 9], [0, 2, 4, 6]), move(11, 3));
  assert.equal(shut.status, 'won');
  assert.equal(winnerOf(shut), 1);
});

test('a game is a tie on the third repeat, after 50 quiet moves each, and on a full board', () => {
  let game = position('grounded', [0, 10, 12, 20], [4, 6, 17, 15]);
  const cycle = [move(0, 1), move(4, 5), move(1, 0), move(5, 4)];
  const states = [...cycle, ...cycle, ...cycle].reduce<GameState[]>((all, step) => {
    if (game.status === 'playing') all.push((game = playMove(game, step)));
    return all;
  }, []);
  assert.equal(states.at(-1)!.status, 'draw');
  assert.equal(states.length, 9);

  const quiet = {
    ...position('grounded', [0, 10], [4, 6]),
    masks: { 1: bits([0, 10, 12]), 2: bits([4, 6, 17]) },
  };
  const almost = { ...quiet, seen: Array.from({ length: 100 }, (_, index) => `old ${index}`) };
  assert.equal(playMove(almost, move(0, 1)).status, 'draw');
  assert.equal(playMove({ ...almost, seen: almost.seen.slice(1) }, move(0, 1)).status, 'playing');

  const all = Array.from({ length: 24 }, (_, point) => point);
  const isFirst = (point: number) =>
    [0, 1, 1, 0, 0, 1, 1, 0][point % 8] === (point < 8 || point > 15 ? 0 : 1);
  const first = all.filter(isFirst);
  assert.equal(first.length, 12);
  const free = first.at(-1)!;
  const last = {
    ...position(
      'twelve',
      first.slice(0, -1),
      all.filter((point) => !isFirst(point)),
    ),
    hand: { 1: 1, 2: 0 },
  };
  assert.equal(playMove(last, place(free)).status, 'draw');
});

test('impossible steps and unknown rules are refused', () => {
  const game = createGame('six');
  for (const step of [place(16), place(-1), 0.5, Number.NaN, take(0), move(0, 1), 1e9]) {
    assert.throws(() => playMove(game, step), String(step));
  }
  assert.throws(() => playMove(playMove(game, place(3)), place(3)));
  assert.throws(() => createGame('house' as Rule), RangeError);
});

test('every step has one number', () => {
  const steps = [
    ...Array.from({ length: 24 }, (_, to) => ({ from: null, to })),
    ...Array.from({ length: 24 }, (_, from) => ({ from, to: null })),
    ...Array.from({ length: 576 }, (_, both) => ({ from: Math.floor(both / 24), to: both % 24 })),
  ];
  assert.equal(new Set(steps.map(stepOf)).size, steps.length);
  for (const step of steps) assert.deepEqual(readStep(stepOf(step)), step);
});

test('links carry a game and refuse anything else', () => {
  for (const rule of rules) {
    const game = wholeGame(rule, 3);
    assert.deepEqual(readMoves(moveFragment(game)), game);
  }
  assert.equal(moveFragment(createGame('nine')), '');
  const link = (value: unknown) => readMoves('#g=' + encodeLinkState(value));
  assert.equal(link({ r: 0, m: [0, 0] }), null);
  assert.equal(link({ r: 9, m: [0] }), null);
  assert.equal(link({ r: 0, m: ['0'] }), null);
  assert.equal(link({ r: 0, m: [] }), null);
  assert.equal(link({ r: 0, m: Array(MAX_LINK_MOVES + 1).fill(0) }), null);
  assert.equal(readMoves('#g=v1.broken'), null);
});

test('the computer repeats itself for a seed and leaves the game as it was', () => {
  const game = replay('nine', [0, 8, 1, 10].map(place));
  const before = JSON.stringify(game);
  for (const level of ['easy', 'medium', 'hard'] as const) {
    assert.equal(chooseMove(game, level, 9), chooseMove(game, level, 9));
  }
  assert.equal(JSON.stringify(game), before);
  assert.throws(() => chooseMove(wholeGame('six', 2), 'easy', 1), /finished/);
});

test('medium and hard close a mill, block one, and win when they can', () => {
  for (const level of ['medium', 'hard'] as const) {
    for (const seed of [1, 2, 3, 4]) {
      // Both sides have two in a row; waiting would let the other side close first.
      const closing = replay('nine', [0, 12, 1, 13].map(place));
      assert.equal(chooseMove(closing, level, seed), place(2), `${level} closes a mill`);
      const blocking = replay('nine', [0, 12, 1].map(place));
      assert.equal(chooseMove(blocking, level, seed), place(2), `${level} blocks a mill`);
      const winning = position('nine', [0, 1, 3, 12], [9, 20, 22]);
      assert.equal(chooseMove(winning, level, seed), move(3, 2), `${level} wins`);
    }
  }
});

test('a losing side takes a tie it can have at once', () => {
  // Side 2 is far behind, and one of its moves brings a position back for the third time.
  const game = position('grounded', [1, 3, 5, 9, 11, 21, 23], [4, 13, 15], 2);
  const [tie] = legalMoves(game).filter((step) => readStep(step).to !== null);
  const after = playMove(game, tie);
  const twice = { ...game, seen: [after.seen.at(-1)!, after.seen.at(-1)!] };
  assert.equal(playMove(twice, tie).status, 'draw');
  for (const seed of [1, 2, 3]) assert.equal(chooseMove(twice, 'hard', seed), tie);
});

test('higher levels win most games, whoever starts', () => {
  for (const [strong, weak, games] of [
    ['medium', 'easy', 8],
    ['hard', 'medium', 4],
  ] as const) {
    for (const rule of rules) {
      let points = 0;
      for (let seed = 1; seed <= games; seed++) {
        const side: Side = seed % 2 ? 1 : 2;
        const game = wholeGame(rule, seed, side === 1 ? strong : weak, side === 1 ? weak : strong);
        points += game.status === 'draw' ? 0.5 : winnerOf(game) === side ? 1 : 0;
      }
      assert.ok(points > games / 2, `${strong} against ${weak}, ${rule}: ${points} of ${games}`);
    }
  }
});

test('every locale names the four sets of rules and the four instructions differently', () => {
  const folder = 'src/apps/nine-mens-morris/locales';
  const files = readdirSync(folder);
  assert.equal(files.length, locales.length);
  for (const file of files) {
    const { title, description, faqs, ui } = JSON.parse(readFileSync(`${folder}/${file}`, 'utf8'));
    assert.ok(title.length <= 65, `${file}: ${title}`);
    assert.ok(description.length <= 170, `${file}: ${description.length} characters`);
    assert.equal(new Set(rules.map((rule) => ui[rule])).size, rules.length, file);
    const hints = [ui.placeHint, ui.moveHint, ui.flyHint, ui.takeHint];
    assert.equal(new Set(hints).size, 4, file);
    assert.ok(faqs[1].a.includes(ui.grounded), `${file}: the answer about flying names the option`);
  }
});
