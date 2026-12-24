/** Shared by games where two sides take turns and a game is the list of its moves. X moves first. */
export type Side = 1 | 2;

export type Turns<R extends string = string> = {
  rule: R;
  moves: readonly number[];
  status: 'playing' | 'won' | 'draw';
  /** Set these two only when a move can leave the turn where it is. Otherwise the sides alternate. */
  turn?: Side;
  /** Who made each move. */
  movers?: readonly Side[];
};

export type Level = 'easy' | 'medium' | 'hard';
export const levels: readonly Level[] = ['easy', 'medium', 'hard'];

/** Whose turn it is after this many moves. */
export const sideToMove = (moveCount: number): Side => (moveCount % 2 === 0 ? 1 : 2);

type TurnOrder = Pick<Turns, 'moves' | 'turn' | 'movers'>;

/** Whose turn it is in this game. */
export const turnOf = (game: TurnOrder): Side => game.turn ?? sideToMove(game.moves.length);

const moverOf = (game: TurnOrder, index: number): Side => game.movers?.[index] ?? sideToMove(index);

/** Who made the last move. */
export const lastSide = (game: TurnOrder): Side => moverOf(game, game.moves.length - 1);

/** How many of the moves this side made. */
export const moveCountOf = (game: TurnOrder, side: Side): number =>
  game.moves.filter((_, index) => moverOf(game, index) === side).length;

/** How many turns this side has had, for games in which one turn can be several moves in the list. */
export const turnCountOf = (game: TurnOrder, side: Side): number =>
  game.moves.filter(
    (_, index) => moverOf(game, index) === side && (index === 0 || moverOf(game, index - 1) !== side),
  ).length;

/** Where this side's latest move is in the list, or -1. */
export const lastMoveOf = (game: TurnOrder, side: Side): number =>
  game.moves.findLastIndex((_, index) => moverOf(game, index) === side);

export const otherSide = (side: Side): Side => (side === 1 ? 2 : 1);

export const markOf = (side: Side): 'X' | 'O' => (side === 1 ? 'X' : 'O');
