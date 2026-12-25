import type { Streak } from './days.ts';
import { decodeLinkState, encodeLinkState } from './link-state.ts';

/** How a friend did on a puzzle. `turns` is there only in games that count them. */
export type Rival = { time: number; hints: number; turns?: number };
type Progress = { marks: string; time: number; hints: number };
/** The daily puzzle as the player left it. */
export type DailyBoard = Progress & { day: number; done: boolean };
/** An unfinished puzzle that is not the daily one. `rival` is set when it came by link. */
export type FreeBoard = Progress & { kind: number; seed: number; rival: Rival | null };
export type Challenge = { kind: number; seed: number } & Rival;

const places = ['free', 'linked', 'daily'] as const;
type Place = (typeof places)[number];

/** What a puzzle for one player keeps on the device. A kind is a size, or a size with a level. */
export type SoloSaves = {
  kind: number;
  /** Best result without hints for each kind: a time in hundredths of a second, or turns. */
  best: Readonly<Record<string, number>>;
  daily: DailyBoard | null;
  /** The player's own unfinished puzzle of each kind. */
  free: Readonly<Record<string, FreeBoard>>;
  /** The last puzzle that a friend sent, while it is unfinished. */
  linked: FreeBoard | null;
  /** Which of these was played last. */
  last: Place;
  days: Streak;
};

/** 100 hours. A puzzle left open longer stops counting here. */
export const MAX_TIME = 36_000_000;
export const MAX_COUNT = 999;
const MAX_DAYS = 99_999;
const MAX_SEED = 0xffff_ffff;
/** No stored board is longer than this. */
const MAX_MARKS = 1_000;

export const emptySaves: SoloSaves = {
  kind: 0,
  best: {},
  daily: null,
  free: {},
  linked: null,
  last: 'free',
  days: { lastSolved: 0, streak: 0, best: 0 },
};

const isWhole = (value: unknown, max: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;
const isTime = (value: unknown): value is number => isWhole(value, MAX_TIME);
const isCount = (value: unknown): value is number => isWhole(value, MAX_COUNT);

/** Keep a time, or a number of turns, only when it is the first or a smaller one. */
export function saveTime(saves: SoloSaves, kind: number, time: number): SoloSaves {
  const best = saves.best[kind];
  return best !== undefined && best <= time
    ? saves
    : { ...saves, best: { ...saves.best, [kind]: time } };
}

/** Store the player's own puzzle in the place for its kind, or a friend's in its own place. */
export function withFree(saves: SoloSaves, mine: FreeBoard): SoloSaves {
  if (mine.rival) return { ...saves, linked: mine, last: 'linked' };
  return { ...saves, free: { ...saves.free, [mine.kind]: mine }, last: 'free' };
}

/** Forget an unfinished puzzle, because it is finished or given up. Another one stays. */
export function withoutFree(
  saves: SoloSaves,
  { kind, seed, rival }: Pick<FreeBoard, 'kind' | 'seed' | 'rival'>,
): SoloSaves {
  const stored = rival ? saves.linked : saves.free[kind];
  if (stored?.kind !== kind || stored.seed !== seed) return saves;
  if (rival) return { ...saves, linked: null };
  const { [kind]: _gone, ...free } = saves.free;
  return { ...saves, free };
}

/** Store the daily puzzle. One that another tab has finished today stays finished. */
export function withDaily(saves: SoloSaves, mine: DailyBoard, today: number): SoloSaves {
  const { daily } = saves;
  // A day after tomorrow comes from a clock that was wrong, so it does not count.
  const isLater = daily !== null && daily.day > mine.day && daily.day <= today + 1;
  if (isLater || (daily?.day === mine.day && daily.done)) return saves;
  return { ...saves, daily: mine, last: 'daily' };
}

const isProgress = ({ marks, time, hints }: Partial<Progress>) =>
  typeof marks === 'string' && marks.length <= MAX_MARKS && isTime(time) && isCount(hints);

function readDaily(value: unknown): DailyBoard | null {
  if (!value || typeof value !== 'object') return null;
  const board = value as DailyBoard;
  const { day, marks, time, hints, done } = board;
  if (!isProgress(board) || !isWhole(day, MAX_DAYS) || typeof done !== 'boolean') return null;
  return { day, marks, time, hints, done };
}

function readFree(value: unknown, kindCount: number): FreeBoard | null {
  if (!value || typeof value !== 'object') return null;
  const board = value as FreeBoard;
  const { kind, seed, marks, time, hints, rival } = board;
  if (!isProgress(board) || !isWhole(kind, kindCount - 1) || !isWhole(seed, MAX_SEED)) return null;
  const isRival = !!rival && isTime(rival.time) && isCount(rival.hints);
  const turns = isRival && isCount(rival.turns) ? { turns: rival.turns } : {};
  const friend = isRival ? { time: rival.time, hints: rival.hints, ...turns } : null;
  return { kind, seed, marks, time, hints, rival: friend };
}

function readDays(value: unknown): Streak {
  const { lastSolved, streak, best } = (value ?? {}) as Partial<Streak>;
  return isWhole(lastSolved, MAX_DAYS) && isWhole(best, MAX_DAYS) && isWhole(streak, best)
    ? { lastSolved, streak, best }
    : emptySaves.days;
}

/** Read untrusted storage. Damaged parts are dropped and the rest is kept. */
export function parseSaves(text: string | null, kindCount: number): SoloSaves {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<Record<keyof SoloSaves, unknown>> | null;
    if (!value || typeof value !== 'object') return emptySaves;
    const kinds = Array.from({ length: kindCount }, (_, kind) => kind);
    const times = (value.best ?? {}) as Record<string, unknown>;
    const free = (value.free ?? {}) as Record<string, unknown>;
    const linked = readFree(value.linked, kindCount);
    return {
      kind: isWhole(value.kind, kindCount - 1) ? value.kind : emptySaves.kind,
      best: Object.fromEntries(
        kinds.filter((kind) => isTime(times[kind])).map((kind) => [kind, times[kind] as number]),
      ),
      daily: readDaily(value.daily),
      free: Object.fromEntries(
        kinds.flatMap((kind) => {
          const board = readFree(free[kind], kindCount);
          return board?.kind === kind && !board.rival ? [[kind, board]] : [];
        }),
      ),
      linked: linked?.rival ? linked : null,
      last: places.includes(value.last as Place) ? (value.last as Place) : 'free',
      days: readDays(value.days),
    };
  } catch {
    return emptySaves;
  }
}

/** The URL fragment for "the same puzzle, against my result". `prefix` is like `#h=`. */
export const challengeFragment = (
  prefix: string,
  { kind, seed, time, hints, turns }: Challenge,
): string =>
  prefix + encodeLinkState([kind, seed, time, hints, ...(turns === undefined ? [] : [turns])]);

/** Read an untrusted fragment. Anything damaged gives null, so a normal puzzle opens. */
export function readChallenge(
  prefix: string,
  fragment: string,
  kindCount: number,
  hasTurns = false,
): Challenge | null {
  if (!fragment.startsWith(prefix)) return null;
  try {
    const value = decodeLinkState(fragment.slice(prefix.length));
    if (!Array.isArray(value) || value.length !== (hasTurns ? 5 : 4)) return null;
    const [kind, seed, time, hints, turns] = value as unknown[];
    if (!isWhole(kind, kindCount - 1) || !isWhole(seed, MAX_SEED)) return null;
    if (!isTime(time) || !isCount(hints)) return null;
    if (!hasTurns) return { kind, seed, time, hints };
    return isCount(turns) ? { kind, seed, time, hints, turns } : null;
  } catch {
    return null;
  }
}
