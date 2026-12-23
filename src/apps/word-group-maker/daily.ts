import {
  createPuzzle,
  createGame,
  checkSelection,
  wordAt,
  type GameState,
  type Puzzle,
} from './rules.ts';

type DailyGroup = { label: string; words: readonly string[] };

/** Hand-made puzzles, one per day, in a fixed order. Only locales with a full month have a file. */
export type DailyPack = { puzzles: readonly (readonly DailyGroup[])[] };

/** Labels of the daily puzzle, in `daily-copy.json`. Only locales with daily puzzles have them. */
export type DailyCopy = Record<
  'about' | 'result' | 'name' | 'next' | 'streak' | 'best' | 'share' | 'shared',
  string
>;

/** What the daily puzzle keeps on the device. `day` counts days, as in `dayNumber`. */
export type DailyRecord = {
  /** The day the guesses belong to, and how many puzzles there were to choose from. */
  day: number;
  size: number;
  /** Board positions of every checked group, right or wrong. */
  guesses: readonly (readonly number[])[];
  /** Whether that board was solved or lost. */
  finished: boolean;
  /** The last day a daily puzzle was solved, and the run of days that ends there. */
  lastSolved: number;
  streak: number;
  best: number;
};

const MS_PER_DAY = 86_400_000;
const MAX_COUNT = 99_999;
/** 24 December 2026 is puzzle 1. */
const FIRST_DAY = Date.UTC(2026, 11, 24) / MS_PER_DAY;
const MARKS = ['🟩', '🟪', '🟧', '🟦'];

export const emptyDailyRecord: DailyRecord = {
  day: 0,
  size: 0,
  guesses: [],
  finished: false,
  lastSolved: 0,
  streak: 0,
  best: 0,
};

/** Number of the calendar day on the player's own clock, so a new puzzle starts at their midnight. */
export function dayNumber(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_PER_DAY;
}

export function puzzleNumber(day: number): number {
  return Math.max(1, day - FIRST_DAY + 1);
}

/** The same day and language always give the same words in the same order. */
export function dailyPuzzle(pack: DailyPack, day: number): Puzzle {
  const size = pack.puzzles.length;
  const index = (((day - FIRST_DAY) % size) + size) % size;
  // Spread the seed: neighbouring numbers would put words in nearly the same places.
  return createPuzzle(Math.imul(day, 0x9e3779b1) >>> 0, pack.puzzles[index]);
}

/** Play the saved guesses again. Damaged or outdated guesses give a fresh board. */
export function resumeDaily(pack: DailyPack, day: number, record: DailyRecord): GameState {
  const fresh = createGame(dailyPuzzle(pack, day));
  if (record.day !== day || record.size !== pack.puzzles.length) return fresh;
  try {
    return record.guesses.reduce((game, selected) => {
      if (selected.some((position) => wordAt(game, position).solved)) {
        throw new Error('A saved guess uses a word that was already grouped.');
      }
      return checkSelection({ ...game, selected: [...selected] }).state;
    }, fresh);
  } catch {
    return fresh;
  }
}

/** Add one checked group. `after` is the game that follows from it. */
export function recordGuess(
  record: DailyRecord,
  day: number,
  size: number,
  selected: readonly number[],
  after: GameState,
): DailyRecord {
  const sameBoard = record.day === day && record.size === size;
  // A board that was played again after damaged storage starts its list of guesses again too.
  const earlier = after.mistakes + after.solvedGroups.length - 1;
  const next = {
    ...record,
    day,
    size,
    guesses: [...(sameBoard ? record.guesses.slice(0, earlier) : []), [...selected]],
    finished: after.status !== 'playing',
  };
  if (after.status === 'lost' && record.lastSolved !== day) return { ...next, streak: 0 };
  if (after.status !== 'won' || record.lastSolved === day) return next;
  const streak = Math.min(currentStreak(record, day) + 1, MAX_COUNT);
  return { ...next, lastSolved: day, streak, best: Math.max(record.best, streak) };
}

/** A streak lasts until a whole day passes without a solved puzzle. */
export function currentStreak(record: DailyRecord, day: number): number {
  return record.lastSolved === day || record.lastSolved === day - 1 ? record.streak : 0;
}

/** One row per guess. It shows how the round went, and no words. */
export function resultRows(game: GameState, guesses: DailyRecord['guesses']): string[] {
  return guesses.map((guess) =>
    guess.map((position) => MARKS[Math.floor(game.wordOrder[position] / 4)]).join(''),
  );
}

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_COUNT;

function isGuess(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    new Set(value).size === 4 &&
    value.every((position) => isCount(position) && position < 16)
  );
}

/** Read untrusted storage. Anything damaged gives a clean record. */
export function parseDailyRecord(saved: string | null): DailyRecord {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<DailyRecord> | null;
    if (!value || typeof value !== 'object') return emptyDailyRecord;
    const { day, size, guesses, finished, lastSolved, streak, best } = value;
    if (
      [day, size, lastSolved, streak, best].every(isCount) &&
      typeof finished === 'boolean' &&
      streak! <= best! &&
      Array.isArray(guesses) &&
      guesses.length <= 7 &&
      guesses.every(isGuess)
    ) {
      return { day, size, guesses, finished, lastSolved, streak, best } as DailyRecord;
    }
  } catch {
    // Damaged storage is treated as empty.
  }
  return emptyDailyRecord;
}
