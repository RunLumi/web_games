import { createRandom } from '../../lib/game/random.ts';

export const sizes = [3, 4, 5, 6, 7] as const;
export type Size = (typeof sizes)[number];
/** Counting up, counting down, or black up and red down in turns (the Gorbov table). */
export const orders = ['up', 'down', 'redBlack'] as const;
export type Order = (typeof orders)[number];

export type Setup = { size: Size; order: Order };
export type Label = { value: number; red: boolean };
export type Table = Setup & {
  seed: number;
  /** For each square, the step at which it must be tapped, from 0. */
  steps: readonly number[];
};
export type Round = {
  table: Table;
  misses: number;
  /** When each square was found, in hundredths of a second from the start. */
  splits: readonly number[];
};
export type Tap = 'found' | 'miss' | 'ignored';

/** One hour. A round left open longer stops counting here. */
export const MAX_TIME = 360_000;
export const MAX_MISSES = 9_999;

export const isSize = (value: unknown): value is Size => sizes.includes(value as Size);
export const isOrder = (value: unknown): value is Order => orders.includes(value as Order);
export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

/** What is written on the square of a step. */
export function labelOf({ size, order }: Setup, step: number): Label {
  const count = size * size;
  if (!Number.isInteger(step) || step < 0 || step >= count) throw new RangeError('No such step.');
  if (order === 'up') return { value: step + 1, red: false };
  if (order === 'down') return { value: count - step, red: false };
  const turn = Math.floor(step / 2);
  return step % 2 ? { value: Math.floor(count / 2) - turn, red: true } : { value: turn + 1, red: false };
}

export function createTable({ size, order }: Setup, seed: number): Table {
  if (!isSize(size)) throw new RangeError('The size must be 3, 4, 5, 6 or 7.');
  if (!isOrder(order)) throw new RangeError('The order must be up, down or redBlack.');
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  const random = createRandom(seed);
  const steps = Array.from({ length: size * size }, (_, step) => step);
  for (let last = steps.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [steps[last], steps[other]] = [steps[other], steps[last]];
  }
  return { size, order, seed, steps };
}

export const createRound = (table: Table): Round => ({ table, misses: 0, splits: [] });

export const isFinished = ({ table, splits }: Round): boolean => splits.length === table.steps.length;

/** Tap a square at a time in hundredths of a second. A miss is counted and costs only the time it took. */
export function tapSquare(round: Round, square: number, time: number): { round: Round; tap: Tap } {
  const { table, splits, misses } = round;
  const step = table.steps[square];
  if (!Number.isInteger(square) || step === undefined) throw new RangeError('No such square.');
  if (!Number.isFinite(time) || time < 0) throw new RangeError('The time must be zero or more.');
  // A second tap on a found square is an impatient finger, not a wrong answer.
  if (step < splits.length) return { round, tap: 'ignored' };
  if (step > splits.length) {
    return { round: { ...round, misses: Math.min(misses + 1, MAX_MISSES) }, tap: 'miss' };
  }
  const split = Math.min(MAX_TIME, Math.max(Math.round(time), splits.at(-1) ?? 0));
  return { round: { ...round, splits: [...splits, split] }, tap: 'found' };
}

/** True for the times of one whole round of this size: whole, in order and within the limit. */
export function isRun(value: unknown, size: Size): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === size * size &&
    value.every(
      (split, step) =>
        Number.isInteger(split) && split >= (step ? value[step - 1] : 0) && split <= MAX_TIME,
    ) &&
    value.at(-1) > 0
  );
}

/** How many squares a recorded run had found by a time. */
export const foundBy = (run: readonly number[], time: number): number =>
  run.filter((split) => split <= time).length;
