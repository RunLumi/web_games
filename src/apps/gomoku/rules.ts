export const SIZE = 15;
export const CELLS = SIZE * SIZE;
export const WIN_LENGTH = 5;

/** `free`: five or more wins. `blocked`: exactly five closed at both ends by the opponent does not. */
export type Rule = 'free' | 'blocked';
/** 0 is an empty square, 1 is X (moves first) and 2 is O. */
export type Square = 0 | 1 | 2;
export type Side = 1 | 2;

export type GameState = {
  rule: Rule;
  board: readonly Square[];
  moves: readonly number[];
  status: 'playing' | 'won' | 'draw';
  /** The winning squares, or an empty list. */
  line: readonly number[];
};

/** Across, down and both diagonals, as [row step, column step]. */
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
] as const;

export const cellAt = (row: number, col: number): number => row * SIZE + col;
export const onBoard = (row: number, col: number): boolean =>
  row >= 0 && row < SIZE && col >= 0 && col < SIZE;

export const isRule = (value: unknown): value is Rule => value === 'free' || value === 'blocked';

/** Whose turn it is after this many moves. */
export const sideToMove = (moveCount: number): Side => (moveCount % 2 === 0 ? 1 : 2);

export function createGame(rule: Rule): GameState {
  if (!isRule(rule)) throw new RangeError('The rule must be free or blocked.');
  return { rule, board: Array<Square>(CELLS).fill(0), moves: [], status: 'playing', line: [] };
}

function findWinningLine(board: readonly Square[], cell: number, rule: Rule): number[] {
  const side = board[cell];
  const row = Math.floor(cell / SIZE);
  const col = cell % SIZE;
  for (const [rowStep, colStep] of DIRECTIONS) {
    const squareAt = (step: number): Square | null => {
      const r = row + rowStep * step;
      const c = col + colStep * step;
      return onBoard(r, c) ? board[cellAt(r, c)] : null;
    };
    let from = 0;
    let to = 0;
    while (squareAt(from - 1) === side) from--;
    while (squareAt(to + 1) === side) to++;
    const length = to - from + 1;
    if (length < WIN_LENGTH) continue;
    // The run ended here, so an end that is on the board and not empty is the opponent's.
    const closed = Boolean(squareAt(from - 1)) && Boolean(squareAt(to + 1));
    if (rule === 'blocked' && length === WIN_LENGTH && closed) continue;
    return Array.from({ length }, (_, index) =>
      cellAt(row + rowStep * (from + index), col + colStep * (from + index)),
    );
  }
  return [];
}

export function playMove(state: GameState, cell: number): GameState {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS) {
    throw new RangeError(`A move must be a square from 0 to ${CELLS - 1}.`);
  }
  if (state.board[cell] !== 0) throw new Error('That square is already taken.');

  const board = [...state.board];
  board[cell] = sideToMove(state.moves.length);
  const moves = [...state.moves, cell];
  const line = findWinningLine(board, cell, state.rule);
  const status = line.length ? 'won' : moves.length === CELLS ? 'draw' : 'playing';
  return { rule: state.rule, board, moves, status, line };
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export function replay(rule: Rule, moves: readonly number[]): GameState {
  return moves.reduce(playMove, createGame(rule));
}

/** Who made the last move, which is the winner of a won game. */
export const lastSide = (state: GameState): Side => sideToMove(state.moves.length - 1);
