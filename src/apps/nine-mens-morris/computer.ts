import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Level } from '../../lib/game/turns.ts';
import {
  allPoints,
  countBits,
  isMill,
  layouts,
  pointsIn,
  reachOf,
  takeable,
  type Layout,
} from './layout.ts';
import { legalMoves, playMove, readStep, type GameState } from './rules.ts';

/**
 * Limits count positions, not time, so a move depends only on the board, the level and the seed.
 * Moves within `variety` of each other count as equally good, so a won game cannot be repeated move
 * for move. `careless` is how often the level plays without looking at all.
 */
const limits = {
  easy: { depth: 1, positions: 2_000, variety: 40, careless: 0.35 },
  medium: { depth: 3, positions: 15_000, variety: 8, careless: 0 },
  hard: { depth: 40, positions: 250_000, variety: 3, careless: 0 },
} as const;

const WIN = 1_000_000;
const PIECE = 100;
const MILL = 14;
/** Two in a line with the third point empty. */
const OPEN_PAIR = 10;
const FREEDOM = 2;

/** Pieces on the board and in hand, seen from the side that is to move. */
type Position = { own: number; other: number; ownHand: number; otherHand: number };
type Search = { layout: Layout; positions: number; stopAt: number };

function shapeOf({ mills, neighbors }: Layout, own: number, other: number): number {
  let value = 0;
  for (const mill of mills) {
    if (other & mill) continue;
    const held = countBits(own & mill);
    if (held === 3) value += MILL;
    else if (held === 2) value += OPEN_PAIR;
  }
  let near = 0;
  for (let rest = own; rest; rest &= rest - 1) near |= neighbors[31 - Math.clz32(rest & -rest)];
  return value + FREEDOM * countBits(near & ~(own | other));
}

const valueOf = (layout: Layout, { own, other, ownHand, otherHand }: Position): number =>
  PIECE * (countBits(own) + ownHand - countBits(other) - otherHand) +
  shapeOf(layout, own, other) -
  shapeOf(layout, other, own);

/** Every position the side to move can reach, seen from the other side. Mills come first. */
function repliesTo(layout: Layout, { own, other, ownHand, otherHand }: Position): Position[] {
  const empty = allPoints(layout) & ~(own | other);
  const mills: Position[] = [];
  const quiet: Position[] = [];
  const hand = ownHand > 0 ? ownHand - 1 : 0;
  const land = (lifted: number, targets: number) => {
    for (let rest = targets; rest; rest &= rest - 1) {
      const to = 31 - Math.clz32(rest & -rest);
      const moved = lifted | (1 << to);
      if (!other || !isMill(layout, moved, to)) {
        quiet.push({ own: other, other: moved, ownHand: otherHand, otherHand: hand });
        continue;
      }
      for (let open = takeable(layout, other); open; open &= open - 1) {
        const left = other & ~(open & -open);
        mills.push({ own: left, other: moved, ownHand: otherHand, otherHand: hand });
      }
    }
  };
  if (ownHand > 0) land(own, empty);
  else {
    for (const from of pointsIn(own)) land(own & ~(1 << from), reachOf(layout, own, empty, from));
  }
  return [...mills, ...quiet];
}

/** How good the position is for the side to move. `ply` prefers a quick win to a slow one. */
function bestValue(
  search: Search,
  position: Position,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
): number {
  const { layout } = search;
  const { own, other, ownHand } = position;
  search.positions++;
  if (countBits(own) + ownHand < 3) return ply - WIN;
  if ((own | other) === allPoints(layout)) return 0;
  if (depth <= 0 || search.positions >= search.stopAt) return valueOf(layout, position);
  const replies = repliesTo(layout, position);
  if (!replies.length) return ply - WIN;
  let best = -Infinity;
  for (const reply of replies) {
    const value = -bestValue(search, reply, depth - 1, ply + 1, -beta, -Math.max(alpha, best));
    best = Math.max(best, value);
    if (best >= beta || search.positions >= search.stopAt) break;
  }
  return best;
}

/** The positions a step can lead to: several when it makes a mill, one for each piece to take. */
function outcomesOf(
  game: GameState,
  step: number,
): { positions: Position[]; isRepeat: boolean; isTie: boolean } {
  const after = playMove(game, step);
  const ends = after.isTaking ? legalMoves(after).map((take) => playMove(after, take)) : [after];
  const other = otherSide(game.turn);
  return {
    positions: ends.map(({ masks, hand }) => ({
      own: masks[other],
      other: masks[game.turn],
      ownHand: hand[other],
      otherHand: hand[game.turn],
    })),
    isTie: after.status === 'draw',
    isRepeat: readStep(step).to !== null && game.seen.includes(after.seen.at(-1)!) && !after.isTaking,
  };
}

function searchedStep(game: GameState, level: Level, random: () => number): number {
  const { depth: maxDepth, positions: stopAt, variety } = limits[level];
  const search: Search = { layout: layouts[game.rule], positions: 0, stopAt };
  let ranked = legalMoves(game).map((step) => ({
    step,
    value: 0,
    bonus: random() * variety,
    ...outcomesOf(game, step),
  }));
  ranked.sort((a, b) => b.positions.length - a.positions.length);
  for (let depth = 1; depth <= maxDepth; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const option of ranked) {
      let found = option.isTie ? 0 : -Infinity;
      for (const position of option.isTie ? [] : option.positions) {
        const floor = Math.max(found, best - option.bonus);
        found = Math.max(found, -bestValue(search, position, depth - 1, 0, -Infinity, -floor));
      }
      if (search.positions >= stopAt) break;
      const value = (option.isRepeat ? Math.min(found, 0) : found) + option.bonus;
      scored.push({ ...option, value });
      best = Math.max(best, value);
    }
    // An unfinished round has not compared every move, so the last full one decides.
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
    if (Math.abs(ranked[0].value) > WIN / 2) break;
  }
  return ranked[0].step;
}

/** Choose a step for the side to move. The same board, level and seed give the same step. */
export function chooseMove(game: GameState, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const random = createRandom((seed ^ Math.imul(game.moves.length + 1, 0x9e3779b1)) >>> 0);
  const open = legalMoves(game);
  if (open.length === 1) return open[0];
  if (random() < limits[level].careless) return open[Math.floor(random() * open.length)];
  return searchedStep(game, level, random);
}
