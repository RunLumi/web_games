import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';

export type Challenge = { seed: number; score: number };

/** Far above what a person can answer in 60 seconds; bounds what a link can display. */
export const MAX_CHALLENGE_SCORE = 999;

const CHALLENGE_PREFIX = '#c=';

function isChallenge(value: { seed: unknown; score: unknown }): value is Challenge {
  const { seed, score } = value;
  return (
    typeof seed === 'number' &&
    Number.isInteger(seed) &&
    seed >= 0 &&
    seed <= 0xffff_ffff &&
    typeof score === 'number' &&
    Number.isInteger(score) &&
    score >= 1 &&
    score <= MAX_CHALLENGE_SCORE
  );
}

/** The URL fragment for "same question seed, beat this score", or '' when there is no score to beat. */
export function challengeFragment(challenge: Challenge): string {
  if (!isChallenge(challenge)) return '';
  return CHALLENGE_PREFIX + encodeLinkState({ s: challenge.seed, t: challenge.score });
}

/** Read an untrusted fragment. Anything but a valid challenge gives null, so a normal game opens. */
export function readChallenge(fragment: string): Challenge | null {
  if (!fragment.startsWith(CHALLENGE_PREFIX)) return null;
  try {
    const value = decodeLinkState<{ s?: unknown; t?: unknown } | null>(
      fragment.slice(CHALLENGE_PREFIX.length),
    );
    const challenge = { seed: value?.s, score: value?.t };
    return isChallenge(challenge) ? challenge : null;
  } catch {
    return null;
  }
}

export function challengeOutcome(score: number, target: number): 'beaten' | 'equal' | 'missed' {
  if (score > target) return 'beaten';
  return score === target ? 'equal' : 'missed';
}
