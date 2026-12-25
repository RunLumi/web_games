import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { isSeed, isSize, sizes, type Size } from './rules.ts';
import { isCount, isTime } from './saved.ts';

/** How a friend did on a picture. */
export type Rival = { time: number; hints: number };
export type Challenge = { size: Size; seed: number } & Rival;

const PREFIX = '#n=';

/** The URL fragment for "the same picture, against my time". It does not show the picture. */
export const challengeFragment = ({ size, seed, time, hints }: Challenge): string =>
  PREFIX + encodeLinkState([sizes.indexOf(size), seed, time, hints]);

/** Read an untrusted fragment. Anything damaged gives null, so a normal picture opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(PREFIX)) return null;
  try {
    const value = decodeLinkState(fragment.slice(PREFIX.length));
    if (!Array.isArray(value) || value.length !== 4) return null;
    const [sizeIndex, seed, time, hints] = value as unknown[];
    const size = typeof sizeIndex === 'number' ? sizes[sizeIndex] : null;
    if (!isSize(size) || !isSeed(seed) || !isTime(time) || !isCount(hints)) return null;
    return { size, seed, time, hints };
  } catch {
    return null;
  }
}
