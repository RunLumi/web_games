const MS_PER_DAY = 86_400_000;

/** Number of the calendar day on the player's own clock, so a new puzzle starts at their midnight. */
export function dayNumber(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_PER_DAY;
}

/** A run of days with a solved puzzle. */
export type Streak = { lastSolved: number; streak: number; best: number };

/** A streak lasts until a whole day passes without a solved puzzle. */
export function currentStreak(
  { lastSolved, streak }: Pick<Streak, 'lastSolved' | 'streak'>,
  day: number,
): number {
  return lastSolved === day || lastSolved === day - 1 ? streak : 0;
}

/** Count a day once. */
export function solvedOn(record: Streak, day: number): Streak {
  if (record.lastSolved >= day) return record;
  const streak = currentStreak(record, day) + 1;
  return { lastSolved: day, streak, best: Math.max(record.best, streak) };
}
