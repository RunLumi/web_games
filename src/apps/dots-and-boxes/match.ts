import type { Side, Turns } from '../../lib/game/turns.ts';
import { applyMove, createGame as createBoard, type Edge, type GameState } from './rules.ts';

/** Boxes per side of the square board. The order is part of every link: only add to the end. */
export const sizes = { standard: 3, large: 4 } as const;
export type Rule = keyof typeof sizes;
export const rules = ['standard', 'large'] as const satisfies readonly Rule[];

/**
 * A game as the list of its lines. A line is a number: first the horizontal ones, row by row from the
 * top, then the vertical ones.
 */
export type DotsGame = Turns<Rule> & {
  turn: Side;
  movers: readonly Side[];
  board: GameState;
};

export const lineCount = (rule: Rule): number => 2 * sizes[rule] * (sizes[rule] + 1);
export const MAX_LINES = lineCount('large');

export function edgeOf(rule: Rule, line: number): Edge {
  const size = sizes[rule];
  if (!Number.isInteger(line) || line < 0 || line >= lineCount(rule)) {
    throw new RangeError('The line is outside the board.');
  }
  const vertical = line - size * (size + 1);
  return vertical < 0
    ? { orientation: 'horizontal', row: Math.floor(line / size), col: line % size }
    : { orientation: 'vertical', row: Math.floor(vertical / (size + 1)), col: vertical % (size + 1) };
}

export function lineOf(rule: Rule, { orientation, row, col }: Edge): number {
  const size = sizes[rule];
  return orientation === 'horizontal' ? row * size + col : size * (size + 1) + row * (size + 1) + col;
}

export function createGame(rule: Rule): DotsGame {
  if (!rules.includes(rule)) throw new RangeError('Unknown board.');
  const board = createBoard(sizes[rule], sizes[rule]);
  return { rule, moves: [], movers: [], status: 'playing', turn: 1, board };
}

export function playMove(game: DotsGame, line: number): DotsGame {
  const { state } = applyMove(game.board, edgeOf(game.rule, line));
  const [first, second] = state.scores;
  return {
    ...game,
    moves: [...game.moves, line],
    movers: [...game.movers, game.turn],
    status: state.status === 'playing' ? 'playing' : first === second ? 'draw' : 'won',
    turn: state.turn === 0 ? 1 : 2,
    board: state,
  };
}

export const replay = (rule: Rule, moves: readonly number[]): DotsGame =>
  moves.reduce(playMove, createGame(rule));

/** The lines of the latest turn, which is longer than one after closing a box. */
export function latestTurn({ moves, movers }: DotsGame): readonly number[] {
  const before = movers.findLastIndex((side) => side !== movers.at(-1));
  return moves.slice(before + 1);
}

export const scoreOf = (game: DotsGame): readonly [number, number] => game.board.scores;

export const winnerOf = (game: DotsGame): Side => (game.board.scores[0] > game.board.scores[1] ? 1 : 2);
