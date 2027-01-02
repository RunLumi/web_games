import { createRandom } from '../../lib/game/random.ts';

/**
 * Dominoes with a double-six set. A round is a pure function of its rules, its seed and the moves
 * made, so the view, the computer, the tests and the agent tool all play by the same code.
 */
export type Rule = 'draw' | 'block' | 'fives';
export const rules: readonly Rule[] = ['draw', 'block', 'fives'];
/** A game runs over rounds until a player reaches this score. */
export const targets: Record<Rule, number> = { draw: 100, block: 100, fives: 150 };
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
/** Seven tiles each; five when three or four play a game with drawing, so that some are left. */
export const handSize = (rule: Rule, players: number) => (players > 2 && rule !== 'block' ? 5 : 7);

/** The 28 tiles. Everywhere else a tile is its position in this list. */
export const tiles: readonly (readonly [number, number])[] = Array.from({ length: 7 }, (_, low) =>
  Array.from({ length: 7 - low }, (_, index) => [low, low + index] as const),
).flat();

export const isDouble = (tile: number) => tiles[tile][0] === tiles[tile][1];
export const pipsOf = (tile: number) => tiles[tile][0] + tiles[tile][1];
export const pipsIn = (hand: readonly number[]) => hand.reduce((sum, tile) => sum + pipsOf(tile), 0);

export type End = 'left' | 'right' | 'up' | 'down';
export const ends: readonly End[] = ['left', 'right', 'up', 'down'];

/**
 * A tile on the table. `a` faces left, or the spinner; `b` faces right, or away from it. `at` is
 * how many tiles lay there before it, so the drawing can keep every tile where it was first put.
 */
export type Placed = { tile: number; a: number; b: number; at: number };

export type Table = {
  /** The line from left to right. */
  main: readonly Placed[];
  /** Where in `main` the first tile of the round lies. */
  root: number;
  /** Where in `main` the spinner lies, or -1. Only All Fives has one: its first double. */
  spinner: number;
  /** The two arms of the spinner, from it outwards. */
  up: readonly Placed[];
  down: readonly Placed[];
};

export const emptyTable: Table = { main: [], root: -1, spinner: -1, up: [], down: [] };

export type OpenEnd = { end: End; value: number };

/** Where a tile can be added, and the number it has to show there. Empty before the first tile. */
export function openEnds({ main, spinner, up, down }: Table): OpenEnd[] {
  if (!main.length) return [];
  const open: OpenEnd[] = [
    { end: 'left', value: main[0].a },
    { end: 'right', value: main[main.length - 1].b },
  ];
  // The short sides of the spinner open once a tile lies on both of its long sides.
  if (spinner > 0 && spinner < main.length - 1) {
    open.push({ end: 'up', value: up.at(-1)?.b ?? main[spinner].a });
    open.push({ end: 'down', value: down.at(-1)?.b ?? main[spinner].a });
  }
  return open;
}

/** The sum All Fives counts. A double at an end counts both halves; an empty arm counts nothing. */
export function endTotal({ main, up, down }: Table): number {
  if (!main.length) return 0;
  if (main.length === 1) return main[0].a + main[0].b;
  const counted = ({ tile }: Placed, value: number) => (isDouble(tile) ? 2 * value : value);
  const first = main[0];
  const last = main[main.length - 1];
  let total = counted(first, first.a) + counted(last, last.b);
  for (const arm of [up, down]) {
    const tip = arm.at(-1);
    if (tip) total += counted(tip, tip.b);
  }
  return total;
}

export const DRAW = 112;
export const PASS = 113;
export const playMove = (tile: number, end: End) => tile * 4 + ends.indexOf(end);
export const isPlay = (move: number) => Number.isInteger(move) && move >= 0 && move < DRAW;
export const tileOf = (move: number) => Math.floor(move / 4);
export const endOf = (move: number): End => ends[move % 4];

const otherValue = (tile: number, value: number) =>
  tiles[tile][0] === value ? tiles[tile][1] : tiles[tile][0];

/** Every way to put one of these tiles on the table. Anything may be led on an empty one. */
export function legalPlays(hand: readonly number[], table: Table): number[] {
  if (!table.main.length) return hand.map((tile) => playMove(tile, 'right'));
  const open = openEnds(table);
  return hand.flatMap((tile) =>
    open.filter(({ value }) => tiles[tile].includes(value)).map(({ end }) => playMove(tile, end)),
  );
}

/** Plays if there are any. Without one, draw while there is something to draw, or else pass. */
export function legalMoves(hand: readonly number[], table: Table, stock: number, rule: Rule): number[] {
  const plays = legalPlays(hand, table);
  if (plays.length) return plays;
  return rule !== 'block' && stock > 0 ? [DRAW] : [PASS];
}

/** The table after this tile is laid at this end. The move must be legal. */
export function place(table: Table, tile: number, end: End, rule: Rule): Table {
  const [low, high] = tiles[tile];
  const spins = rule === 'fives' && low === high && table.spinner < 0;
  const { main, root, spinner, up, down } = table;
  const at = main.length + up.length + down.length;
  if (!at) {
    return {
      ...emptyTable,
      main: [{ tile, a: low, b: high, at }],
      root: 0,
      spinner: spins ? 0 : -1,
    };
  }
  if (end === 'left') {
    const value = main[0].a;
    return {
      ...table,
      main: [{ tile, a: otherValue(tile, value), b: value, at }, ...main],
      root: root + 1,
      spinner: spins ? 0 : spinner < 0 ? -1 : spinner + 1,
    };
  }
  if (end === 'right') {
    const value = main[main.length - 1].b;
    return {
      ...table,
      main: [...main, { tile, a: value, b: otherValue(tile, value), at }],
      spinner: spins ? main.length : spinner,
    };
  }
  const arm = end === 'up' ? up : down;
  const value = arm.at(-1)?.b ?? main[spinner].a;
  return { ...table, [end]: [...arm, { tile, a: value, b: otherValue(tile, value), at }] };
}

/** What All Fives gives at once for laying a tile: the sum of the ends, when five divides it. */
export function playPoints(table: Table, move: number, rule: Rule): number {
  if (rule !== 'fives' || !isPlay(move)) return 0;
  const total = endTotal(place(table, tileOf(move), endOf(move), rule));
  return total % 5 === 0 ? total : 0;
}

export type Action = { seat: number; move: number; points: number };
/** `points` is what the winner of the round gets for the tiles left in the other hands. */
export type Result = { winner: number | null; isBlocked: boolean; points: number };

export type Round = {
  rule: Rule;
  seed: number;
  players: number;
  starter: number;
  hands: readonly (readonly number[])[];
  /** Tiles nobody holds yet. A draw takes the last one. */
  boneyard: readonly number[];
  table: Table;
  turn: number;
  /** Passes in a row. When everyone has passed, the round is blocked. */
  passes: number;
  /** The numbers each player showed not to hold, by passing. A draw clears them. */
  voids: readonly (readonly number[])[];
  /** What each player has scored in this round. */
  scored: readonly number[];
  last: Action | null;
  result: Result | null;
};

const byId = (a: number, b: number) => a - b;

export function dealRound(rule: Rule, players: number, seed: number, starter = 0): Round {
  if (!rules.includes(rule)) throw new RangeError('Unknown rules.');
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS) {
    throw new RangeError(`There are ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  }
  if (!Number.isInteger(starter) || starter < 0 || starter >= players) {
    throw new RangeError('Unknown first player.');
  }
  const random = createRandom(seed);
  const order = tiles.map((_, tile) => tile);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const size = handSize(rule, players);
  const hands = Array.from({ length: players }, (_, seat) =>
    order.slice(seat * size, (seat + 1) * size).sort(byId),
  );
  return {
    rule,
    seed,
    players,
    starter,
    hands,
    boneyard: order.slice(players * size),
    table: emptyTable,
    turn: starter,
    passes: 0,
    voids: hands.map(() => []),
    scored: hands.map(() => 0),
    last: null,
    result: null,
  };
}

/** All Fives counts in fives, also for the tiles left over. */
const counted = (points: number, rule: Rule) => (rule === 'fives' ? Math.round(points / 5) * 5 : points);

const withItem = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((old, at) => (at === index ? item : old));

function finish(round: Round, winner: number | null, isBlocked: boolean, points: number): Round {
  const scored =
    winner === null ? round.scored : withItem(round.scored, winner, round.scored[winner] + points);
  return { ...round, scored, result: { winner, isBlocked, points } };
}

/** Nobody can play: the lightest hand gets the other hands' pips, less its own. */
function block(round: Round): Round {
  const weights = round.hands.map(pipsIn);
  const least = Math.min(...weights);
  const lightest = weights.flatMap((weight, seat) => (weight === least ? [seat] : []));
  if (lightest.length > 1) return finish(round, null, true, 0);
  const others = weights.reduce((sum, weight) => sum + weight, 0) - least;
  return finish(round, lightest[0], true, counted(others - least, round.rule));
}

/** The round after one move of the player to move. */
export function play(round: Round, move: number): Round {
  const { rule, turn, hands, boneyard, table, players } = round;
  if (round.result) throw new RangeError('The round is over.');
  const hand = hands[turn];
  if (!legalMoves(hand, table, boneyard.length, rule).includes(move)) {
    throw new RangeError('That move is not allowed now.');
  }
  const next = (turn + 1) % players;
  const last = { seat: turn, move, points: 0 };
  if (move === DRAW) {
    return {
      ...round,
      hands: withItem(hands, turn, [...hand, boneyard[boneyard.length - 1]].sort(byId)),
      boneyard: boneyard.slice(0, -1),
      voids: withItem(round.voids, turn, []),
      passes: 0,
      last,
    };
  }
  if (move === PASS) {
    const shown = openEnds(table).map(({ value }) => value);
    const passed = {
      ...round,
      voids: withItem(round.voids, turn, [...new Set([...round.voids[turn], ...shown])]),
      passes: round.passes + 1,
      turn: next,
      last,
    };
    return passed.passes >= players ? block(passed) : passed;
  }
  const tile = tileOf(move);
  const points = playPoints(table, move, rule);
  const left = hand.filter((held) => held !== tile);
  const played: Round = {
    ...round,
    hands: withItem(hands, turn, left),
    table: place(table, tile, endOf(move), rule),
    scored: withItem(round.scored, turn, round.scored[turn] + points),
    passes: 0,
    turn: left.length ? next : turn,
    last: { ...last, points },
  };
  if (left.length) return played;
  const others = played.hands.reduce((sum, other) => sum + pipsIn(other), 0);
  return finish(played, turn, false, counted(others, rule));
}

/** All that one player is allowed to know. The computer is given nothing else. */
export type View = {
  rule: Rule;
  players: number;
  seat: number;
  hand: readonly number[];
  table: Table;
  /** How many tiles each player holds. */
  counts: readonly number[];
  /** How many tiles are left to draw. */
  stock: number;
  voids: readonly (readonly number[])[];
};

export const viewOf = (round: Round, seat = round.turn): View => ({
  rule: round.rule,
  players: round.players,
  seat,
  hand: round.hands[seat],
  table: round.table,
  counts: round.hands.map((hand) => hand.length),
  stock: round.boneyard.length,
  voids: round.voids,
});

/** The player who has won the game, once one alone leads at or past the target. */
export function gameWinner(scores: readonly number[], rule: Rule): number | null {
  const best = Math.max(...scores);
  if (best < targets[rule]) return null;
  const leaders = scores.flatMap((score, seat) => (score === best ? [seat] : []));
  return leaders.length === 1 ? leaders[0] : null;
}
