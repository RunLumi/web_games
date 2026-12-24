import type { Streak } from '../../lib/game/days.ts';
import { isLevel, isSize, levels, sizes, type Setup } from './rules.ts';
import type { Mark } from './solver.ts';

/** The daily puzzle as the player left it. */
export type DailyBoard = { day: number; marks: string; time: number; hints: number; done: boolean };

export type Saved = {
  setup: Setup;
  /** Best time without hints for each size and level, in hundredths of a second. */
  best: Readonly<Record<string, number>>;
  board: DailyBoard | null;
  days: Streak;
};

/** 100 hours. A puzzle left open longer stops counting here. */
export const MAX_TIME = 36_000_000;
export const MAX_HINTS = 999;
const MAX_DAYS = 99_999;

export const defaultSetup: Setup = { size: 6, level: 'easy' };
export const emptySaved: Saved = {
  setup: defaultSetup,
  best: {},
  board: null,
  days: { lastSolved: 0, streak: 0, best: 0 },
};

const keyOf = ({ size, level }: Setup) => `${size}-${level}`;

export const bestTime = (saved: Saved, setup: Setup): number | null => saved.best[keyOf(setup)] ?? null;

/** Keep a time only when it is the first or a faster one. */
export function saveTime(saved: Saved, setup: Setup, time: number): Saved {
  const best = bestTime(saved, setup);
  if (best !== null && best <= time) return saved;
  return { ...saved, best: { ...saved.best, [keyOf(setup)]: time } };
}

const isWhole = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
export const isTime = (value: unknown): value is number => isWhole(value, MAX_TIME);
export const isHintCount = (value: unknown): value is number => isWhole(value, MAX_HINTS);

export const packMarks = (marks: readonly Mark[]): string => marks.join('');

/** The saved marks, or null when they do not belong to a sea with this many squares. */
export function unpackMarks(text: string, count: number): Mark[] | null {
  return text.length === count && /^[012]+$/.test(text)
    ? Array.from(text, (digit) => Number(digit) as Mark)
    : null;
}

function readBoard(value: unknown): DailyBoard | null {
  if (!value || typeof value !== 'object') return null;
  const { day, marks, time, hints, done } = value as Partial<DailyBoard>;
  return isWhole(day, MAX_DAYS) &&
    typeof marks === 'string' &&
    marks.length <= 100 &&
    isTime(time) &&
    isHintCount(hints) &&
    typeof done === 'boolean'
    ? { day, marks, time, hints, done }
    : null;
}

function readDays(value: unknown): Streak {
  const { lastSolved, streak, best } = (value ?? {}) as Partial<Streak>;
  return isWhole(lastSolved, MAX_DAYS) && isWhole(best, MAX_DAYS) && isWhole(streak, best)
    ? { lastSolved, streak, best }
    : emptySaved.days;
}

/** Read untrusted storage. Damaged parts are dropped and the rest is kept. */
export function parseSaved(text: string | null): Saved {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<Record<keyof Saved, unknown>> | null;
    if (!value || typeof value !== 'object') return emptySaved;
    const { size, level } = (value.setup ?? {}) as Partial<Setup>;
    const times = (value.best ?? {}) as Record<string, unknown>;
    const keys = sizes.flatMap((size) => levels.map((level) => keyOf({ size, level })));
    return {
      setup: isSize(size) && isLevel(level) ? { size, level } : defaultSetup,
      best: Object.fromEntries(
        keys.filter((key) => isTime(times[key])).map((key) => [key, times[key] as number]),
      ),
      board: readBoard(value.board),
      days: readDays(value.days),
    };
  } catch {
    return emptySaved;
  }
}
