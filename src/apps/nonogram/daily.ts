import { seedForTurn, type Size } from './rules.ts';

/** 25 December 2026 is puzzle 1. */
const FIRST_DAY = Date.UTC(2026, 11, 25) / 86_400_000;

/** The same picture for everyone on the same calendar day, larger at the weekend. */
export function dailyPuzzleOf(day: number): { size: Size; seed: number } {
  // Day 0, 1 January 1970, was a Thursday; day 4 was the first Monday.
  const week = Math.floor((day + 3) / 7);
  const weekday = day + 3 - week * 7;
  const isWeekend = weekday > 4;
  const size: Size = isWeekend ? 15 : 10;
  const turn = Math.max(0, isWeekend ? week * 2 + weekday - 5 : week * 5 + weekday);
  // Spread the seeds: they must not look like the numbers of neighbouring days.
  return { size, seed: seedForTurn(size, turn, Math.imul(day, 0x9e3779b1)) };
}

export const dailyNumber = (day: number): number => Math.max(1, day - FIRST_DAY + 1);
