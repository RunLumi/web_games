import { sideToMove, type Side } from '../../lib/game/turns.ts';

export const BOARDS = 9;
export const CELLS = BOARDS * 9;

/** `classic`: no three boards in a row is a tie. `majority`: the side with more boards wins it. */
export type Rule = 'classic' | 'majority';
export const rules: readonly Rule[] = ['classic', 'majority'];

/** 0 is an empty square, 1 is X (moves first) and 2 is O. */
export type Square = 0 | 1 | 2;
/** 0 is still open, 1 or 2 is the side that won it and 3 is full with no winner. */
export type BoardResult = 0 | 1 | 2 | 3;

export type GameState = {
  rule: Rule;
  /** Square `board × 9 + place`; boards and places both count from 0, row by row. */
  squares: readonly Square[];
  boards: readonly BoardResult[];
  /** The board the next move must go to, or null when any open board will do. */
  nextBoard: number | null;
  moves: readonly number[];
  status: 'playing' | 'won' | 'draw';
  /** 0 until someone wins. Under `majority` it can be the side that did not move last. */
  winner: 0 | Side;
  /** The three small boards in a row, or an empty list. */
  line: readonly number[];
};

/** Rows, columns and diagonals of a 3 × 3 grid. */
export const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export const boardOf = (cell: number): number => Math.floor(cell / 9);
export const placeOf = (cell: number): number => cell % 9;

export function createGame(rule: Rule): GameState {
  if (!rules.includes(rule)) throw new RangeError('The rule must be classic or majority.');
  return {
    rule,
    squares: Array<Square>(CELLS).fill(0),
    boards: Array<BoardResult>(BOARDS).fill(0),
    nextBoard: null,
    moves: [],
    status: 'playing',
    winner: 0,
    line: [],
  };
}

const lineOf = (grid: readonly number[], side: Side) =>
  LINES.find((line) => line.every((place) => grid[place] === side));

export function canPlay(state: GameState, cell: number): boolean {
  if (state.status !== 'playing' || state.squares[cell] !== 0) return false;
  const board = boardOf(cell);
  return state.boards[board] === 0 && (state.nextBoard === null || state.nextBoard === board);
}

function finish(
  rule: Rule,
  boards: readonly BoardResult[],
  side: Side,
): Pick<GameState, 'status' | 'winner' | 'line'> {
  const line = lineOf(boards, side);
  if (line) return { status: 'won', winner: side, line };
  if (boards.includes(0)) return { status: 'playing', winner: 0, line: [] };
  const lead =
    boards.filter((result) => result === 1).length - boards.filter((result) => result === 2).length;
  if (rule === 'classic' || lead === 0) return { status: 'draw', winner: 0, line: [] };
  return { status: 'won', winner: lead > 0 ? 1 : 2, line: [] };
}

export function playMove(state: GameState, cell: number): GameState {
  if (state.status !== 'playing') throw new Error('The game is finished.');
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS) {
    throw new RangeError(`A move must be a square from 0 to ${CELLS - 1}.`);
  }
  if (state.squares[cell] !== 0) throw new Error('That square is already taken.');
  if (!canPlay(state, cell)) throw new Error('That board is not open for this move.');

  const side = sideToMove(state.moves.length);
  const board = boardOf(cell);
  const squares = state.squares.with(cell, side);
  const grid = squares.slice(board * 9, board * 9 + 9);
  const result: BoardResult = lineOf(grid, side) ? side : grid.every(Boolean) ? 3 : 0;
  const boards = state.boards.with(board, result);
  const target = placeOf(cell);
  const end = finish(state.rule, boards, side);
  return {
    rule: state.rule,
    squares,
    boards,
    nextBoard: end.status === 'playing' && boards[target] === 0 ? target : null,
    moves: [...state.moves, cell],
    ...end,
  };
}

/**
 * Where a legal move sends the other side: a board, null when any open board will do, or undefined
 * when the move ends the game.
 */
export function boardAfter(state: GameState, cell: number): number | null | undefined {
  const after = playMove(state, cell);
  return after.status === 'playing' ? after.nextBoard : undefined;
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export function replay(rule: Rule, moves: readonly number[]): GameState {
  return moves.reduce(playMove, createGame(rule));
}
