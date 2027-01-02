import { decodeLinkState, encodeLinkState, pickAt } from '../../lib/game/link-state.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import { MAX_PLAYERS, MIN_PLAYERS, sets, type SetSize } from './rules.ts';

const CHALLENGE_PREFIX = '#c=';
/** More than the other hands can hold. */
const MOST_POINTS = 2000;

/**
 * A dare to go out with the same deal and leave the others holding more. The link holds what deals
 * the tiles again: set, number of players, station, who leads, the computer's level and the seed. It
 * holds no moves.
 */
export type Challenge = {
  set: SetSize;
  players: number;
  engine: number;
  starter: number;
  level: Level;
  seed: number;
  /** The pips the others were left with when the sender went out, or 0 for nothing to beat. */
  points: number;
};

const isWithin = (value: unknown, low: number, high: number) =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

function isChallenge({ set, players, engine, starter, level, seed, points }: Partial<Challenge>) {
  return (
    !!set &&
    sets.includes(set) &&
    !!level &&
    levels.includes(level) &&
    isWithin(players, MIN_PLAYERS, MAX_PLAYERS) &&
    isWithin(engine, 0, set) &&
    isWithin(starter, 0, (players as number) - 1) &&
    isWithin(seed, 0, 0xffff_ffff) &&
    isWithin(points, 0, MOST_POINTS)
  );
}

export function challengeFragment(challenge: Challenge): string {
  if (!isChallenge(challenge)) return '';
  const { set, players, engine, starter, level, seed, points } = challenge;
  return (
    CHALLENGE_PREFIX +
    encodeLinkState({
      k: sets.indexOf(set),
      p: players,
      e: engine,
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
    const keys = ['k', 'p', 'e', 't', 'l', 's', 'n'] as const;
    if (!keys.every((key) => Object.hasOwn(value, key))) return null;
    const raw = value as Record<(typeof keys)[number], unknown>;
    const challenge = {
      set: pickAt(sets, raw.k),
      players: raw.p as number,
      engine: raw.e as number,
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
