import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { isLevel, isSeed, isSize, levels, sizes, type Setup } from './rules.ts';
import { isCount, isTime } from './saved.ts';

/** How a friend did on a board. */
export type Rival = { time: number; hints: number; mistakes: number };
export type Challenge = Setup & { seed: number } & Rival;

const PREFIX = '#m=';

/** The URL fragment for "the same board, against my time". It names no mine. */
export function challengeFragment(sent: Challenge): string {
  const { size, level, seed, time, hints, mistakes } = sent;
  return (
    PREFIX + encodeLinkState([sizes.indexOf(size), levels.indexOf(level), seed, time, hints, mistakes])
  );
}

/** Read an untrusted fragment. Anything damaged gives null, so a normal board opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(PREFIX)) return null;
  try {
    const value = decodeLinkState(fragment.slice(PREFIX.length));
    if (!Array.isArray(value) || value.length !== 6) return null;
    const [sizeIndex, levelIndex, seed, time, hints, mistakes] = value as unknown[];
    const size = pickAt(sizes, sizeIndex);
    const level = pickAt(levels, levelIndex);
    if (!isSize(size) || !isLevel(level) || !isSeed(seed)) return null;
    if (!isTime(time) || !isCount(hints) || !isCount(mistakes)) return null;
    return { size, level, seed, time, hints, mistakes };
  } catch {
    return null;
  }
}
