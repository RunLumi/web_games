import type { Streak } from '../../lib/game/days.ts';

export const storageKey = (lang: string) => `lumi.webgames.word-guess-maker.v1.${lang}`;

/** Words from links whose guesses are remembered. */
const MOST_ROUNDS = 30;
const MOST_GUESSES = 6;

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

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 99_999;

const isGuesses = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MOST_GUESSES &&
  value.every((guess) => typeof guess === 'string' && guess.length <= 200);

/** Stored text is untrusted: anything damaged is left out. */
export function readSave(text: string | null): Save {
  const save = emptySave();
  let value: Partial<Save> | null;
  try {
    value = JSON.parse(text ?? 'null') as Partial<Save> | null;
  } catch {
    return save;
  }
  const { days, daily, rounds } = value ?? {};
  if (isCount(days?.lastSolved) && isCount(days.streak) && isCount(days.best)) {
    save.days = { lastSolved: days.lastSolved, streak: days.streak, best: days.best };
  }
  if (isCount(daily?.day) && typeof daily.word === 'string' && isGuesses(daily.guesses)) {
    save.daily = { day: daily.day, word: daily.word, guesses: daily.guesses };
  }
  if (Array.isArray(rounds)) {
    save.rounds = rounds
      .filter((round) => typeof round?.link === 'string' && isGuesses(round.guesses))
      .slice(0, MOST_ROUNDS);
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
