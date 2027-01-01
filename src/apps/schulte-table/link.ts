import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { isOrder, isRun, isSeed, isSize, orders, type Setup } from './rules.ts';

/** A friend's table and the times at which they found each number. */
export type Challenge = Setup & { seed: number; run: readonly number[] };

const PREFIX = '#t=';

/** The URL fragment for "the same table, against my run". Steps are sent as gaps, which are shorter. */
export function challengeFragment({ size, order, seed, run }: Challenge): string {
  if (!isRun(run, size)) return '';
  const gaps = run.map((split, step) => split - (step ? run[step - 1] : 0));
  return PREFIX + encodeLinkState([size, orders.indexOf(order), seed, ...gaps]);
}

/** Read an untrusted fragment. Anything but a whole, possible run gives null, so a normal game opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(PREFIX)) return null;
  try {
    const value = decodeLinkState(fragment.slice(PREFIX.length));
    if (!Array.isArray(value)) return null;
    const [size, orderIndex, seed, ...gaps] = value as unknown[];
    const order = pickAt(orders, orderIndex);
    if (!isSize(size) || !isOrder(order) || !isSeed(seed) || gaps.length !== size * size) return null;
    if (!gaps.every((gap) => Number.isInteger(gap) && (gap as number) >= 0)) return null;
    let time = 0;
    const run = (gaps as number[]).map((gap) => (time += gap));
    return isRun(run, size) ? { size, order, seed, run } : null;
  } catch {
    return null;
  }
}
