const MS_PER_DAY = 86_400_000;

/** Number of the calendar day on the player's own clock, so a new puzzle starts at their midnight. */
export function dayNumber(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / MS_PER_DAY;
}

type Streak = { lastSolved: number; streak: number };

/** A streak lasts until a whole day passes without a solved puzzle. */
export function currentStreak({ lastSolved, streak }: Streak, day: number): number {
  return lastSolved === day || lastSolved === day - 1 ? streak : 0;
}
