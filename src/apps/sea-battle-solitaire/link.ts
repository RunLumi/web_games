import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { isLevel, isSeed, isSize, levels, sizes, type Setup } from './rules.ts';
import { isHintCount, isTime } from './saved.ts';

/** A friend's puzzle and how they did on it. */
export type Challenge = Setup & { seed: number; time: number; hints: number };

const PREFIX = '#p=';

/** The URL fragment for "the same puzzle, against my time". It holds no answer. */
export function challengeFragment({ size, level, seed, time, hints }: Challenge): string {
  return PREFIX + encodeLinkState([sizes.indexOf(size), levels.indexOf(level), seed, time, hints]);
}

/** Read an untrusted fragment. Anything damaged gives null, so a normal puzzle opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(PREFIX)) return null;
  try {
    const value = decodeLinkState(fragment.slice(PREFIX.length));
    if (!Array.isArray(value) || value.length !== 5) return null;
    const [sizeIndex, levelIndex, seed, time, hints] = value as unknown[];
    const size = pickAt(sizes, sizeIndex);
    const level = pickAt(levels, levelIndex);
    if (!isSize(size) || !isLevel(level) || !isSeed(seed) || !isTime(time) || !isHintCount(hints))
      return null;
    return { size, level, seed, time, hints };
  } catch {
    return null;
  }
}
