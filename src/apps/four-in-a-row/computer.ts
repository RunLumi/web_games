import { createRandom } from '../../lib/game/random.ts';
import { otherSide, sideToMove, type Level, type Side } from '../../lib/game/turns.ts';
import { DIRECTIONS, WIN_LENGTH, canPlay, sizes, type GameState, type Rule } from './rules.ts';

/**
 * Limits count positions, not time, so a move depends only on the board, the level and the seed.
 * Moves within `variety` of each other are treated as equally good, so a won game cannot be repeated
 * move for move.
 */
const limits = {
  medium: { depth: 3, positions: 5_000, variety: 8 },
  hard: { depth: 63, positions: 120_000, variety: 4 },
} as const;

/** How often the easy level sees that it can win now, and that it must block now. */
const EASY_NOTICES_WIN = 0.7;
const EASY_NOTICES_THREAT = 0.5;
const WIN = 100_000;
/** A win one disc sooner is worth more than any variety. */
const PER_DISC = 10;
/** What a possible row is worth by the number of discs in it, while the other side has none there. */
const ROW_VALUE = [0, 1, 6, 30, 0] as const;
const TABLE_SIZE = 1 << 17;
const EXACT = 1;
const AT_LEAST = 2;
const AT_MOST = 3;

type Layout = {
  columns: number;
  rows: number;
  /** The rows of four that each space belongs to. */
  rowsThrough: readonly (readonly number[])[];
  rowCount: number;
  /** Columns from the middle outwards: middle columns belong to more rows of four. */
  order: readonly number[];
  /** Two random numbers per side and space, which together name a position. */
  keys: Int32Array;
};

function buildLayout(rule: Rule): Layout {
  const { columns, rows } = sizes[rule];
  const rowsThrough: number[][] = Array.from({ length: columns * rows }, () => []);
  let rowCount = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      for (const [rowStep, columnStep] of DIRECTIONS) {
        const endRow = row + rowStep * (WIN_LENGTH - 1);
        const endColumn = column + columnStep * (WIN_LENGTH - 1);
        if (endRow >= rows || endColumn < 0 || endColumn >= columns) continue;
        for (let step = 0; step < WIN_LENGTH; step++) {
          rowsThrough[(row + rowStep * step) * columns + column + columnStep * step].push(rowCount);
        }
        rowCount++;
      }
    }
  }
  const middle = (columns - 1) / 2;
  const order = Array.from({ length: columns }, (_, column) => column).sort(
    (a, b) => Math.abs(a - middle) - Math.abs(b - middle),
  );
  const random = createRandom(0x4f0a);
  const keys = Int32Array.from({ length: columns * rows * 4 }, () => random() * 0x1_0000_0000);
  return { columns, rows, rowsThrough, rowCount, order, keys };
}

const layouts = new Map<Rule, Layout>();
function layoutOf(rule: Rule): Layout {
  const known = layouts.get(rule);
  if (known) return known;
  const layout = buildLayout(rule);
  layouts.set(rule, layout);
  return layout;
}

/** A mutable copy of the game for the search. Nothing outside this file sees it. */
class SearchBoard {
  positions = 0;
  placed = 0;
  keyA = 0;
  keyB = 0;
  readonly layout: Layout;
  /** How many discs each column holds. */
  private readonly heights: Uint8Array;
  /** For X and O: how many of its discs are in each row of four. */
  private readonly counts: readonly [Uint8Array, Uint8Array];
  /** How much better the open rows are for X than for O. */
  private lead = 0;

  constructor(state: GameState) {
    this.layout = layoutOf(state.rule);
    this.heights = new Uint8Array(this.layout.columns);
    this.counts = [new Uint8Array(this.layout.rowCount), new Uint8Array(this.layout.rowCount)];
    state.moves.forEach((column, index) => this.drop(column, sideToMove(index)));
    this.positions = 0;
  }

  get isFull(): boolean {
    return this.placed === this.layout.columns * this.layout.rows;
  }

  isOpen(column: number): boolean {
    return this.heights[column] < this.layout.rows;
  }

  private spaceAbove(column: number): number {
    return (this.layout.rows - 1 - this.heights[column]) * this.layout.columns + column;
  }

  /** Add (+1) or take away (-1) one disc in the row counts, the lead and the position's name. */
  private change(space: number, side: Side, step: 1 | -1) {
    const mine = this.counts[side - 1];
    const theirs = this.counts[otherSide(side) - 1];
    const sign = side === 1 ? 1 : -1;
    for (const row of this.layout.rowsThrough[space]) {
      const before = mine[row];
      const after = before + step;
      mine[row] = after;
      if (theirs[row] === 0) this.lead += sign * (ROW_VALUE[after] - ROW_VALUE[before]);
      else if (before === 0) this.lead += sign * ROW_VALUE[theirs[row]];
      else if (after === 0) this.lead -= sign * ROW_VALUE[theirs[row]];
    }
    const key = (space * 2 + side - 1) * 2;
    this.keyA ^= this.layout.keys[key];
    this.keyB ^= this.layout.keys[key + 1];
    this.placed += step;
  }

  drop(column: number, side: Side) {
    this.change(this.spaceAbove(column), side, 1);
    this.heights[column]++;
    this.positions++;
  }

  lift(column: number, side: Side) {
    this.heights[column]--;
    this.change(this.spaceAbove(column), side, -1);
  }

  /** A column that completes four for `side` now, or -1. */
  winningColumn(side: Side): number {
    const mine = this.counts[side - 1];
    for (const column of this.layout.order) {
      if (!this.isOpen(column)) continue;
      for (const row of this.layout.rowsThrough[this.spaceAbove(column)]) {
        if (mine[row] === WIN_LENGTH - 1) return column;
      }
    }
    return -1;
  }

  value(side: Side): number {
    return side === 1 ? this.lead : -this.lead;
  }
}

/** Positions already searched. It is new for every move, so earlier moves never change a choice. */
class Table {
  private readonly keysA = new Int32Array(TABLE_SIZE);
  private readonly keysB = new Int32Array(TABLE_SIZE);
  private readonly values = new Int32Array(TABLE_SIZE);
  private readonly depths = new Uint8Array(TABLE_SIZE);
  private readonly kinds = new Uint8Array(TABLE_SIZE);
  private readonly columns = new Uint8Array(TABLE_SIZE);

  private slotOf(board: SearchBoard): number {
    const slot = board.keyA & (TABLE_SIZE - 1);
    const known = this.kinds[slot] && this.keysA[slot] === board.keyA && this.keysB[slot] === board.keyB;
    return known ? slot : -1;
  }

  /** The value when it settles this window, or null. */
  valueOf(board: SearchBoard, depth: number, alpha: number, beta: number): number | null {
    const slot = this.slotOf(board);
    if (slot < 0 || this.depths[slot] !== depth) return null;
    const value = this.values[slot];
    const kind = this.kinds[slot];
    const settles =
      kind === EXACT || (kind === AT_LEAST && value >= beta) || (kind === AT_MOST && value <= alpha);
    return settles ? value : null;
  }

  bestColumn(board: SearchBoard): number {
    const slot = this.slotOf(board);
    return slot < 0 ? -1 : this.columns[slot];
  }

  save(board: SearchBoard, depth: number, value: number, kind: number, column: number) {
    const slot = board.keyA & (TABLE_SIZE - 1);
    this.keysA[slot] = board.keyA;
    this.keysB[slot] = board.keyB;
    this.values[slot] = value;
    this.depths[slot] = depth;
    this.kinds[slot] = kind;
    this.columns[slot] = column;
  }
}

/** How good the board is for `side`, which is to move. A quicker win and a slower loss are better. */
function search(
  board: SearchBoard,
  table: Table,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  stopAt: number,
): number {
  if (board.isFull) return 0;
  if (board.winningColumn(side) >= 0) return WIN - (board.placed + 1) * PER_DISC;
  const forced = board.winningColumn(otherSide(side));
  if (depth <= 0 || board.positions >= stopAt) return board.value(side);

  const known = table.valueOf(board, depth, alpha, beta);
  if (known !== null) return known;
  const first = forced >= 0 ? forced : table.bestColumn(board);
  let best = -Infinity;
  let bestColumn = 0;
  for (let index = -1; index < board.layout.order.length; index++) {
    const column = index < 0 ? first : board.layout.order[index];
    if (column < 0 || (index >= 0 && column === first) || !board.isOpen(column)) continue;
    // Any other move loses at once.
    if (forced >= 0 && column !== forced) continue;
    board.drop(column, side);
    const value = -search(
      board,
      table,
      otherSide(side),
      depth - 1,
      -beta,
      -Math.max(alpha, best),
      stopAt,
    );
    board.lift(column, side);
    if (value > best) {
      best = value;
      bestColumn = column;
    }
    if (best >= beta) break;
  }
  // A search that ran out of positions is not worth remembering.
  if (board.positions < stopAt) {
    const kind = best >= beta ? AT_LEAST : best <= alpha ? AT_MOST : EXACT;
    table.save(board, depth, best, kind, bestColumn);
  }
  return best;
}

function easyMove(board: SearchBoard, side: Side, open: readonly number[], random: () => number) {
  const winning = board.winningColumn(side);
  if (winning >= 0 && random() < EASY_NOTICES_WIN) return winning;
  const threat = board.winningColumn(otherSide(side));
  if (threat >= 0 && random() < EASY_NOTICES_THREAT) return threat;
  return open[Math.floor(random() * open.length)];
}

function searchedMove(board: SearchBoard, side: Side, level: 'medium' | 'hard', random: () => number) {
  const winning = board.winningColumn(side);
  if (winning >= 0) return winning;
  const { depth: maxDepth, positions, variety } = limits[level];
  const table = new Table();
  let ranked = board.layout.order
    .filter((column) => board.isOpen(column))
    .map((column) => ({ column, value: 0, bonus: random() * variety }));
  const deepest = Math.min(maxDepth, board.layout.columns * board.layout.rows - board.placed);
  for (let depth = 1; depth <= deepest; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const move of ranked) {
      board.drop(move.column, side);
      const value =
        move.bonus -
        search(board, table, otherSide(side), depth - 1, -Infinity, move.bonus - best, positions);
      board.lift(move.column, side);
      if (board.positions >= positions) break;
      scored.push({ ...move, value });
      best = Math.max(best, value);
    }
    // An unfinished round has not compared every move, so the last full one decides.
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
    if (Math.abs(best) >= WIN / 2) break;
  }
  return ranked[0].column;
}

/** Choose a legal column for the side to move. The same board, level and seed give the same move. */
export function chooseMove(state: GameState, level: Level, seed: number): number {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  const side = sideToMove(state.moves.length);
  const random = createRandom((seed ^ Math.imul(state.moves.length + 1, 0x9e3779b1)) >>> 0);
  const board = new SearchBoard(state);
  const open = board.layout.order.filter((column) => canPlay(state, column));
  if (open.length === 1) return open[0];
  return level === 'easy'
    ? easyMove(board, side, open, random)
    : searchedMove(board, side, level, random);
}
