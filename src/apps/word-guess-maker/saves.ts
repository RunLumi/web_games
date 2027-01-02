import type { Streak } from '../../lib/game/days.ts';
import { MAX_LINK_STATE_FRAGMENT_CHARS } from '../../lib/game/link-state.ts';
import { WORD_PREFIX } from './link.ts';
import { MAX_TYPED } from './rules.ts';

export const storageKey = (lang: string) => `lumi.webgames.word-guess-maker.v1.${lang}`;

/** Words from links whose guesses are remembered. */
const MOST_ROUNDS = 30;
const MOST_GUESSES = 6;
const MAX_LINK = WORD_PREFIX.length + MAX_LINK_STATE_FRAGMENT_CHARS;

export type Save = {
  days: Streak;
  /** Guesses at today's word. */
  daily: { day: number; word: string; guesses: string[] };
  /** Guesses at words from links, the latest first. */
  rounds: { link: string; guesses: string[] }[];
};

export const emptySave = (): Save => ({
  days: { lastSolved: 0, streak: 0, best: 0 },
  daily: { day: 0, word: '', guesses: [] },
  rounds: [],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 99_999;

const isGuesses = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MOST_GUESSES &&
  value.every((guess) => typeof guess === 'string' && guess.length <= 200);

/** Stored text is untrusted: anything damaged is left out. */
export function readSave(text: string | null): Save {
  const save = emptySave();
  let value: unknown;
  try {
    value = JSON.parse(text ?? 'null');
  } catch {
    return save;
  }
  if (!isRecord(value)) return save;
  const { days, daily, rounds } = value;
  if (
    isRecord(days) &&
    isCount(days.lastSolved) &&
    isCount(days.streak) &&
    isCount(days.best) &&
    days.streak <= days.best
  ) {
    save.days = { lastSolved: days.lastSolved, streak: days.streak, best: days.best };
  }
  if (
    isRecord(daily) &&
    isCount(daily.day) &&
    typeof daily.word === 'string' &&
    daily.word.length <= MAX_TYPED &&
    isGuesses(daily.guesses)
  ) {
    save.daily = { day: daily.day, word: daily.word, guesses: daily.guesses };
  }
  if (Array.isArray(rounds)) {
    const seen = new Set<string>();
    for (const round of rounds) {
      if (save.rounds.length >= MOST_ROUNDS) break;
      if (
        isRecord(round) &&
        typeof round.link === 'string' &&
        round.link.length > 0 &&
        round.link.length <= MAX_LINK &&
        !seen.has(round.link) &&
        isGuesses(round.guesses)
      ) {
        seen.add(round.link);
        save.rounds.push({ link: round.link, guesses: round.guesses });
      }
    }
  }
  return save;
}

export const guessesAt = (save: Save, link: string): string[] =>
  save.rounds.find((round) => round.link === link)?.guesses ?? [];

export const keepRound = (save: Save, link: string, guesses: string[]): Save => ({
  ...save,
  rounds: [{ link, guesses }, ...save.rounds.filter((round) => round.link !== link)].slice(
    0,
    MOST_ROUNDS,
  ),
});
