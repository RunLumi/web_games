import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Level, type Side } from '../../lib/game/turns.ts';
import { legalMoves, sizes, type GameState, type Rule } from './rules.ts';

/**
 * Limits count positions, not time, so a move depends only on the board, the level and the seed.
 * Moves within `variety` of each other are treated as equally good, so a won game cannot be repeated
 * move for move.
 */
const limits = {
  medium: { depth: 2, positions: 4_000, variety: 10 },
  hard: { depth: 60, positions: 60_000, variety: 4 },
} as const;

/** How often the easy level sees that it can take a corner. */
const EASY_NOTICES_CORNER = 0.5;
/** A disc more at the end of the game outweighs anything the board can look like before it. */
const FINAL_DISC = 10_000;
const CORNER = 120;
const EDGE = 8;
/** Beside an empty corner: along the edge, and diagonally. */
const BESIDE_CORNER = -25;
const DIAGONAL_TO_CORNER = -50;
const PER_MOVE = 9;

type Layout = {
  /** Cells per row with a border around the board, so a line always ends inside the array. */
  width: number;
  /** The playable cells, the most valuable first. */
  cells: readonly number[];
  /** For each cell, the corner it could give away, or 0. */
  cornerOf: Uint8Array;
  values: Int16Array;
  steps: readonly number[];
};

const BORDER = 3;

function buildLayout(rule: Rule): Layout {
  const size = sizes[rule];
  const width = size + 2;
  const cornerOf = new Uint8Array(width * width);
  const values = new Int16Array(width * width);
  const cells: number[] = [];
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const cell = (row + 1) * width + column + 1;
      const fromTop = Math.min(row, size - 1 - row);
      const fromSide = Math.min(column, size - 1 - column);
      const isEdge = fromTop === 0 || fromSide === 0;
      cells.push(cell);
      if (fromTop === 0 && fromSide === 0) values[cell] = CORNER;
      else if (fromTop <= 1 && fromSide <= 1) {
        const cornerRow = row < size / 2 ? 1 : size;
        const cornerColumn = column < size / 2 ? 1 : size;
        cornerOf[cell] = cornerRow * width + cornerColumn;
        values[cell] = isEdge ? BESIDE_CORNER : DIAGONAL_TO_CORNER;
      } else values[cell] = isEdge ? EDGE : 0;
    }
  }
  cells.sort((a, b) => values[b] - values[a]);
  const steps = [-width - 1, -width, -width + 1, -1, 1, width - 1, width, width + 1];
  return { width, cells, cornerOf, values, steps };
}

const layouts: Record<Rule, Layout> = { standard: buildLayout('standard'), small: buildLayout('small') };

/** A mutable copy of the game for the search. Nothing outside this file sees it. */
class SearchBoard {
  positions = 0;
  readonly layout: Layout;
  private readonly squares: Uint8Array;

  constructor({ rule, board }: GameState) {
    this.layout = layouts[rule];
    const size = sizes[rule];
    this.squares = new Uint8Array(this.layout.width ** 2).fill(BORDER);
    board.forEach((square, cell) => (this.squares[toInner(cell, size)] = square));
  }

  canMove(cell: number, side: Side): boolean {
    const { squares } = this;
    if (squares[cell] !== 0) return false;
    const other = otherSide(side);
    for (const step of this.layout.steps) {
      let at = cell + step;
      if (squares[at] !== other) continue;
      do at += step;
      while (squares[at] === other);
      if (squares[at] === side) return true;
    }
    return false;
  }

  movesFor(side: Side): number[] {
    return this.layout.cells.filter((cell) => this.canMove(cell, side));
  }

  /** Play a legal move and return the discs it turned over, for `takeBack`. */
  play(cell: number, side: Side): number[] {
    const { squares } = this;
    const other = otherSide(side);
    const flipped: number[] = [];
    for (const step of this.layout.steps) {
      let end = cell + step;
      while (squares[end] === other) end += step;
      if (squares[end] !== side) continue;
      for (let at = end - step; at !== cell; at -= step) flipped.push(at);
    }
    for (const at of flipped) squares[at] = side;
    squares[cell] = side;
    this.positions++;
    return flipped;
  }

  takeBack(cell: number, side: Side, flipped: readonly number[]) {
    const other = otherSide(side);
    for (const at of flipped) this.squares[at] = other;
    this.squares[cell] = 0;
  }

  /** The result for `side` when nobody can move any more. */
  finalValue(side: Side): number {
    let lead = 0;
    for (const cell of this.layout.cells) {
      const square = this.squares[cell];
      if (square) lead += square === side ? 1 : -1;
    }
    return lead * FINAL_DISC;
  }

  /** How promising an unfinished board is for `side`: good squares and many moves to choose from. */
  value(side: Side, moveLead: number): number {
    const { cells, cornerOf, values } = this.layout;
    let total = moveLead * PER_MOVE;
    for (const cell of cells) {
      const square = this.squares[cell];
      if (!square) continue;
      // Once the corner is taken, the squares beside it are ordinary edge squares.
      const isHarmless = cornerOf[cell] !== 0 && this.squares[cornerOf[cell]] !== 0;
      const value = isHarmless ? EDGE : values[cell];
      total += square === side ? value : -value;
    }
    return total;
  }
}

const toInner = (cell: number, size: number) =>
  (Math.floor(cell / size) + 1) * (size + 2) + (cell % size) + 1;
const fromInner = (cell: number, size: number) =>
  (Math.floor(cell / (size + 2)) - 1) * size + (cell % (size + 2)) - 1;

/** How good the board is for `side`, which is to move. */
function search(
  board: SearchBoard,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  stopAt: number,
): number {
  const moves = board.movesFor(side);
  const other = otherSide(side);
  if (!moves.length) {
    if (!board.movesFor(other).length) return board.finalValue(side);
    // A missed turn does not use up depth: the board has not changed.
    if (depth > 0) return -search(board, other, depth, -beta, -alpha, stopAt);
  }
  if (depth <= 0 || board.positions >= stopAt) {
    return board.value(side, moves.length - board.movesFor(other).length);
  }
  let best = -Infinity;
  for (const cell of moves) {
    const flipped = board.play(cell, side);
    const value = -search(board, other, depth - 1, -beta, -Math.max(alpha, best), stopAt);
    board.takeBack(cell, side, flipped);
    best = Math.max(best, value);
    if (best >= beta) break;
  }
  return best;
}

function searchedMove(game: GameState, level: 'medium' | 'hard', random: () => number): number {
  const { depth: maxDepth, positions, variety } = limits[level];
  const board = new SearchBoard(game);
  const side = game.turn;
  let ranked = board.movesFor(side).map((cell) => ({ cell, value: 0, bonus: random() * variety }));
  const deepest = Math.min(maxDepth, game.board.filter((square) => square === 0).length);
  for (let depth = 1; depth <= deepest; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const move of ranked) {
      const flipped = board.play(move.cell, side);
      const value =
        move.bonus - search(board, otherSide(side), depth - 1, -Infinity, move.bonus - best, positions);
      board.takeBack(move.cell, side, flipped);
      if (board.positions >= positions) break;
      scored.push({ ...move, value });
      best = Math.max(best, value);
    }
    // An unfinished round has not compared every move, so the last full one decides.
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
  }
  return fromInner(ranked[0].cell, sizes[game.rule]);
}

function easyMove(game: GameState, open: readonly number[], random: () => number): number {
  const size = sizes[game.rule];
  const corners = open.filter((cell) =>
    [0, size - 1, size * (size - 1), size * size - 1].includes(cell),
  );
  const choices = corners.length && random() < EASY_NOTICES_CORNER ? corners : open;
  return choices[Math.floor(random() * choices.length)];
}

/** Choose a legal square for the side to move. The same board, level and seed give the same move. */
export function chooseMove(game: GameState, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const random = createRandom((seed ^ Math.imul(game.moves.length + 1, 0x9e3779b1)) >>> 0);
  const open = legalMoves(game);
  if (open.length === 1) return open[0];
  return level === 'easy' ? easyMove(game, open, random) : searchedMove(game, level, random);
}
