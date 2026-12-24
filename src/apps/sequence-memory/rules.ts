import { createRandom } from '../../lib/game/random.ts';

/** Four lights with a colour and a shape each, or 3 × 3 or 4 × 4 panes of one colour. */
export const boards = [4, 9, 16] as const;
export type Board = (typeof boards)[number];
export const orders = ['forward', 'backward'] as const;
export type Order = (typeof orders)[number];

export type Setup = { board: Board; order: Order };
/** What ended a game: the light that was tapped and the one that was due. */
export type Miss = { tapped: number; right: number };
export type Round = {
  setup: Setup;
  seed: number;
  steps: readonly number[];
  /** How many steps of the current sequence are repeated so far. */
  entered: number;
  status: 'playing' | 'lost' | 'won';
  miss: Miss | null;
};
/** Two players on one phone: repeat the sequence, then add one light. */
export type Duel = {
  board: Board;
  steps: readonly number[];
  entered: number;
  turn: 0 | 1;
  winner: 0 | 1 | null;
  miss: Miss | null;
};

export const MAX_STEPS = 100;

export const isBoard = (value: unknown): value is Board => boards.includes(value as Board);
export const isOrder = (value: unknown): value is Order => orders.includes(value as Order);
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;
export const isScore = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_STEPS;

/**
 * The first steps of a seed's endless sequence, so a longer one starts with the shorter one.
 * On 9 and 16 panes a light never follows itself; on four lights it may do so once.
 */
export function sequenceOf(board: Board, seed: number, length: number): number[] {
  if (!isBoard(board)) throw new RangeError('The board must have 4, 9 or 16 lights.');
  if (!isSeed(seed)) throw new RangeError('The seed must be a whole number from 0 to 4294967295.');
  if (!Number.isInteger(length) || length < 0 || length > MAX_STEPS) {
    throw new RangeError(`The length must be a whole number from 0 to ${MAX_STEPS}.`);
  }
  const random = createRandom(seed);
  const pick = (steps: readonly number[]) => {
    const last = steps.at(-1);
    const isBarred = last !== undefined && (board > 4 || steps.at(-2) === last);
    const choice = Math.floor(random() * (isBarred ? board - 1 : board));
    return isBarred && choice >= last ? choice + 1 : choice;
  };
  return Array.from({ length }).reduce<number[]>((steps) => [...steps, pick(steps)], []);
}

export const startRound = (setup: Setup, seed: number): Round => ({
  setup,
  seed,
  steps: sequenceOf(setup.board, seed, 1),
  entered: 0,
  status: 'playing',
  miss: null,
});

/** The longest sequence repeated without a mistake. */
export const scoreOf = ({ steps, status }: Round): number =>
  status === 'won' ? steps.length : steps.length - 1;

function checkTile(board: Board, tile: number) {
  if (!Number.isInteger(tile) || tile < 0 || tile >= board) throw new RangeError('No such light.');
}

export function tapRound(
  round: Round,
  tile: number,
): { round: Round; tap: 'right' | 'complete' | 'wrong' | 'ignored' } {
  const { setup, seed, steps, entered } = round;
  checkTile(setup.board, tile);
  if (round.status !== 'playing') return { round, tap: 'ignored' };
  const right = steps[setup.order === 'forward' ? entered : steps.length - 1 - entered];
  if (tile !== right) {
    return { round: { ...round, status: 'lost', miss: { tapped: tile, right } }, tap: 'wrong' };
  }
  if (entered + 1 < steps.length) return { round: { ...round, entered: entered + 1 }, tap: 'right' };
  if (steps.length === MAX_STEPS) {
    return { round: { ...round, entered: MAX_STEPS, status: 'won' }, tap: 'complete' };
  }
  const longer = sequenceOf(setup.board, seed, steps.length + 1);
  return { round: { ...round, steps: longer, entered: 0 }, tap: 'complete' };
}

export function startDuel(board: Board): Duel {
  if (!isBoard(board)) throw new RangeError('The board must have 4, 9 or 16 lights.');
  return { board, steps: [], entered: 0, turn: 0, winner: null, miss: null };
}

export function tapDuel(
  duel: Duel,
  tile: number,
): { duel: Duel; tap: 'right' | 'added' | 'wrong' | 'ignored' } {
  const { board, steps, entered, turn } = duel;
  checkTile(board, tile);
  if (duel.winner !== null) return { duel, tap: 'ignored' };
  const other = turn === 0 ? 1 : 0;
  if (entered === steps.length) {
    return { duel: { ...duel, steps: [...steps, tile], entered: 0, turn: other }, tap: 'added' };
  }
  const right = steps[entered];
  if (tile !== right) {
    return { duel: { ...duel, winner: other, miss: { tapped: tile, right } }, tap: 'wrong' };
  }
  // Nothing can be added to the longest sequence, so repeating it wins.
  const winner = entered + 1 === MAX_STEPS ? turn : null;
  return { duel: { ...duel, entered: entered + 1, winner }, tap: 'right' };
}
