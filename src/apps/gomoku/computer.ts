import {
  CELLS,
  DIRECTIONS,
  SIZE,
  WIN_LENGTH,
  cellAt,
  onBoard,
  sideToMove,
  type GameState,
  type Rule,
  type Side,
} from './rules.ts';

export type Level = 'easy' | 'medium' | 'hard';

/** Limits count positions, not time, so a move depends only on the board, the level and the seed. */
const limits = {
  medium: { depth: 2, width: 8, positions: 1_500, fours: 0 },
  hard: { depth: 6, width: 10, positions: 14_000, fours: 4_000 },
} as const;

const EASY_CHOICES = 4;
const EASY_NOTICES_FOUR = 0.8;
const WIN = 1_000_000;
/** Root moves this close in value count as equal, so games do not repeat move for move. */
const VARIETY = 12;
/** What a line of five squares is worth with this many marks of one side and none of the other. */
const LINE_VALUE = [0, 1, 10, 80, 600, 100_000];
const NEXT_MOVE = 1.6;
const NEAR = 2;

type Line = { cells: number[]; ends: [number, number] };

const lines: Line[] = [];
/** For each square, the lines it is part of, and the lines it can close at an end. */
const linesWith: number[][] = Array.from({ length: CELLS }, () => []);
const linesEndingAt: number[][] = Array.from({ length: CELLS }, () => []);
const neighbours: number[][] = Array.from({ length: CELLS }, () => []);

for (let row = 0; row < SIZE; row++) {
  for (let col = 0; col < SIZE; col++) {
    const cell = cellAt(row, col);
    for (const [rowStep, colStep] of DIRECTIONS) {
      const at = (step: number) => {
        const r = row + rowStep * step;
        const c = col + colStep * step;
        return onBoard(r, c) ? cellAt(r, c) : -1;
      };
      if (at(WIN_LENGTH - 1) < 0) continue;
      const index = lines.length;
      const line: Line = {
        cells: Array.from({ length: WIN_LENGTH }, (_, step) => at(step)),
        ends: [at(-1), at(WIN_LENGTH)],
      };
      lines.push(line);
      for (const member of line.cells) linesWith[member].push(index);
      for (const end of line.ends) if (end >= 0) linesEndingAt[end].push(index);
    }
    for (let r = row - NEAR; r <= row + NEAR; r++) {
      for (let c = col - NEAR; c <= col + NEAR; c++) {
        if (onBoard(r, c) && (r !== row || c !== col)) neighbours[cell].push(cellAt(r, c));
      }
    }
  }
}

type Candidate = { cell: number; value: number };
type Options = {
  moves: Candidate[];
  /** Squares that win at once for the side to move, and for the other side. */
  wins: number[];
  threats: number[];
};

const other = (side: Side): Side => (side === 1 ? 2 : 1);

/** A private, mutable copy of the board. Search needs millions of cheap make and undo steps. */
class SearchBoard {
  readonly squares = new Uint8Array(CELLS);
  private readonly near = new Uint8Array(CELLS);
  private readonly counts = [
    new Uint8Array(0),
    new Uint8Array(lines.length),
    new Uint8Array(lines.length),
  ];
  private readonly closedFiveWins: boolean;
  /** The summed line values of each side. */
  private readonly totals = [0, 0, 0];
  /** Lines one mark short of a win, per side, so quiet positions need no scan. */
  private readonly fours = [0, 0, 0];
  positions = 0;

  constructor(state: GameState) {
    this.closedFiveWins = state.rule === ('free' satisfies Rule);
    state.moves.forEach((cell, index) => this.place(cell, sideToMove(index)));
  }

  private isDead(line: number, side: Side): boolean {
    if (this.closedFiveWins) return false;
    const [before, after] = lines[line].ends;
    const enemy = other(side);
    return before >= 0 && after >= 0 && this.squares[before] === enemy && this.squares[after] === enemy;
  }

  /** How many marks `side` has on a line that it can still complete, or -1. */
  private marks(line: number, side: Side): number {
    if (this.counts[other(side)][line] > 0 || this.isDead(line, side)) return -1;
    return this.counts[side][line];
  }

  /** Add a line to the running totals, or take it out before it changes. */
  private count(line: number, added: 1 | -1) {
    const x = this.counts[1][line];
    const o = this.counts[2][line];
    if (x > 0 === o > 0) return;
    const side: Side = x > 0 ? 1 : 2;
    const marks = x + o;
    if (this.isDead(line, side)) return;
    this.totals[side] += added * LINE_VALUE[marks];
    if (marks === WIN_LENGTH - 1) this.fours[side] += added;
  }

  private change(cell: number, side: Side, added: 1 | -1) {
    const members = linesWith[cell];
    const ends = this.closedFiveWins ? [] : linesEndingAt[cell];
    for (const line of members) this.count(line, -1);
    for (const line of ends) this.count(line, -1);
    this.squares[cell] = added === 1 ? side : 0;
    for (const line of members) this.counts[side][line] += added;
    for (const line of members) this.count(line, 1);
    for (const line of ends) this.count(line, 1);
    for (const neighbour of neighbours[cell]) this.near[neighbour] += added;
  }

  place(cell: number, side: Side) {
    this.positions++;
    this.change(cell, side, 1);
  }

  remove(cell: number, side: Side) {
    this.change(cell, side, -1);
  }

  /** Lines count for more for the side that moves next, because it can extend them first. */
  valueFor(side: Side): number {
    return this.totals[side] * NEXT_MOVE - this.totals[other(side)];
  }

  /** Empty squares near the marks, best first by what they build and what they stop. */
  options(side: Side, stopWeight = 0.9): Options {
    const enemy = other(side);
    const moves: Candidate[] = [];
    const wins: number[] = [];
    const threats: number[] = [];
    for (let cell = 0; cell < CELLS; cell++) {
      if (this.squares[cell] || !this.near[cell]) continue;
      let builds = 0;
      let stops = 0;
      let isWin = false;
      let isThreat = false;
      for (const line of linesWith[cell]) {
        const mine = this.marks(line, side);
        const theirs = this.marks(line, enemy);
        if (mine >= 0) builds += LINE_VALUE[mine + 1] - LINE_VALUE[mine];
        if (theirs >= 0) stops += LINE_VALUE[theirs + 1] - LINE_VALUE[theirs];
        if (mine === WIN_LENGTH - 1) isWin = true;
        if (theirs === WIN_LENGTH - 1) isThreat = true;
      }
      if (isWin) wins.push(cell);
      if (isThreat) threats.push(cell);
      moves.push({ cell, value: builds + stops * stopWeight });
    }
    moves.sort((a, b) => b.value - a.value || a.cell - b.cell);
    return { moves, wins, threats };
  }

  hasFours(): boolean {
    return this.fours[1] > 0 || this.fours[2] > 0;
  }

  /** Squares where `side` completes a line now. */
  winningSquares(side: Side): number[] {
    if (!this.fours[side]) return [];
    return this.squaresOnLines(side, WIN_LENGTH - 1);
  }

  /** Empty squares on lines where `side` has exactly this many marks. */
  squaresOnLines(side: Side, marks: number): number[] {
    const found = new Set<number>();
    for (let line = 0; line < lines.length; line++) {
      if (this.counts[side][line] !== marks || this.marks(line, side) !== marks) continue;
      for (const cell of lines[line].cells) if (!this.squares[cell]) found.add(cell);
    }
    return [...found];
  }
}

/** Find a win made only of fours, each of which leaves the other side one answer. */
function winByFours(board: SearchBoard, side: Side, stopAt: number, depth = 10): number | null {
  const [win] = board.winningSquares(side);
  if (win !== undefined) return win;
  if (depth === 0) return null;
  const mustStop = board.winningSquares(other(side));
  if (mustStop.length > 1) return null;
  for (const cell of board.squaresOnLines(side, WIN_LENGTH - 2)) {
    if (board.positions >= stopAt) return null;
    if (mustStop.length && cell !== mustStop[0]) continue;
    board.place(cell, side);
    const answers = board.winningSquares(side);
    let found = answers.length > 1;
    if (answers.length === 1) {
      board.place(answers[0], other(side));
      found = winByFours(board, side, stopAt, depth - 1) !== null;
      board.remove(answers[0], other(side));
    }
    board.remove(cell, side);
    if (found) return cell;
  }
  return null;
}

type SearchLimits = { width: number; stopAt: number };

function search(
  board: SearchBoard,
  side: Side,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  limit: SearchLimits,
): number {
  if (depth <= 0 && !board.hasFours()) return board.valueFor(side);
  const { moves, wins, threats } = board.options(side);
  if (wins.length) return WIN - ply;
  if (threats.length > 1) return -(WIN - ply - 1);
  if (!moves.length) return 0;
  if (board.positions >= limit.stopAt) return board.valueFor(side);
  // A four has one answer, so follow it without using up depth.
  if (threats.length) {
    board.place(threats[0], side);
    const value = -search(board, other(side), depth, -beta, -alpha, ply + 1, limit);
    board.remove(threats[0], side);
    return value;
  }
  if (depth <= 0) return board.valueFor(side);
  let best = -Infinity;
  for (const { cell } of moves.slice(0, limit.width)) {
    board.place(cell, side);
    const value = -search(board, other(side), depth - 1, -beta, -alpha, ply + 1, limit);
    board.remove(cell, side);
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/** Small seeded generator (mulberry32). */
function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

function easyMove(board: SearchBoard, side: Side, random: () => number): number {
  const { moves, threats } = board.options(side, 0.4);
  if (threats.length && random() < EASY_NOTICES_FOUR) return threats[0];
  return moves[Math.floor(random() * Math.min(EASY_CHOICES, moves.length))].cell;
}

function searchedMove(board: SearchBoard, side: Side, level: 'medium' | 'hard', random: () => number) {
  const { depth: maxDepth, width, positions, fours } = limits[level];
  if (fours) {
    const forced = winByFours(board, side, board.positions + fours);
    if (forced !== null) return forced;
  }
  let ranked = board
    .options(side)
    .moves.slice(0, width)
    .map(({ cell }) => ({ cell, value: 0, bonus: random() * VARIETY }));
  const stopAt = board.positions + positions;
  for (let depth = 1; depth <= maxDepth; depth++) {
    const scored: typeof ranked = [];
    let best = -Infinity;
    for (const move of ranked) {
      board.place(move.cell, side);
      const value =
        move.bonus -
        search(board, other(side), depth - 1, -Infinity, VARIETY - best, 1, { width, stopAt });
      board.remove(move.cell, side);
      if (board.positions >= stopAt) break;
      scored.push({ ...move, value });
      best = Math.max(best, value);
    }
    if (scored.length < ranked.length) break;
    ranked = scored.sort((a, b) => b.value - a.value);
    if (best >= WIN / 2) break;
  }
  if (fours) {
    for (const { cell } of ranked) {
      board.place(cell, side);
      const allowsWin = winByFours(board, other(side), board.positions + fours / 4) !== null;
      board.remove(cell, side);
      if (!allowsWin) return cell;
    }
  }
  return ranked[0].cell;
}

/** Choose a legal move for the side to move. The same board, level and seed give the same move. */
export function chooseMove(state: GameState, level: Level, seed: number): number {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  if (!state.moves.length) return cellAt(7, 7);
  const side = sideToMove(state.moves.length);
  const board = new SearchBoard(state);
  const random = createRandom((seed ^ Math.imul(state.moves.length, 0x9e3779b1)) >>> 0);
  const { moves, wins, threats } = board.options(side);
  if (wins.length) return wins[0];
  // Only a crowded board leaves nothing near a mark.
  if (!moves.length) return state.board.indexOf(0);
  if (level === 'easy') return easyMove(board, side, random);
  if (threats.length) return threats[0];
  return searchedMove(board, side, level, random);
}
