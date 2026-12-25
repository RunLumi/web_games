import type { Streak } from '../../lib/game/days.ts';
import { isSeed, isSize, sizes, type Mark, type Marks, type Size } from './rules.ts';

type Progress = { marks: string; time: number; hints: number };
/** The daily picture as the player left it. */
export type DailyBoard = Progress & { day: number; done: boolean };
/** An unfinished picture that is not the daily one. */
export type FreeBoard = Progress & {
  size: Size;
  seed: number;
  /** The friend's result, when the picture came by link. */
  rival: { time: number; hints: number } | null;
};

export const kinds = ['free', 'linked', 'daily'] as const;
export type Kind = (typeof kinds)[number];

export type Saved = {
  size: Size;
  /** Best time without hints for each size, in hundredths of a second. */
  best: Readonly<Record<string, number>>;
  /** How many pictures of each size were started, so that none comes back too soon. */
  turns: Readonly<Record<string, number>>;
  daily: DailyBoard | null;
  /** The player's own unfinished picture of each size. */
  free: Readonly<Record<string, FreeBoard>>;
  /** The last picture that a friend sent, while it is unfinished. */
  linked: FreeBoard | null;
  /** Which of these was played last. */
  last: Kind;
  days: Streak;
};

/** 100 hours. A picture left open longer stops counting here. */
export const MAX_TIME = 36_000_000;
export const MAX_COUNT = 999;
const MAX_DAYS = 99_999;
const MAX_TURNS = 999_999;

export const defaultSize: Size = 5;
export const emptySaved: Saved = {
  size: defaultSize,
  best: {},
  turns: {},
  daily: null,
  free: {},
  linked: null,
  last: 'free',
  days: { lastSolved: 0, streak: 0, best: 0 },
};

export const bestTime = (saved: Saved, size: Size): number | null => saved.best[size] ?? null;

/** Keep a time only when it is the first or a faster one. */
export function saveTime(saved: Saved, size: Size, time: number): Saved {
  const best = bestTime(saved, size);
  return best !== null && best <= time ? saved : { ...saved, best: { ...saved.best, [size]: time } };
}

/** Store the player's own picture in the place for its size, or a friend's in its own place. */
export function withFree(saved: Saved, mine: FreeBoard): Saved {
  if (mine.rival) return { ...saved, linked: mine, last: 'linked' };
  return { ...saved, free: { ...saved.free, [mine.size]: mine }, last: 'free' };
}

/** Forget an unfinished picture, because it is finished or given up. */
export function withoutFree(saved: Saved, { size, rival }: Pick<FreeBoard, 'size' | 'rival'>): Saved {
  if (rival) return { ...saved, linked: null };
  const { [size]: _gone, ...free } = saved.free;
  return { ...saved, free };
}

/** How many pictures of a size were started. The first visit has shown the first small one. */
export const turnOf = (saved: Saved, size: Size): number =>
  saved.turns[size] ?? (size === defaultSize ? 1 : 0);

/** Count one more started picture of this size. */
export const withTurn = (saved: Saved, size: Size): Saved => ({
  ...saved,
  turns: { ...saved.turns, [size]: (turnOf(saved, size) + 1) % MAX_TURNS },
});

const isWhole = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
export const isTime = (value: unknown): value is number => isWhole(value, MAX_TIME);
export const isCount = (value: unknown): value is number => isWhole(value, MAX_COUNT);

/** One digit for each square: 0 open, 1 filled, 2 crossed. */
export const packMarks = (marks: Marks): string => marks.join('');

/** The stored marks, or null when they do not fit a picture of this size. */
export function unpackMarks(size: Size, text: string): Marks | null {
  if (text.length !== size * size || !/^[012]+$/.test(text)) return null;
  return [...text].map((digit) => Number(digit) as Mark);
}

/** Store the daily picture. One that another tab has finished today stays finished. */
export function withDaily(saved: Saved, mine: DailyBoard, today: number): Saved {
  const { daily } = saved;
  // A day after tomorrow comes from a clock that was wrong, so it does not count.
  const isLater = daily !== null && daily.day > mine.day && daily.day <= today + 1;
  if (isLater || (daily?.day === mine.day && daily.done)) return saved;
  return { ...saved, daily: mine, last: 'daily' };
}

const longest = Math.max(...sizes) ** 2;
const isProgress = ({ marks, time, hints }: Partial<Progress>) =>
  typeof marks === 'string' && marks.length <= longest && isTime(time) && isCount(hints);

function readDaily(value: unknown): DailyBoard | null {
  if (!value || typeof value !== 'object') return null;
  const board = value as DailyBoard;
  if (!isProgress(board) || !isWhole(board.day, MAX_DAYS) || typeof board.done !== 'boolean')
    return null;
  const { day, marks, time, hints, done } = board;
  return { day, marks, time, hints, done };
}

function readFree(value: unknown): FreeBoard | null {
  if (!value || typeof value !== 'object') return null;
  const board = value as FreeBoard;
  const { size, seed, marks, time, hints, rival } = board;
  if (!isProgress(board) || !isSize(size) || !isSeed(seed) || !unpackMarks(size, marks)) return null;
  const isRival = !!rival && isTime(rival.time) && isCount(rival.hints);
  const friend = isRival ? { time: rival.time, hints: rival.hints } : null;
  return { size, seed, marks, time, hints, rival: friend };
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
    const times = (value.best ?? {}) as Record<string, unknown>;
    const turns = (value.turns ?? {}) as Record<string, unknown>;
    const free = (value.free ?? {}) as Record<string, unknown>;
    const linked = readFree(value.linked);
    return {
      size: isSize(value.size) ? value.size : defaultSize,
      best: Object.fromEntries(
        sizes.filter((size) => isTime(times[size])).map((size) => [size, times[size] as number]),
      ),
      turns: Object.fromEntries(
        sizes
          .filter((size) => isWhole(turns[size], MAX_TURNS))
          .map((size) => [size, turns[size] as number]),
      ),
      daily: readDaily(value.daily),
      free: Object.fromEntries(
        sizes.flatMap((size) => {
          const board = readFree(free[size]);
          return board?.size === size && !board.rival ? [[size, board]] : [];
        }),
      ),
      linked: linked?.rival ? linked : null,
      last: kinds.includes(value.last as Kind) ? (value.last as Kind) : 'free',
      days: readDays(value.days),
    };
  } catch {
    return emptySaved;
  }
}
