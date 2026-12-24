import type { Streak } from '../../lib/game/days.ts';
import {
  CLOSED,
  FLAG,
  isLevel,
  isSize,
  levels,
  openCells,
  sizes,
  startSeen,
  type Puzzle,
  type Setup,
} from './rules.ts';
import type { Seen } from './solver.ts';

/** The daily board as the player left it. */
export type DailyBoard = {
  day: number;
  squares: string;
  time: number;
  hints: number;
  mistakes: number;
  done: boolean;
};

export type Saved = {
  setup: Setup;
  /** Best time without hints or mistakes for each size and level, in hundredths of a second. */
  best: Readonly<Record<string, number>>;
  board: DailyBoard | null;
  days: Streak;
};

/** 100 hours. A board left open longer stops counting here. */
export const MAX_TIME = 36_000_000;
export const MAX_COUNT = 999;
const MAX_DAYS = 99_999;
const MAX_SQUARES = 480;

export const defaultSetup: Setup = { size: '9x9', level: 'easy' };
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
export const isCount = (value: unknown): value is number => isWhole(value, MAX_COUNT);

/** One digit for each square: 0 closed, 1 open, 2 flag. */
export const packSeen = (seen: Seen): string =>
  seen.map((value) => (value === CLOSED ? 0 : value === FLAG ? 2 : 1)).join('');

/** The stored squares on this board, or null when they do not fit it. A mine is never opened. */
export function unpackSeen(puzzle: Puzzle, text: string): Seen | null {
  if (text.length !== puzzle.numbers.length || !/^[012]+$/.test(text)) return null;
  const digits = [...text];
  const open = digits.flatMap((digit, cell) => (digit === '1' && !puzzle.isMine[cell] ? [cell] : []));
  // The flags come first, because an area that opens stops at them.
  const flagged = startSeen(puzzle).map((value, cell) =>
    value === CLOSED && digits[cell] === '2' ? FLAG : value,
  );
  return openCells(puzzle, flagged, open).seen;
}

/** Store a daily board. What another tab has done on the same day is never lost. */
export function withBoard(saved: Saved, mine: DailyBoard, today: number): Saved {
  const { board } = saved;
  // A day after tomorrow comes from a clock that was wrong, so it does not count.
  const isLater = board !== null && board.day > mine.day && board.day <= today + 1;
  const isSameDay = board?.day === mine.day && board.squares.length === mine.squares.length;
  if (isLater || (isSameDay && board.done)) return saved;
  if (!isSameDay) return { ...saved, board: mine };
  return {
    ...saved,
    board: {
      ...mine,
      squares: [...mine.squares]
        .map((digit, cell) => (board.squares[cell] === '1' ? '1' : digit))
        .join(''),
      time: Math.max(mine.time, board.time),
      hints: Math.max(mine.hints, board.hints),
      mistakes: Math.max(mine.mistakes, board.mistakes),
    },
  };
}

function readBoard(value: unknown): DailyBoard | null {
  if (!value || typeof value !== 'object') return null;
  const { day, squares, time, hints, mistakes, done } = value as Partial<DailyBoard>;
  return isWhole(day, MAX_DAYS) &&
    typeof squares === 'string' &&
    squares.length <= MAX_SQUARES &&
    isTime(time) &&
    isCount(hints) &&
    isCount(mistakes) &&
    typeof done === 'boolean'
    ? { day, squares, time, hints, mistakes, done }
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
