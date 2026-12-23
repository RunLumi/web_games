import { otherSide, type Side, type Turns } from '../../lib/game/turns.ts';

/**
 * How a move ends. `capture`: a last stone in an empty pit of your own takes the pit opposite.
 * `avalanche`: a last stone in a filled pit picks that pit up and carries on.
 * The order is part of every link: only add to the end.
 */
export const rules = ['capture', 'avalanche'] as const;
export type Rule = (typeof rules)[number];

export const PITS_PER_SIDE = 6;
export const STONES_PER_PIT = 4;
export const STONES = 2 * PITS_PER_SIDE * STONES_PER_PIT;

/**
 * The places of the board in the direction of play. Side 1 owns pits 0 to 5 and store 6, side 2 owns
 * pits 7 to 12 and store 13.
 */
const PLACES = 14;
export const storeOf = (side: Side): number => (side === 1 ? 6 : 13);
export const pitsOf = (side: Side): readonly number[] =>
  Array.from({ length: PITS_PER_SIDE }, (_, index) => index + (side === 1 ? 0 : 7));
export const isStore = (place: number): boolean => place === 6 || place === 13;
export const sideOfPlace = (place: number): Side => (place <= 6 ? 1 : 2);
/** The number players see: 1 to 6 for each side, in the direction of play. */
export const pitNumberOf = (pit: number): number => (pit % 7) + 1;
export const oppositeOf = (pit: number): number => 12 - pit;

export type GameState = Turns<Rule> & {
  turn: Side;
  movers: readonly Side[];
  /** Stones in each place, stores included. */
  board: readonly number[];
  /** Where the last stone of the last move came to rest, before anything was taken. */
  landed: number | null;
  /** The last move ended in the mover's store, so the same side plays again. */
  again: boolean;
};

export function createGame(rule: Rule): GameState {
  if (!rules.includes(rule)) throw new RangeError('The rule must be capture or avalanche.');
  const board = Array.from({ length: PLACES }, (_, place) => (isStore(place) ? 0 : STONES_PER_PIT));
  return {
    rule,
    moves: [],
    movers: [],
    status: 'playing',
    turn: 1,
    board,
    landed: null,
    again: false,
  };
}

/**
 * Play one move on `board`, which is changed in place so the computer can search quickly. Returns
 * where the last stone landed. `onStep` sees the board after every stone and every taking.
 */
export function sow(
  board: number[],
  pit: number,
  side: Side,
  rule: Rule,
  onStep?: (place: number) => void,
): number {
  const ownStore = storeOf(side);
  const otherStore = storeOf(otherSide(side));
  let place = pit;
  // Every lap leaves a stone in the store, so an avalanche always comes to an end.
  do {
    let hand = board[place];
    board[place] = 0;
    onStep?.(place);
    while (hand > 0) {
      place = (place + 1) % PLACES;
      if (place === otherStore) continue;
      board[place]++;
      hand--;
      onStep?.(place);
    }
  } while (rule === 'avalanche' && !isStore(place) && board[place] > 1);

  if (rule === 'capture' && !isStore(place) && sideOfPlace(place) === side && board[place] === 1) {
    const opposite = oppositeOf(place);
    if (board[opposite] > 0) {
      board[ownStore] += board[opposite] + 1;
      board[opposite] = 0;
      board[place] = 0;
      onStep?.(ownStore);
    }
  }
  return place;
}

/** When one side has no stones left to play, the other side keeps its own. True when the game ends. */
export function sweep(board: number[]): boolean {
  const sums = ([1, 2] as const).map((side) => pitsOf(side).reduce((sum, pit) => sum + board[pit], 0));
  if (sums[0] > 0 && sums[1] > 0) return false;
  for (const side of [1, 2] as const) {
    board[storeOf(side)] += sums[side - 1];
    for (const pit of pitsOf(side)) board[pit] = 0;
  }
  return true;
}

export const legalMoves = ({ status, turn, board }: GameState): readonly number[] =>
  status === 'playing' ? pitsOf(turn).filter((pit) => board[pit] > 0) : [];

/** Stones in the stores of side 1 and side 2. */
export const scoreOf = ({ board }: Pick<GameState, 'board'>): readonly [number, number] => [
  board[6],
  board[13],
];

export function winnerOf(game: GameState): Side {
  const [first, second] = scoreOf(game);
  return first > second ? 1 : 2;
}

function assertPlayable(game: GameState, pit: number) {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  if (!Number.isInteger(pit) || !pitsOf(game.turn).includes(pit)) {
    throw new RangeError('A move must be a pit of the side to move.');
  }
  if (!game.board[pit]) throw new Error('An empty pit cannot be played.');
}

export function playMove(game: GameState, pit: number): GameState {
  assertPlayable(game, pit);
  const { rule, turn } = game;
  const board = [...game.board];
  const landed = sow(board, pit, turn, rule);
  const isOver = sweep(board);
  const again = !isOver && landed === storeOf(turn);
  const [first, second] = scoreOf({ board });
  return {
    rule,
    moves: [...game.moves, pit],
    movers: [...game.movers, turn],
    status: !isOver ? 'playing' : first === second ? 'draw' : 'won',
    turn: again || isOver ? turn : otherSide(turn),
    board,
    landed,
    again,
  };
}

/** One picture of a move under way: the board and the place that just changed. */
export type Step = { board: readonly number[]; place: number };

/** Every picture of a legal move, in order, ending before a final sweep. */
export function stepsOf(game: GameState, pit: number): readonly Step[] {
  assertPlayable(game, pit);
  const board = [...game.board];
  const steps: Step[] = [];
  sow(board, pit, game.turn, game.rule, (place) => steps.push({ board: [...board], place }));
  return steps;
}

/** Where the last stone of this move would land, or null when the pit cannot be played. */
export const landingOf = (game: GameState, pit: number): number | null =>
  legalMoves(game).includes(pit) ? sow([...game.board], pit, game.turn, game.rule) : null;

/** Rebuild a game from its moves. Throws on the first illegal one. */
export const replay = (rule: Rule, moves: readonly number[]): GameState =>
  moves.reduce(playMove, createGame(rule));
