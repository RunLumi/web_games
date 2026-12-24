import { currentStreak } from '../../lib/game/days.ts';
import type { Level, Setup } from './rules.ts';

/** 24 December 2026 is puzzle 1. */
const FIRST_DAY = Date.UTC(2026, 11, 24) / 86_400_000;
/** Monday to Sunday: the week starts gently and ends hard. */
const week: readonly Level[] = ['easy', 'easy', 'medium', 'medium', 'medium', 'hard', 'hard'];

/** The same puzzle for everyone on the same calendar day. */
export function dailyPuzzleOf(day: number): Setup & { seed: number } {
  // Day 0, 1 January 1970, was a Thursday.
  const weekday = (((day + 3) % 7) + 7) % 7;
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  return { size: 8, level: week[weekday], seed: Math.imul(day, 0x9e3779b1) >>> 0 };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);

export type Streak = { lastSolved: number; streak: number; best: number };

/** Count a day once. */
export function solvedOn(record: Streak, day: number): Streak {
  if (record.lastSolved >= day) return record;
  const streak = currentStreak(record, day) + 1;
  return { lastSolved: day, streak, best: Math.max(record.best, streak) };
}
