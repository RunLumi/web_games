import { createRandom } from '../../lib/game/random.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import {
  DRAW,
  endValue,
  holds,
  isDouble,
  isPlay,
  legalPlays,
  otherValue,
  PASS,
  pipsIn,
  pipsOf,
  tileOf,
  trainOf,
  type View,
} from './rules.ts';

/** The search for the longest train stops after this many steps, so a large hand never stalls. */
const BUDGET = 20_000;
/** More than the pips any train can hold, so that one more tile always counts for more. */
const ONE_TILE = 10_000;

/**
 * The tiles of this hand, in the order to lay them, that make the longest train from `start`, and of
 * the longest the heaviest. The rest are tiles to get rid of elsewhere.
 */
export function longestChain(hand: readonly number[], start: number): number[] {
  // Doubles and heavy tiles first, so that a cut-off search still keeps them.
  const order = [...hand].sort(
    (a, b) => Number(isDouble(b)) - Number(isDouble(a)) || pipsOf(b) - pipsOf(a),
  );
  const used = new Set<number>();
  const path: number[] = [];
  let best: number[] = [];
  let bestWorth = 0;
  let steps = 0;
  const walk = (end: number, worth: number) => {
    if (worth > bestWorth) {
      best = [...path];
      bestWorth = worth;
    }
    if (++steps > BUDGET) return;
    for (const tile of order) {
      if (used.has(tile) || !holds(tile, end)) continue;
      used.add(tile);
      path.push(tile);
      walk(otherValue(tile, end), worth + ONE_TILE + pipsOf(tile));
      used.delete(tile);
      path.pop();
    }
  };
  walk(start, 0);
  return best;
}

const movesOf = (view: View): number[] => {
  const plays = legalPlays(view.hand, view, view.seat);
  if (plays.length) return plays;
  return [!view.hasDrawn && view.stock ? DRAW : PASS];
};

const best = (moves: readonly number[], score: (move: number) => number) => {
  let choice = moves[0];
  let highest = -Infinity;
  for (const move of moves) {
    const value = score(move);
    if (value > highest) {
      highest = value;
      choice = move;
    }
  }
  return choice;
};

const without = (hand: readonly number[], tile: number) => hand.filter((other) => other !== tile);

/** A double is a risk to whoever cannot cover it. */
function doubleWorth(view: View, move: number): number {
  const tile = tileOf(move);
  if (!isDouble(tile)) return 0;
  const value = otherValue(tile, endValue(view, trainOf(move)));
  return without(view.hand, tile).some((other) => holds(other, value)) ? 7 : -9;
}

/** Shed heavy tiles, take the marker off, and keep one's own train for tiles that only fit there. */
function greedyScore(view: View, move: number): number {
  const own = trainOf(move) === view.seat;
  return (
    pipsOf(tileOf(move)) + (own ? (view.trains[view.seat].isOpen ? 12 : 0) : 6) + doubleWorth(view, move)
  );
}

/** Play the tile that leaves the hand able to lay the most on its own train. */
function chainScore(view: View, move: number): number {
  const tile = tileOf(move);
  const rest = without(view.hand, tile);
  if (!rest.length) return Infinity;
  const own = trainOf(move) === view.seat;
  const ownEnd = own ? otherValue(tile, endValue(view, view.seat)) : endValue(view, view.seat);
  const chain = longestChain(rest, ownEnd);
  const deadPips = pipsIn(rest) - pipsIn(chain);
  const deadTiles = rest.length - chain.length;
  // Somebody is nearly out: what is left in the hand soon counts, so heavy tiles go first.
  const isNearlyOut = view.counts.some((count, seat) => seat !== view.seat && count <= 2);
  return (
    pipsOf(tile) * (isNearlyOut ? 2 : 1) -
    deadPips * 0.5 -
    deadTiles * 5 +
    (own && view.trains[view.seat].isOpen ? 12 : 0) +
    doubleWorth(view, move)
  );
}

export function chooseMove(view: View, level: Level, seed: number): number {
  const moves = movesOf(view);
  if (moves.length === 1) return moves[0];
  if (level === levels[0]) {
    // The same position in the same deal always gets the same answer, so a shared deal is fair.
    const onTable = view.trains.reduce((sum, train) => sum + train.tiles.length, 0);
    const random = createRandom(
      (seed ^ Math.imul(onTable * 97 + view.seat * 13 + view.hand.length, 0x9e3779b1)) >>> 0,
    );
    return moves[Math.floor(random() * moves.length)];
  }
  if (level === levels[1]) return best(moves, (move) => greedyScore(view, move));
  return best(moves, (move) => chainScore(view, move));
}

/** Why the hard computer would make a move, in the words the page can say. */
export type Why = 'only' | 'cover' | 'marker' | 'chain' | 'spare' | 'double' | 'heavy';

export function advise(view: View): { move: number; why: Why | null } {
  const move = chooseMove(view, 'hard', 0);
  if (!isPlay(move)) return { move, why: null };
  const moves = movesOf(view);
  const tile = tileOf(move);
  const chain = longestChain(view.hand, endValue(view, view.seat));
  const own = trainOf(move) === view.seat;
  const canCover = () =>
    isDouble(tile) &&
    without(view.hand, tile).some((other) =>
      holds(other, otherValue(tile, endValue(view, trainOf(move)))),
    );
  const why: Why | null =
    moves.length === 1
      ? 'only'
      : view.double !== null
        ? 'cover'
        : own && view.trains[view.seat].isOpen
          ? 'marker'
          : own && chain[0] === tile
            ? 'chain'
            : chain.length && !chain.includes(tile)
              ? 'spare'
              : canCover()
                ? 'double'
                : pipsOf(tile) > 0
                  ? 'heavy'
                  : null;
  return { move, why };
}
