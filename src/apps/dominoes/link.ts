import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import { MAX_PLAYERS, MIN_PLAYERS, rules, type Rule } from './rules.ts';

const CHALLENGE_PREFIX = '#c=';
/** More than one round can give: the other three hands hold at most 168 pips, and a little more. */
const MOST_POINTS = 500;

/**
 * A dare to win the same deal by more. The link holds what deals the tiles again: rules, number of
 * players, who leads, the computer's level and the seed. It holds no moves.
 */
export type Challenge = {
  rule: Rule;
  players: number;
  starter: number;
  level: Level;
  seed: number;
  /** What the sender scored in that round, or 0 for the same deal with nothing to beat. */
  points: number;
};

const isWithin = (value: unknown, low: number, high: number) =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

function isChallenge({ rule, players, starter, level, seed, points }: Partial<Challenge>) {
  return (
    !!rule &&
    rules.includes(rule) &&
    !!level &&
    levels.includes(level) &&
    isWithin(players, MIN_PLAYERS, MAX_PLAYERS) &&
    isWithin(starter, 0, (players as number) - 1) &&
    isWithin(seed, 0, 0xffff_ffff) &&
    isWithin(points, 0, MOST_POINTS)
  );
}

export function challengeFragment(challenge: Challenge): string {
  if (!isChallenge(challenge)) return '';
  const { rule, players, starter, level, seed, points } = challenge;
  return (
    CHALLENGE_PREFIX +
    encodeLinkState({
      r: rules.indexOf(rule),
      p: players,
      t: starter,
      l: levels.indexOf(level),
      s: seed,
      n: points,
    })
  );
}

/** Read an untrusted fragment. Anything but a valid challenge gives null, so a normal game opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(CHALLENGE_PREFIX)) return null;
  try {
    const value = decodeLinkState<unknown>(fragment.slice(CHALLENGE_PREFIX.length));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    const keys = ['r', 'p', 't', 'l', 's', 'n'] as const;
    if (!keys.every((key) => Object.hasOwn(value, key))) return null;
    const raw = value as Record<(typeof keys)[number], unknown>;
    const challenge = {
      rule: pickAt(rules, raw.r),
      players: raw.p as number,
      starter: raw.t as number,
      level: pickAt(levels, raw.l),
      seed: raw.s as number,
      points: raw.n as number,
    };
    return isChallenge(challenge) ? (challenge as Challenge) : null;
  } catch {
    return null;
  }
}
