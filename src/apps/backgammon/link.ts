import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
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
    const value = decodeLinkState<Partial<Record<'r' | 'l' | 's' | 'n', unknown>> | null>(
      fragment.slice(CHALLENGE_PREFIX.length),
    );
    const challenge = {
      rule: typeof value?.r === 'number' ? rules[value.r] : undefined,
      level: typeof value?.l === 'number' ? levels[value.l] : undefined,
      seed: value?.s as number,
      turns: value?.n as number,
    };
    return isChallenge(challenge) ? (challenge as Challenge) : null;
  } catch {
    return null;
  }
}
