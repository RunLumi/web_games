import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { ruleSets, rules, type Rule } from './rules.ts';

const CHALLENGE_PREFIX = '#c=';

/**
 * A dare to sink the fleet the computer hid from someone else, in fewer shots. The link holds the
 * seed of the computer's fleet. A player's own fleet is never in a link.
 */
export type Challenge = { rule: Rule; seed: number; shots: number };

function isChallenge({ rule, seed, shots }: Partial<Challenge>): boolean {
  if (!rule || !rules.includes(rule)) return false;
  const { size, ships } = ruleSets[rule];
  const fewest = ships.reduce((sum, length) => sum + length, 0);
  const isWithin = (value: unknown, low: number, high: number) =>
    Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
  return isWithin(seed, 0, 0xffff_ffff) && isWithin(shots, fewest, size * size);
}

export function challengeFragment({ rule, seed, shots }: Challenge): string {
  if (!isChallenge({ rule, seed, shots })) return '';
  return CHALLENGE_PREFIX + encodeLinkState({ r: rules.indexOf(rule), s: seed, n: shots });
}

/** Read an untrusted fragment. Anything but a valid challenge gives null, so a normal game opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(CHALLENGE_PREFIX)) return null;
  try {
    const value = decodeLinkState<{ r?: unknown; s?: unknown; n?: unknown } | null>(
      fragment.slice(CHALLENGE_PREFIX.length),
    );
    const challenge = {
      rule: typeof value?.r === 'number' ? rules[value.r] : undefined,
      seed: value?.s as number,
      shots: value?.n as number,
    };
    return isChallenge(challenge) ? (challenge as Challenge) : null;
  } catch {
    return null;
  }
}
