/** Shared by games where two sides take turns and a game is the list of its moves. X moves first. */
export type Side = 1 | 2;

export type Turns<R extends string = string> = {
  rule: R;
  moves: readonly number[];
  status: 'playing' | 'won' | 'draw';
};

export type Level = 'easy' | 'medium' | 'hard';
export const levels: readonly Level[] = ['easy', 'medium', 'hard'];

/** Whose turn it is after this many moves. */
export const sideToMove = (moveCount: number): Side => (moveCount % 2 === 0 ? 1 : 2);

/** Who made the last move. */
export const lastSide = (game: { moves: readonly number[] }): Side => sideToMove(game.moves.length - 1);

export const otherSide = (side: Side): Side => (side === 1 ? 2 : 1);

export const markOf = (side: Side): 'X' | 'O' => (side === 1 ? 'X' : 'O');
