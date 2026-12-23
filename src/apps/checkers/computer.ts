import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Level, type Side } from '../../lib/game/turns.ts';
import {
  applyPath,
  isKing,
  isUsed,
  pathsFor,
  rules,
  ruleSets,
  sideOf,
  takeBack,
  type Path,
  type Rule,
  type Square,
} from './position.ts';
import { legalMoves, stepOf, type GameState } from './rules.ts';

/**
 * Limits count positions, not time, so a move depends only on the board, the level and the seed.
 * Moves within `variety` of each other count as equally good, so a won game cannot be repeated move
 * for move. `careless` is how often the level plays without looking at all.
 */
const limits = {
  easy: { depth: 1, positions: 2_000, variety: 60, careless: 0.35 },
  medium: { depth: 3, positions: 12_000, variety: 12, careless: 0 },
  hard: { depth: 40, positions: 120_000, variety: 5, careless: 0 },
} as const;

const WIN = 1_000_000;
const PIECE = 100;
const PER_ROW = 3;
const HOME_ROW = 8;
const CENTER = 4;
/** With this many pieces or fewer, a side that is ahead closes in instead of wandering. */
const ENDGAME_PIECES = 8;

type Values = { king: number; plain: Record<Side, Int16Array>; center: Int16Array };

function buildValues(rule: Rule): Values {
  const { size, flyingKings, emptyRowsBehind } = ruleSets[rule];
  const middle = (size - 1) / 2;
  const squares = Array.from({ length: size * size }, (_, cell) => cell);
  const centerOf = (cell: number) => {
    const fromMiddle = Math.max(
      Math.abs(Math.floor(cell / size) - middle),
      Math.abs((cell % size) - middle),
    );
    return isUsed(rule, cell) && fromMiddle < 2 ? CENTER : 0;
  };
  const plainOf = (side: Side) =>
    Int16Array.from(squares, (cell) => {
      const row = Math.floor(cell / size);
      const walked = side === 1 ? size - 1 - row : row;
      // Pieces that stay on the first row keep the other side from getting kings.
      const guards = walked === 0 && !emptyRowsBehind ? HOME_ROW : 0;
      return PIECE + walked * PER_ROW + centerOf(cell) + guards;
    });
  return {
    king: flyingKings ? 3 * PIECE : 1.5 * PIECE,
    plain: { 1: plainOf(1), 2: plainOf(2) },
    center: Int16Array.from(squares, centerOf),
  };
}

const values = Object.fromEntries(rules.map((rule) => [rule, buildValues(rule)])) as Record<
  Rule,
  Values
>;

/** How promising the board is for `side`. */
function valueOf(rule: Rule, board: readonly Square[], side: Side): number {
  const { king, plain, center } = values[rule];
  const { size } = ruleSets[rule];
  let lead = 0;
  let pieces = 0;
  let distance = 0;
  const kings: number[] = [];
  for (let cell = 0; cell < board.length; cell++) {
    const square = board[cell];
    if (square === 0) continue;
    pieces++;
    const owner = sideOf(square)!;
    const value = isKing(square) ? king + center[cell] : plain[owner][cell];
    lead += owner === side ? value : -value;
    if (isKing(square)) kings.push(cell);
  }
  if (pieces > ENDGAME_PIECES || Math.abs(lead) < PIECE) return lead;
  // Fewer pieces and closer kings make a lead easier to win with.
  for (const a of kings) {
    for (const b of kings) {
      if (sideOf(board[a]) === sideOf(board[b])) continue;
      distance += Math.max(
        Math.abs(Math.floor(a / size) - Math.floor(b / size)),
        Math.abs((a % size) - (b % size)),
      );
    }
  }
  const pressure = (ENDGAME_PIECES - pieces) * 6 - distance;
  return lead + (lead > 0 ? pressure : -pressure);
}

type Search = { rule: Rule; board: Square[]; positions: number; stopAt: number };

/** The most promising first, which lets the search skip most of the others. */
const byPromise = (board: readonly Square[]) => (a: Path, b: Path) =>
  promiseOf(board, b) - promiseOf(board, a);
const promiseOf = (board: readonly Square[], path: Path) =>
  path.taken.length * 10 + (isKing(path.piece) && !isKing(board[path.from]) ? 5 : 0);

/** How good the board is for `side`, which is to move. `ply` prefers a quick win to a slow one. */
function bestValue(
  search: Search,
  side: Side,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
): number {
  const { rule, board } = search;
  const paths = pathsFor(rule, board, side);
  if (!paths.length) return ply - WIN;
  // Never stop in the middle of an exchange: captures are followed to the end.
  const isQuiet = !paths[0].taken.length;
  if (isQuiet && (depth <= 0 || search.positions >= search.stopAt)) return valueOf(rule, board, side);
  if (paths.length > 1) paths.sort(byPromise(board));
  let best = -Infinity;
  for (const path of paths) {
    const value = -valueAfter(search, path, side, depth, ply, -beta, -Math.max(alpha, best));
    best = Math.max(best, value);
    if (best >= beta || search.positions >= search.stopAt) break;
  }
  return best;
}

function valueAfter(
  search: Search,
  path: Path,
  side: Side,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
): number {
  const { board } = search;
  const moved = board[path.from];
  const removed = applyPath(board, path);
  search.positions++;
  const value = bestValue(search, otherSide(side), depth - 1, ply + 1, alpha, beta);
  takeBack(board, path, moved, removed);
  return value;
}

/** Positions that already came up. Going back to one wins nothing and may end the game as a tie. */
function repeats(game: GameState, path: Path): boolean {
  if (path.taken.length || !isKing(game.board[path.from])) return false;
  const board = [...game.board];
  applyPath(board, path);
  return game.seen.includes(board.join('') + otherSide(game.turn));
}

function searchedPath(game: GameState, level: Level, random: () => number): Path {
  const { depth: maxDepth, positions, variety } = limits[level];
  const { rule, turn } = game;
  const board = [...game.board];
  // In the middle of a capture, what was already taken is as good as gone.
  for (const cell of game.taken) board[cell] = 0;
  const search: Search = { rule, board, positions: 0, stopAt: positions };
  let ranked = [...game.paths]
    .sort(byPromise(board))
    .map((path) => ({ path, value: 0, bonus: random() * variety, isRepeat: repeats(game, path) }));
  for (let depth = 1; depth <= maxDepth; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const move of ranked) {
      const found = -valueAfter(search, move.path, turn, depth, 0, -Infinity, move.bonus - best);
      if (search.positions >= positions) break;
      const value = (move.isRepeat ? Math.min(found, 0) : found) + move.bonus;
      scored.push({ ...move, value });
      best = Math.max(best, value);
    }
    // An unfinished round has not compared every move, so the last full one decides.
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
    if (Math.abs(ranked[0].value) > WIN / 2) break;
  }
  return ranked[0].path;
}

/** Choose a step for the side to move. The same board, level and seed give the same step. */
export function chooseMove(game: GameState, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const random = createRandom((seed ^ Math.imul(game.moves.length + 1, 0x9e3779b1)) >>> 0);
  const open = legalMoves(game);
  if (open.length === 1) return open[0];
  if (random() < limits[level].careless) return open[Math.floor(random() * open.length)];
  const { from, stops } = searchedPath(game, level, random);
  return stepOf(game.rule, from, stops[0]);
}
