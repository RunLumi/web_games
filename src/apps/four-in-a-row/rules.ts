import { sideToMove } from '../../lib/game/turns.ts';

export const WIN_LENGTH = 4;

/** The usual board, or a larger one that leaves more room to build and block. */
export type Rule = 'standard' | 'large';
export const rules: readonly Rule[] = ['standard', 'large'];

export type Size = { columns: number; rows: number };
export const sizes: Readonly<Record<Rule, Size>> = {
  standard: { columns: 7, rows: 6 },
  large: { columns: 9, rows: 7 },
};
export const MAX_CELLS = sizes.large.columns * sizes.large.rows;

/** 0 is an empty space, 1 is X (moves first) and 2 is O. */
export type Space = 0 | 1 | 2;

export type GameState = {
  rule: Rule;
  /** Space `row × columns + column`; both count from 0 at the top left. */
  board: readonly Space[];
  /** The column of every disc, from 0 at the left. */
  moves: readonly number[];
  status: 'playing' | 'won' | 'draw';
  /** Every space in a winning row, or an empty list. One disc can complete more than one row. */
  line: readonly number[];
};

/** Across, down and both diagonals, as [row step, column step]. */
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

export function createGame(rule: Rule): GameState {
  if (!rules.includes(rule)) throw new RangeError('The board must be standard or large.');
  const { columns, rows } = sizes[rule];
  return {
    rule,
    board: Array<Space>(columns * rows).fill(0),
    moves: [],
    status: 'playing',
    line: [],
  };
}

/** The space a disc in this column would land on, or null when the column is full or not there. */
export function landingSpace({ rule, board }: GameState, column: number): number | null {
  const { columns, rows } = sizes[rule];
  if (!Number.isInteger(column) || column < 0 || column >= columns) return null;
  for (let row = rows - 1; row >= 0; row--) {
    const space = row * columns + column;
    if (board[space] === 0) return space;
  }
  return null;
}

export const canPlay = (state: GameState, column: number): boolean =>
  state.status === 'playing' && landingSpace(state, column) !== null;

function winningSpaces(board: readonly Space[], { columns, rows }: Size, space: number): number[] {
  const side = board[space];
  const row = Math.floor(space / columns);
  const column = space % columns;
  const won = new Set<number>();
  for (const [rowStep, columnStep] of DIRECTIONS) {
    const spaceAt = (step: number): number | null => {
      const r = row + rowStep * step;
      const c = column + columnStep * step;
      return r >= 0 && r < rows && c >= 0 && c < columns ? r * columns + c : null;
    };
    const isMine = (step: number) => {
      const at = spaceAt(step);
      return at !== null && board[at] === side;
    };
    let from = 0;
    let to = 0;
    while (isMine(from - 1)) from--;
    while (isMine(to + 1)) to++;
    if (to - from + 1 < WIN_LENGTH) continue;
    for (let step = from; step <= to; step++) won.add(spaceAt(step)!);
  }
  return [...won].sort((a, b) => a - b);
}

export function playMove(state: GameState, column: number): GameState {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  const size = sizes[state.rule];
  if (!Number.isInteger(column) || column < 0 || column >= size.columns) {
    throw new RangeError(`A move must be a column from 0 to ${size.columns - 1}.`);
  }
  const space = landingSpace(state, column);
  if (space === null) throw new Error('That column is full.');

  const board = state.board.with(space, sideToMove(state.moves.length));
  const moves = [...state.moves, column];
  const line = winningSpaces(board, size, space);
  const status = line.length ? 'won' : moves.length === board.length ? 'draw' : 'playing';
  return { rule: state.rule, board, moves, status, line };
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export function replay(rule: Rule, moves: readonly number[]): GameState {
  return moves.reduce(playMove, createGame(rule));
}
