import { boardFragment, readBoard } from './board-link.ts';
import {
  MAX_SEATS,
  MIN_SEATS,
  moveFrom,
  squaresOf,
  type Board,
  type Game,
  type Options,
} from './rules.ts';

export const STORAGE_KEY = 'lumi.webgames.snakes-and-ladders.v1';

/** The link of the last own board. It has its own place, so that a second tab cannot undo it. */
export const OWN_KEY = `${STORAGE_KEY}.own`;

/** The board on the table with its game. */
export type Table = {
  board: Board;
  game: Game;
  /** Who is played by the computer. */
  computers: readonly boolean[];
  options: Options;
  /** Games won on this board by each seat. */
  wins: readonly number[];
  /** Who threw first, so that the next game can begin with someone else. */
  first: number;
};

export function packTable({ board, game, computers, options, wins, first }: Table): string {
  const { places, throws, turn, last, asked } = game;
  return JSON.stringify({
    board: boardFragment(board),
    places,
    throws,
    turn,
    // Only an open question needs the throw that led to it.
    asked: asked && last ? [last.from, last.roll] : null,
    computers,
    options,
    wins,
    first,
  });
}

const isCount = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

/** Stored data can be old, damaged or changed by hand. Null when it is not one whole table. */
export function unpackTable(text: string | null): Table | null {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const data = raw as Record<string, unknown>;
    if (typeof data.board !== 'string') return null;
    const board = readBoard(data.board);
    if (!board) return null;
    const last = squaresOf(board.size);
    const { places, throws, wins, computers } = data;
    if (!Array.isArray(places) || places.length < MIN_SEATS || places.length > MAX_SEATS) return null;
    const isList = (list: unknown, most: number): list is number[] =>
      Array.isArray(list) &&
      list.length === places.length &&
      list.every((value) => isCount(value, most));
    if (!isList(places, last) || !isList(throws, 1e6) || !isList(wins, 1e6)) return null;
    if (
      !Array.isArray(computers) ||
      computers.length !== places.length ||
      !computers.every((value) => typeof value === 'boolean')
    ) {
      return null;
    }
    if (!isCount(data.turn, places.length - 1) || !isCount(data.first, places.length - 1)) return null;
    if (!data.options || typeof data.options !== 'object' || Array.isArray(data.options)) return null;
    const given = data.options as Record<string, unknown>;
    if (typeof given.exact !== 'boolean' || typeof given.again !== 'boolean') return null;
    const options: Options = { exact: given.exact, again: given.again };
    const winner = places.indexOf(last);
    const game: Game = {
      places,
      throws,
      turn: data.turn,
      winner: winner < 0 ? null : winner,
      last: null,
      asked: null,
    };
    if (data.asked !== null) {
      if (winner >= 0 || !Array.isArray(data.asked) || data.asked.length !== 2) return null;
      const [from, roll] = data.asked as unknown[];
      if (typeof from !== 'number' || typeof roll !== 'number') return null;
      const asked = board.notes.find(({ square }) => square === places[game.turn]);
      if (!asked) return null;
      const moved = moveFrom(board, from, roll, options.exact);
      if (moved.to !== places[game.turn]) return null;
      game.asked = asked;
      game.last = { ...moved, seat: game.turn, from, roll };
    }
    return {
      board,
      game,
      computers,
      options,
      wins,
      first: data.first,
    };
  } catch {
    return null;
  }
}
