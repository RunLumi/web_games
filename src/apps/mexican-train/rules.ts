import { createRandom } from '../../lib/game/random.ts';

/**
 * Mexican Train dominoes. A round is a pure function of its set, its station double, its seed and the
 * moves made, so the view, the computer, the tests and the agent tool all play by the same code.
 */
export type SetSize = 9 | 12;
export const sets: readonly SetSize[] = [9, 12];
export type Length = 'short' | 'full';
export const lengths: readonly Length[] = ['short', 'full'];
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const SHORT_ROUNDS = 4;

/** The double-twelve set, ordered so that the double-nine set is its first 55 tiles. */
export const tiles: readonly (readonly [number, number])[] = Array.from({ length: 13 }, (_, high) =>
  Array.from({ length: high + 1 }, (_, low) => [low, high] as const),
).flat();

export const tileId = (a: number, b: number) => {
  const high = Math.max(a, b);
  return (high * (high + 1)) / 2 + Math.min(a, b);
};
export const isDouble = (tile: number) => tiles[tile][0] === tiles[tile][1];
export const pipsOf = (tile: number) => tiles[tile][0] + tiles[tile][1];
export const pipsIn = (hand: readonly number[]) => hand.reduce((sum, tile) => sum + pipsOf(tile), 0);
export const holds = (tile: number, value: number) => tiles[tile].includes(value);
export const otherValue = (tile: number, value: number) =>
  tiles[tile][0] === value ? tiles[tile][1] : tiles[tile][0];
export const tilesIn = (set: SetSize) => ((set + 1) * (set + 2)) / 2;

/** One round for each double of the set, or the first four from the highest. */
export const roundsIn = (set: SetSize, length: Length) => (length === 'short' ? SHORT_ROUNDS : set + 1);
/** The station of a round, counting from 0: the highest double first, then one lower each time. */
export const engineOf = (set: SetSize, round: number) => set - round;
/** Fifteen tiles each with a double-twelve; with a double-nine twelve, eleven or ten. */
export const handSize = (set: SetSize, players: number) => (set === 12 ? 15 : 14 - players);

/** A tile lying on a train. `a` faces the station. */
export type Placed = { tile: number; a: number; b: number };
/** `isOpen` is the marker: others may play on this train. The Mexican train is always open. */
export type Train = { tiles: readonly Placed[]; isOpen: boolean };

/** A move is a tile on a train, or drawing, or passing. The Mexican train comes after the players'. */
export const DRAW = 1000;
export const PASS = 1001;
const PER_TILE = 8;
export const playMove = (tile: number, train: number) => tile * PER_TILE + train;
export const isPlay = (move: number) =>
  Number.isInteger(move) &&
  move >= 0 &&
  move < tiles.length * PER_TILE &&
  move % PER_TILE <= MAX_PLAYERS;
export const tileOf = (move: number) => Math.floor(move / PER_TILE);
export const trainOf = (move: number) => move % PER_TILE;

export type Action = { seat: number; move: number };
export type Result = { winner: number | null; isBlocked: boolean };

export type Table = {
  engine: number;
  /** One train for each player, then the Mexican train. */
  trains: readonly Train[];
  /** The train that ends in a double nobody has covered yet, or null. */
  double: number | null;
};

export type Round = Table & {
  set: SetSize;
  players: number;
  seed: number;
  starter: number;
  hands: readonly (readonly number[])[];
  /** Tiles nobody holds yet. A draw takes the last one. */
  boneyard: readonly number[];
  turn: number;
  /** The player to move has already drawn this turn. */
  hasDrawn: boolean;
  /** Passes in a row. */
  passes: number;
  last: Action | null;
  result: Result | null;
};

export const endValue = ({ trains, engine }: Table, train: number) =>
  trains[train].tiles.at(-1)?.b ?? engine;

/** The trains this player may lay a tile on. An uncovered double must be covered first. */
export function targets({ trains, double }: Table, seat: number): number[] {
  if (double !== null) return [double];
  const mexican = trains.length - 1;
  return trains.flatMap((train, index) =>
    index === seat || index === mexican || train.isOpen ? [index] : [],
  );
}

/** Every way this hand can put a tile on the table. */
export function legalPlays(hand: readonly number[], table: Table, seat: number): number[] {
  const open = targets(table, seat).map((train) => [train, endValue(table, train)] as const);
  return hand.flatMap((tile) =>
    open.filter(([, value]) => holds(tile, value)).map(([train]) => playMove(tile, train)),
  );
}

/** Plays if there are any. Without one, draw once while there is something to draw, or else pass. */
export function legalMoves(round: Round): number[] {
  if (round.result) return [];
  const plays = legalPlays(round.hands[round.turn], round, round.turn);
  if (plays.length) return plays;
  return !round.hasDrawn && round.boneyard.length ? [DRAW] : [PASS];
}

const byId = (a: number, b: number) => a - b;
const withItem = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((old, at) => (at === index ? item : old));

export function dealRound(
  set: SetSize,
  players: number,
  engine: number,
  seed: number,
  starter = 0,
): Round {
  if (!sets.includes(set)) throw new RangeError('Unknown set.');
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS) {
    throw new RangeError(`There are ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
  }
  if (!Number.isInteger(engine) || engine < 0 || engine > set) throw new RangeError('Unknown station.');
  if (!Number.isInteger(starter) || starter < 0 || starter >= players) {
    throw new RangeError('Unknown first player.');
  }
  const random = createRandom(seed);
  const station = tileId(engine, engine);
  const order = Array.from({ length: tilesIn(set) }, (_, tile) => tile).filter(
    (tile) => tile !== station,
  );
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const size = handSize(set, players);
  const hands = Array.from({ length: players }, (_, seat) =>
    order.slice(seat * size, (seat + 1) * size).sort(byId),
  );
  return {
    set,
    players,
    engine,
    seed,
    starter,
    hands,
    boneyard: order.slice(players * size),
    trains: Array.from({ length: players + 1 }, (_, index) => ({
      tiles: [],
      isOpen: index === players,
    })),
    double: null,
    turn: starter,
    hasDrawn: false,
    passes: 0,
    last: null,
    result: null,
  };
}

/** Whether any tile with this number is still in a hand or in the boneyard. */
const isLeft = (round: Pick<Round, 'hands' | 'boneyard'>, value: number) =>
  round.boneyard.some((tile) => holds(tile, value)) ||
  round.hands.some((hand) => hand.some((tile) => holds(tile, value)));

const isBlocked = (round: Round) =>
  !round.boneyard.length &&
  round.passes >= round.players &&
  round.hands.every((hand, seat) => !legalPlays(hand, round, seat).length);

/** The round after one move of the player to move. */
export function play(round: Round, move: number): Round {
  const { turn, hands, boneyard, trains, players } = round;
  if (round.result) throw new RangeError('The round is over.');
  if (!legalMoves(round).includes(move)) throw new RangeError('That move is not allowed now.');
  const next = (turn + 1) % players;
  const last = { seat: turn, move };

  if (move === DRAW) {
    return {
      ...round,
      hands: withItem(hands, turn, [...hands[turn], boneyard[boneyard.length - 1]].sort(byId)),
      boneyard: boneyard.slice(0, -1),
      hasDrawn: true,
      last,
    };
  }
  if (move === PASS) {
    // Who cannot play puts the marker on their own train.
    const passed: Round = {
      ...round,
      trains: withItem(trains, turn, { ...trains[turn], isOpen: true }),
      turn: next,
      hasDrawn: false,
      passes: round.passes + 1,
      last,
    };
    return isBlocked(passed) ? { ...passed, result: { winner: null, isBlocked: true } } : passed;
  }

  const tile = tileOf(move);
  const train = trainOf(move);
  const value = endValue(round, train);
  const laid = { tile, a: value, b: otherValue(tile, value) };
  const left = hands[turn].filter((held) => held !== tile);
  const played: Round = {
    ...round,
    hands: withItem(hands, turn, left),
    // Playing on your own train takes your marker off.
    trains: withItem(trains, train, {
      tiles: [...trains[train].tiles, laid],
      isOpen: train === turn ? false : trains[train].isOpen,
    }),
    hasDrawn: false,
    passes: 0,
    last,
  };
  if (!left.length) {
    return { ...played, double: null, result: { winner: turn, isBlocked: false } };
  }
  // A double is covered at once by the one who laid it, unless no tile could cover it.
  if (isDouble(tile) && isLeft(played, laid.b)) {
    return { ...played, double: train };
  }
  return { ...played, double: null, turn: next };
}

/** All that one player is allowed to know. The computer is given nothing else. */
export type View = Table & {
  set: SetSize;
  players: number;
  seat: number;
  hand: readonly number[];
  hasDrawn: boolean;
  /** How many tiles each player holds. */
  counts: readonly number[];
  /** How many tiles are left to draw. */
  stock: number;
};

export const viewOf = (round: Round, seat = round.turn): View => ({
  set: round.set,
  players: round.players,
  seat,
  hand: round.hands[seat],
  engine: round.engine,
  trains: round.trains,
  double: round.double,
  hasDrawn: round.hasDrawn,
  counts: round.hands.map((hand) => hand.length),
  stock: round.boneyard.length,
});

/** The pips each player was left holding when the round ended. */
export const pipsLeft = (round: Round): number[] => round.hands.map(pipsIn);

/** The totals after the rounds so far. */
export const totalsOf = (scores: readonly (readonly number[])[], players: number): number[] =>
  Array.from({ length: players }, (_, seat) => scores.reduce((sum, round) => sum + round[seat], 0));

/** Who has the fewest points: the winner, or everybody tied for it. */
export function lowest(totals: readonly number[]): number[] {
  const best = Math.min(...totals);
  return totals.flatMap((total, seat) => (total === best ? [seat] : []));
}
