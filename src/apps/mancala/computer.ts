import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Level, type Side } from '../../lib/game/turns.ts';
import {
  legalMoves,
  pitsOf,
  playMove,
  sow,
  STONES,
  storeOf,
  sweep,
  type GameState,
  type Rule,
} from './rules.ts';

/**
 * Limits count positions, not time, so a move depends only on the board, the level and the seed.
 * Moves within `variety` stones of each other count as equally good, so a won game cannot be repeated
 * move for move.
 *
 * Avalanche gets short limits on purpose. There a deep search finds one long chain of extra turns and
 * takes 35 of the 48 stones before the other player has moved at all. `careless` is how often the level
 * misses its extra turns.
 */
const limits = {
  capture: {
    medium: { depth: 2, positions: 4_000, variety: 1.5, careless: 0 },
    hard: { depth: 40, positions: 150_000, variety: 0.5, careless: 0 },
  },
  avalanche: {
    medium: { depth: 2, positions: 4_000, variety: 0.5, careless: 0.3 },
    hard: { depth: 2, positions: 4_000, variety: 0.5, careless: 0 },
  },
} as const;

/** How often the easy level sees a move that gives it another turn. */
const EASY_NOTICES_EXTRA_TURN = 0.4;
/** With more than half of the stones in store, the game is decided. */
const DECIDED = STONES / 2;
const WIN = 1_000;

type Search = { rule: Rule; positions: number; stopAt: number };

const leadOf = (board: readonly number[], side: Side) =>
  board[storeOf(side)] - board[storeOf(otherSide(side))];

/** How good the board is for `side`, in stones. A decided game outweighs any lead. */
function valueOf(board: readonly number[], side: Side): number {
  const lead = leadOf(board, side);
  if (board[storeOf(side)] > DECIDED) return WIN + lead;
  if (board[storeOf(otherSide(side))] > DECIDED) return lead - WIN;
  return lead;
}

const pits = { 1: [...pitsOf(1)].reverse(), 2: [...pitsOf(2)].reverse() } as const;

/** The value for `side` of playing `pit`, looking `depth` moves further. */
function valueOfMove(
  search: Search,
  board: readonly number[],
  pit: number,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const after = board.slice();
  const landed = sow(after, pit, side, search.rule);
  search.positions++;
  if (sweep(after)) return valueOf(after, side);
  return landed === storeOf(side)
    ? bestValue(search, after, side, depth, alpha, beta)
    : -bestValue(search, after, otherSide(side), depth, -beta, -alpha);
}

/** How good the board is for `side`, which is to move. */
function bestValue(
  search: Search,
  board: readonly number[],
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
): number {
  if (depth <= 0 || search.positions >= search.stopAt) return valueOf(board, side);
  let best = -Infinity;
  for (const pit of pits[side]) {
    if (!board[pit]) continue;
    const value = valueOfMove(search, board, pit, side, depth - 1, Math.max(alpha, best), beta);
    best = Math.max(best, value);
    if (best >= beta) break;
  }
  return best;
}

function searchedMove(game: GameState, level: 'medium' | 'hard', random: () => number): number {
  const { depth: maxDepth, positions, variety } = limits[game.rule][level];
  const search: Search = { rule: game.rule, positions: 0, stopAt: positions };
  let ranked = legalMoves(game)
    .toReversed()
    .map((pit) => ({ pit, value: 0, bonus: random() * variety }));
  for (let depth = 1; depth <= maxDepth; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const move of ranked) {
      const value =
        move.bonus +
        valueOfMove(search, game.board, move.pit, game.turn, depth - 1, best - move.bonus, Infinity);
      if (search.positions >= positions) break;
      scored.push({ ...move, value });
      best = Math.max(best, value);
    }
    // An unfinished round has not compared every move, so the last full one decides.
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
  }
  return ranked[0].pit;
}

/** A move that ends the turn, where there is one. */
function carelessMove(game: GameState, open: readonly number[], random: () => number): number {
  const ending = open.filter((pit) => !playMove(game, pit).again);
  const choices = ending.length ? ending : open;
  return choices[Math.floor(random() * choices.length)];
}

function easyMove(game: GameState, open: readonly number[], random: () => number): number {
  const again = open.filter((pit) => playMove(game, pit).again);
  const choices = again.length && random() < EASY_NOTICES_EXTRA_TURN ? again : open;
  return choices[Math.floor(random() * choices.length)];
}

/** Choose a pit for the side to move. The same board, level and seed give the same move. */
export function chooseMove(game: GameState, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const random = createRandom((seed ^ Math.imul(game.moves.length + 1, 0x9e3779b1)) >>> 0);
  const open = legalMoves(game);
  if (open.length === 1) return open[0];
  if (level === 'easy') return easyMove(game, open, random);
  if (random() < limits[game.rule][level].careless) return carelessMove(game, open, random);
  return searchedMove(game, level, random);
}
