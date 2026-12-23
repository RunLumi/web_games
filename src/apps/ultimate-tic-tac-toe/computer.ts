import { createRandom } from '../../lib/game/random.ts';
import { otherSide, sideToMove, type Level, type Side } from '../../lib/game/turns.ts';
import { CELLS, LINES, canPlay, type GameState } from './rules.ts';

export type { Level } from '../../lib/game/turns.ts';

/** Limits count positions, not time, so a move depends only on the board, the level and the seed. */
const limits = {
  medium: { depth: 2, positions: 5_000 },
  hard: { depth: 12, positions: 80_000 },
} as const;

/** How often the easy level sees a move that wins a small board or the game. */
const EASY_NOTICES_WIN = 0.5;
/** Moves this close in value are equally good, which keeps openings from repeating. */
const VARIETY = 0.02;
const WIN = 1_000;
const FULL = 0b111_111_111;

const lineMasks = LINES.map((line) => line.reduce<number>((mask, place) => mask | (1 << place), 0));
const hasLine = Uint8Array.from({ length: 512 }, (_, mask) =>
  Number(lineMasks.some((line) => (mask & line) === line)),
);

/**
 * How likely a side is to win a small board when both sides fill it at random, by the two sets of
 * marks. It is a fair measure of "how good is this board for me" and needs no hand-tuned weights.
 */
const chances = new Map<number, number>();
function chanceToWin(mine: number, theirs: number): number {
  if (hasLine[mine]) return 1;
  if (hasLine[theirs] || (mine | theirs) === FULL) return 0;
  const key = (mine << 9) | theirs;
  const known = chances.get(key);
  if (known !== undefined) return known;
  let sum = 0;
  let count = 0;
  for (let bit = 1; bit < FULL; bit <<= 1) {
    if ((mine | theirs) & bit) continue;
    sum += chanceToWin(mine | bit, theirs) + chanceToWin(mine, theirs | bit);
    count += 2;
  }
  const chance = sum / count;
  chances.set(key, chance);
  return chance;
}

type Undo = { cell: number; next: number };

/** A mutable copy of the game for the search. Nothing outside this file sees it. */
class SearchBoard {
  positions = 0;
  next: number;
  readonly history = [new Float64Array(CELLS), new Float64Array(CELLS)];
  private readonly majority: boolean;
  /** For X and O: the marks in each small board, the boards won, and the chance to win each. */
  private readonly marks = [new Uint16Array(9), new Uint16Array(9)];
  private readonly won = [0, 0];
  private readonly chance = [new Float64Array(9), new Float64Array(9)];
  private closed = 0;

  constructor(state: GameState) {
    this.majority = state.rule === 'majority';
    this.next = state.nextBoard ?? -1;
    state.squares.forEach((side, cell) => {
      if (side) this.marks[side - 1][Math.floor(cell / 9)] |= 1 << (cell % 9);
    });
    for (let board = 0; board < 9; board++) this.refresh(board);
  }

  private refresh(board: number) {
    const bit = 1 << board;
    const [x, o] = [this.marks[0][board], this.marks[1][board]];
    this.won[0] = hasLine[x] ? this.won[0] | bit : this.won[0] & ~bit;
    this.won[1] = hasLine[o] ? this.won[1] | bit : this.won[1] & ~bit;
    this.closed = hasLine[x] || hasLine[o] || (x | o) === FULL ? this.closed | bit : this.closed & ~bit;
    this.chance[0][board] = chanceToWin(x, o);
    this.chance[1][board] = chanceToWin(o, x);
  }

  place(cell: number, side: Side): Undo {
    const board = Math.floor(cell / 9);
    const undo = { cell, next: this.next };
    this.marks[side - 1][board] |= 1 << (cell % 9);
    this.refresh(board);
    this.next = this.closed & (1 << (cell % 9)) ? -1 : cell % 9;
    this.positions++;
    return undo;
  }

  remove({ cell, next }: Undo, side: Side) {
    const board = Math.floor(cell / 9);
    this.marks[side - 1][board] &= ~(1 << (cell % 9));
    this.refresh(board);
    this.next = next;
  }

  /** The result for `side` once the game is over, or null while it goes on. */
  result(side: Side): number | null {
    const [mine, theirs] = [this.won[side - 1], this.won[otherSide(side) - 1]];
    if (hasLine[mine]) return WIN;
    if (hasLine[theirs]) return -WIN;
    if (this.closed !== FULL) return null;
    return this.majority ? Math.sign(bitCount(mine) - bitCount(theirs)) * WIN : 0;
  }

  winsBoard(cell: number, side: Side): boolean {
    return hasLine[this.marks[side - 1][Math.floor(cell / 9)] | (1 << (cell % 9))] === 1;
  }

  /** The legal squares, the most promising first. */
  moves(side: Side): number[] {
    const cells: number[] = [];
    const ranks = new Map<number, number>();
    for (let board = 0; board < 9; board++) {
      if (this.closed & (1 << board) || (this.next >= 0 && this.next !== board)) continue;
      const taken = this.marks[0][board] | this.marks[1][board];
      for (let place = 0; place < 9; place++) {
        if (taken & (1 << place)) continue;
        const cell = board * 9 + place;
        const freesOpponent = this.closed & (1 << place) ? 1 : 0;
        cells.push(cell);
        ranks.set(
          cell,
          (this.winsBoard(cell, side) ? 1e9 : 0) - freesOpponent * 1e6 + this.history[side - 1][cell],
        );
      }
    }
    return cells.sort((a, b) => ranks.get(b)! - ranks.get(a)!);
  }

  /** How good the position is for `side`, from the chances to complete each line of boards. */
  value(side: Side): number {
    const mine = this.chance[side - 1];
    const theirs = this.chance[otherSide(side) - 1];
    let lines = 0;
    for (const [a, b, c] of LINES) {
      lines += mine[a] * mine[b] * mine[c] - theirs[a] * theirs[b] * theirs[c];
    }
    let boards = 0;
    for (let board = 0; board < 9; board++) boards += mine[board] - theirs[board];
    return lines + boards * (this.majority ? 0.15 : 0.05);
  }
}

function bitCount(mask: number): number {
  let count = 0;
  for (let rest = mask; rest; rest &= rest - 1) count++;
  return count;
}

function search(
  board: SearchBoard,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  stopAt: number,
): number {
  const result = board.result(side);
  // A quicker win and a slower loss are better.
  if (result !== null) return result + Math.sign(result) * depth;
  if (depth === 0 || board.positions >= stopAt) return board.value(side);
  let best = -Infinity;
  for (const cell of board.moves(side)) {
    const undo = board.place(cell, side);
    const value = -search(board, otherSide(side), depth - 1, -beta, -Math.max(alpha, best), stopAt);
    board.remove(undo, side);
    if (value > best) best = value;
    if (best >= beta) {
      board.history[side - 1][cell] += depth * depth;
      break;
    }
  }
  return best;
}

function easyMove(board: SearchBoard, side: Side, random: () => number): number {
  const moves = board.moves(side);
  const winning = moves.filter((cell) => board.winsBoard(cell, side));
  const choices = winning.length && random() < EASY_NOTICES_WIN ? winning : moves;
  return choices[Math.floor(random() * choices.length)];
}

function searchedMove(board: SearchBoard, side: Side, level: 'medium' | 'hard', random: () => number) {
  const { depth: maxDepth, positions } = limits[level];
  let ranked = board.moves(side).map((cell) => ({ cell, value: 0, bonus: random() * VARIETY }));
  const stopAt = board.positions + positions;
  for (let depth = 1; depth <= maxDepth; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const move of ranked) {
      const undo = board.place(move.cell, side);
      const value =
        move.bonus - search(board, otherSide(side), depth - 1, -Infinity, VARIETY - best, stopAt);
      board.remove(undo, side);
      if (board.positions >= stopAt) break;
      scored.push({ ...move, value });
      best = Math.max(best, value);
    }
    // An unfinished round has not compared every move, so the last full one decides.
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
    if (Math.abs(best) >= WIN / 2) break;
  }
  return ranked[0].cell;
}

/** Choose a legal move for the side to move. The same board, level and seed give the same move. */
export function chooseMove(state: GameState, level: Level, seed: number): number {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  const side = sideToMove(state.moves.length);
  const random = createRandom((seed ^ Math.imul(state.moves.length + 1, 0x9e3779b1)) >>> 0);
  const legal = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => canPlay(state, cell));
  if (legal.length === 1) return legal[0];
  // Every first move is playable; an unpredictable one keeps games from repeating.
  if (!state.moves.length) return legal[Math.floor(random() * legal.length)];
  const board = new SearchBoard(state);
  return level === 'easy' ? easyMove(board, side, random) : searchedMove(board, side, level, random);
}
