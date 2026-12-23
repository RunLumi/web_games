import { otherSide, type Side, type Turns } from '../../lib/game/turns.ts';

/** Squares per side of the board. The order of `rules` is part of every link: only add to the end. */
export const sizes = { standard: 8, small: 6 } as const;
export type Rule = keyof typeof sizes;
export const rules = ['standard', 'small'] as const satisfies readonly Rule[];

/** 0 is an empty square, 1 is dark (moves first) and 2 is light. */
export type Square = 0 | Side;

export type GameState = Turns<Rule> & {
  turn: Side;
  movers: readonly Side[];
  /** Square `row × size + column`; both count from 0 at the top left. */
  board: readonly Square[];
  /** The discs that the last move turned over. */
  flipped: readonly number[];
  /** The side that just missed its turn because it had no move. */
  passed: Side | null;
};

const DIRECTIONS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
] as const;

type Position = Pick<GameState, 'rule' | 'board'>;

export function createGame(rule: Rule): GameState {
  if (!rules.includes(rule)) throw new RangeError('The board must be standard or small.');
  const size = sizes[rule];
  const middle = size / 2;
  const at = (row: number, column: number) => row * size + column;
  const board = Array<Square>(size * size)
    .fill(0)
    .with(at(middle - 1, middle - 1), 2)
    .with(at(middle, middle), 2)
    .with(at(middle - 1, middle), 1)
    .with(at(middle, middle - 1), 1);
  return {
    rule,
    moves: [],
    movers: [],
    status: 'playing',
    turn: 1,
    board,
    flipped: [],
    passed: null,
  };
}

function trappedBy({ rule, board }: Position, cell: number, side: Side): number[] {
  if (board[cell] !== 0) return [];
  const size = sizes[rule];
  const row = Math.floor(cell / size);
  const column = cell % size;
  return DIRECTIONS.flatMap(([rowStep, columnStep]) => {
    const line: number[] = [];
    let r = row + rowStep;
    let c = column + columnStep;
    while (r >= 0 && r < size && c >= 0 && c < size) {
      const square = board[r * size + c];
      if (square === side) return line;
      if (square === 0) return [];
      line.push(r * size + c);
      r += rowStep;
      c += columnStep;
    }
    return [];
  });
}

/** The discs that the side to move would turn over here. An illegal square gives none. */
export const flipsOf = (game: GameState, cell: number): readonly number[] =>
  game.status === 'playing' ? trappedBy(game, cell, game.turn) : [];

const movesFor = (position: Position, side: Side): number[] =>
  position.board.flatMap((_, cell) => (trappedBy(position, cell, side).length ? [cell] : []));

export const legalMoves = (game: GameState): readonly number[] =>
  game.status === 'playing' ? movesFor(game, game.turn) : [];

/** How many discs dark and light have. */
export const scoreOf = ({ board }: Position): readonly [number, number] => [
  board.filter((square) => square === 1).length,
  board.filter((square) => square === 2).length,
];

export function winnerOf(game: GameState): Side {
  const [dark, light] = scoreOf(game);
  return dark > light ? 1 : 2;
}

export function playMove(game: GameState, cell: number): GameState {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  if (!Number.isInteger(cell) || cell < 0 || cell >= game.board.length) {
    throw new RangeError(`A move must be a square from 0 to ${game.board.length - 1}.`);
  }
  const { rule, turn } = game;
  const flipped = trappedBy(game, cell, turn);
  if (!flipped.length) throw new Error('A move must turn over at least one disc.');

  const changed = new Set([cell, ...flipped]);
  const board = game.board.map((square, index) => (changed.has(index) ? turn : square));
  const next = otherSide(turn);
  const nextCanMove = movesFor({ rule, board }, next).length > 0;
  const isOver = !nextCanMove && movesFor({ rule, board }, turn).length === 0;
  const [dark, light] = scoreOf({ rule, board });
  return {
    rule,
    moves: [...game.moves, cell],
    movers: [...game.movers, turn],
    status: !isOver ? 'playing' : dark === light ? 'draw' : 'won',
    turn: nextCanMove ? next : turn,
    board,
    flipped,
    passed: nextCanMove || isOver ? null : next,
  };
}

/** Rebuild a game from its moves. Throws on the first illegal one. */
export const replay = (rule: Rule, moves: readonly number[]): GameState =>
  moves.reduce(playMove, createGame(rule));
