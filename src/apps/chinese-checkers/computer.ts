import { createRandom } from '../../lib/game/random.ts';
import type { Level } from '../../lib/game/turns.ts';
import { goalOf, layouts, type Layout, type Seat, type SeatCount } from './layout.ts';
import { isLateMove, moveOf, reachFrom, readMove, readRule, type GameState } from './rules.ts';

/**
 * Limits count moves, not time, so a choice depends only on the board, the level and the seed.
 * `ahead` is how many of its own moves a level plans, `width` how many it compares at each step.
 * `careless` is how often it plays any move that goes forward.
 */
const limits = {
  easy: { ahead: 1, width: 40, variety: 14, careless: 0.3, reads: 0 },
  medium: { ahead: 2, width: 10, variety: 5, careless: 0, reads: 0 },
  hard: { ahead: 4, width: 12, variety: 1.5, careless: 0, reads: 5 },
} as const;

const WIN = 100_000;

type Option = { from: number; to: number; gain: number };
type Board = {
  layout: Layout;
  isLeap: boolean;
  /** Changed in place while searching and always put back. */
  holes: Int8Array;
  /** Per seat, how far each hole is from done. Lower is better. */
  costs: readonly Float64Array[];
  /** Per seat, the total at which all marbles are home. */
  done: readonly number[];
  /** Per seat, the corner to fill. */
  goals: readonly (readonly number[])[];
  /** From now on a full corner with one own marble in it is enough. */
  isLate: boolean;
};

/** Steps to the far tip, a little more for marbles left behind or off to the side. */
function costOf(layout: Layout, goal: number): Float64Array {
  const home = (goal + 3) % 6;
  const left = layout.tipDistance[(goal + 2) % 6];
  const right = layout.tipDistance[(goal + 4) % 6];
  const inGoal = new Set(layout.corners[goal]);
  return Float64Array.from(layout.holes, (_, hole) => {
    const distance = layout.tipDistance[goal][hole];
    const isAside = !inGoal.has(hole) && layout.tipDistance[home][hole] >= layout.side;
    const aside = isAside ? Math.abs(left[hole] - right[hole]) : 0;
    return 10 * distance + 0.35 * distance * distance + 0.8 * aside;
  });
}

function boardOf(game: GameState): Board {
  const { style, seats } = readRule(game.rule);
  const layout = layouts[style];
  const goals = Array.from({ length: seats }, (_, index) =>
    goalOf(seats as SeatCount, (index + 1) as Seat),
  );
  const costs = goals.map((goal) => costOf(layout, goal));
  return {
    layout,
    isLeap: style === 'leap',
    holes: Int8Array.from(game.holes),
    goals: goals.map((goal) => layout.corners[goal]),
    isLate: isLateMove(game.rule, game.moves.length + 1),
    costs,
    done: goals.map((goal, index) =>
      layout.corners[goal].reduce((sum, hole) => sum + costs[index][hole], 0),
    ),
  };
}

/** The same test for a win as in the rules, on the board being searched. */
function isDone({ done, goals, holes, isLate }: Board, seat: number, cost: number): boolean {
  if (cost <= done[seat - 1] + 0.001) return true;
  const goal = goals[seat - 1];
  return isLate && goal.every((hole) => holes[hole]) && goal.some((hole) => holes[hole] === seat);
}

const totalCost = ({ holes, costs }: Board, seat: number): number =>
  holes.reduce((sum, owner, hole) => (owner === seat ? sum + costs[seat - 1][hole] : sum), 0);

/** The moves of a seat, best progress first. */
function optionsFor({ layout, isLeap, holes, costs }: Board, seat: number, width: number): Option[] {
  const cost = costs[seat - 1];
  const options: Option[] = [];
  for (let from = 0; from < holes.length; from++) {
    if (holes[from] !== seat) continue;
    for (const to of reachFrom(layout, isLeap, holes, from).keys()) {
      options.push({ from, to, gain: cost[from] - cost[to] });
    }
  }
  return options.sort((a, b) => b.gain - a.gain).slice(0, width);
}

function withMove<T>(
  { holes }: Board,
  { from, to }: Pick<Option, 'from' | 'to'>,
  seat: number,
  look: () => T,
): T {
  holes[from] = 0;
  holes[to] = seat;
  const found = look();
  holes[to] = 0;
  holes[from] = seat;
  return found;
}

/** The most progress a seat can plan in its next moves if the others stand still. */
function planned(board: Board, seat: number, cost: number, ahead: number, width: number): number {
  // Every turn saved at the end counts for more than any step.
  if (isDone(board, seat, cost)) return WIN * (ahead + 1);
  if (ahead === 0) return -cost;
  let best = -Infinity;
  for (const option of optionsFor(board, seat, width)) {
    const next = cost - option.gain;
    // The same progress now is worth a little more than later.
    const value = withMove(board, option, seat, () => planned(board, seat, next, ahead - 1, width));
    best = Math.max(best, value + 0.02 * option.gain);
  }
  return best === -Infinity ? -cost : best;
}

/** Two players: how far ahead the side to move is after both have played well. */
function duel(
  board: Board,
  seat: number,
  costs: readonly [number, number],
  depth: number,
  width: number,
  alpha: number,
  beta: number,
): number {
  const [own, other] = costs;
  // The side that has just moved may have finished.
  if (isDone(board, 3 - seat, other)) return -WIN - depth;
  if (depth === 0) return other - own;
  let best = -Infinity;
  for (const option of optionsFor(board, seat, width)) {
    const value = withMove(
      board,
      option,
      seat,
      () =>
        -duel(
          board,
          3 - seat,
          [other, own - option.gain],
          depth - 1,
          width,
          -beta,
          -Math.max(alpha, best),
        ),
    );
    best = Math.max(best, value);
    if (best >= beta) break;
  }
  return best === -Infinity ? other - own : best;
}

/** True once the two sides have passed each other, so neither can help or block any more. */
function hasParted({ holes, layout }: Board): boolean {
  const height = (seat: number) =>
    layout.holes.flatMap(({ z }, hole) => (holes[hole] === seat ? [z] : []));
  // Side 1 climbs from the bottom, side 2 comes down.
  return Math.max(...height(1)) < Math.min(...height(2)) - 1;
}

/** Choose a move for the seat to play. The same board, level and seed give the same move. */
export function chooseMove(game: GameState, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const random = createRandom((seed ^ Math.imul(game.moves.length + 1, 0x9e3779b1)) >>> 0);
  const { ahead, width, variety, careless, reads } = limits[level];
  const seat = game.turn;
  const board = boardOf(game);
  const { seats } = readRule(game.rule);
  const cost = totalCost(board, seat);
  const costs = board.costs.map((_, index) => totalCost(board, index + 1));
  const everything = optionsFor(board, seat, Infinity);
  // No level overlooks a win, or fills someone else's corner for them if it can help it.
  const winning = everything.find((option) =>
    withMove(board, option, seat, () => isDone(board, seat, cost - option.gain)),
  );
  if (winning) return moveOf(winning);
  const safe = everything.filter((option) =>
    withMove(board, option, seat, () =>
      costs.every((other, index) => index + 1 === seat || !isDone(board, index + 1, other)),
    ),
  );
  const all = safe.length ? safe : everything;
  const forward = all.filter(({ gain }) => gain > 0);
  if (forward.length && random() < careless) {
    return moveOf(forward[Math.floor(random() * forward.length)]);
  }
  const isDuel = seats === 2 && reads > 0 && !hasParted(board);
  const otherCost = isDuel ? costs[2 - seat] : 0;
  const last = game.moves.length >= seats ? readMove(game.moves[game.moves.length - seats]) : null;

  let chosen = all[0];
  let best = -Infinity;
  for (const option of all.slice(0, Math.max(width * 2, 24))) {
    const next = cost - option.gain;
    const found = withMove(board, option, seat, () =>
      isDuel
        ? -duel(board, 3 - seat, [otherCost, next], reads - 1, width, -Infinity, -(best - variety))
        : planned(board, seat, next, ahead - 1, width) + 0.02 * option.gain,
    );
    // Going straight back would repeat the position.
    const isBack = last !== null && last.from === option.to && last.to === option.from;
    const value = found + random() * variety - (isBack ? 8 : 0);
    if (value > best) {
      best = value;
      chosen = option;
    }
  }
  return moveOf(chosen);
}
