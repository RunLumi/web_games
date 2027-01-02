import type { NextGame } from '../model.ts';
import { currentStreak } from './days.ts';

/** Opens today's puzzle at once, in every game that has one. It carries no game state. */
export const DAILY_HASH = '#daily';

/** This game also counts a lost round, and has its own words in each language. */
const WORD_GROUPS = 'word-group-maker';

/** They have their own words in each language too, but keep their days like the other puzzles. */
const BY_LANGUAGE = new Set(['word-search', 'crossword-maker', 'word-guess-maker']);

/** Its saved guesses do not say whether the round is over, and its day ends at midnight UTC. */
const UNREADABLE = 'vietnamese-daily-word-guess';

/** Whether a page outside the game can tell if its daily puzzle is finished. */
export const hasReadableDaily = (slug: string): boolean => slug !== UNREADABLE;

export type DailyStatus = { isDone: boolean; streak: number };

/** Where a game keeps its run of days on the device. */
export const dailyKey = (slug: string, lang: string): string => {
  if (slug === WORD_GROUPS) return `lumi.webgames.${slug}.daily.v1.${lang}`;
  return `lumi.webgames.${slug}.v1${BY_LANGUAGE.has(slug) ? `.${lang}` : ''}`;
};

const isCount = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 99_999;

/** Read what a game stored, which is untrusted, for one day. Anything damaged counts as not played. */
export function dailyStatus(slug: string, text: string | null, today: number): DailyStatus {
  const nothing = { isDone: false, streak: 0 };
  try {
    const saved = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    const days = (slug === WORD_GROUPS ? saved : saved?.days) as Record<string, unknown> | null;
    const { lastSolved, streak } = days ?? {};
    if (!isCount(lastSolved) || !isCount(streak)) return nothing;
    const isOver = slug === WORD_GROUPS && saved?.finished === true && saved.day === today;
    return {
      isDone: isOver || lastSolved === today,
      streak: currentStreak({ lastSolved, streak }, today),
    };
  } catch {
    return nothing;
  }
}

/** The same, straight from the browser. Blocked storage counts as not played. */
export function readDailyStatus(slug: string, lang: string, today: number): DailyStatus {
  let text: string | null = null;
  try {
    text = window.localStorage.getItem(dailyKey(slug, lang));
  } catch {
    // Storage is blocked, so nothing is known.
  }
  return dailyStatus(slug, text, today);
}

/** Most games offered when a round ends, without the link to all daily puzzles. */
const OFFERED = 2;

/**
 * What to offer when a round ends. After a daily puzzle these are daily puzzles that still wait
 * today, then other games. Last comes the page with all of them, after a free puzzle too, so that
 * a player learns there is something new tomorrow. Only games with a daily puzzle are given it.
 */
export function pickNextGames(
  games: readonly NextGame[],
  isDaily: boolean,
  isDone: (slug: string) => boolean,
): NextGame[] {
  const others = games.filter(({ daily }) => !daily);
  const all = games.filter(({ daily }) => daily === 'all');
  if (!isDaily) return [...others, ...all];
  const waiting = games.filter(({ daily }) => daily && daily !== 'all' && !isDone(daily));
  // The same game must not appear twice, once for today's puzzle and once for any other.
  const isWaiting = ({ href }: NextGame) => waiting.some((game) => game.href === href + DAILY_HASH);
  const rest = others.filter((game) => !isWaiting(game));
  return [...[...waiting, ...rest].slice(0, OFFERED), ...all];
}
