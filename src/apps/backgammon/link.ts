import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import { rules, type Rule } from './rules.ts';

const CHALLENGE_PREFIX = '#c=';
/** Far above the longest games seen in tests. */
const MAX_TURNS = 999;

/** A dare to beat the same computer with the same dice in fewer turns. It holds no moves. */
export type Challenge = { rule: Rule; level: Level; seed: number; turns: number };

function isChallenge({ rule, level, seed, turns }: Partial<Challenge>): boolean {
  const isWithin = (value: unknown, low: number, high: number) =>
    Number.isInteger(value) && (value as number) >= low && (value as number) <= high;
  return (
    rules.includes(rule as Rule) &&
    levels.includes(level as Level) &&
    isWithin(seed, 0, 0xffff_ffff) &&
    isWithin(turns, 1, MAX_TURNS)
  );
}

export function challengeFragment(challenge: Challenge): string {
  if (!isChallenge(challenge)) return '';
  const { rule, level, seed, turns } = challenge;
  return (
    CHALLENGE_PREFIX +
    encodeLinkState({ r: rules.indexOf(rule), l: levels.indexOf(level), s: seed, n: turns })
  );
}

/** Read an untrusted fragment. Anything but a valid challenge gives null, so a normal game opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(CHALLENGE_PREFIX)) return null;
  try {
    const value = decodeLinkState<unknown>(fragment.slice(CHALLENGE_PREFIX.length));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    if (!['r', 'l', 's', 'n'].every((key) => Object.hasOwn(value, key))) return null;
    const raw = value as Record<'r' | 'l' | 's' | 'n', unknown>;
    const challenge = {
      rule: pickAt(rules, raw.r),
      level: pickAt(levels, raw.l),
      seed: raw.s as number,
      turns: raw.n as number,
    };
    return isChallenge(challenge) ? (challenge as Challenge) : null;
  } catch {
    return null;
  }
}
