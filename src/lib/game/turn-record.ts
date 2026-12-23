import { levels, type Level } from './turns.ts';

type Streak = { now: number; best: number };
/** What a turn-based game keeps on the device: the settings and the win streaks per level. */
export type TurnRecord<R extends string> = { rule: R; level: Level; streaks: Record<Level, Streak> };
export type Outcome = 'won' | 'lost' | 'draw';

const MAX_STREAK = 99_999;

export function emptyRecord<R extends string>(rule: R): TurnRecord<R> {
  const none = (): Streak => ({ now: 0, best: 0 });
  return { rule, level: 'easy', streaks: { easy: none(), medium: none(), hard: none() } };
}

export function recordResult<R extends string>(
  record: TurnRecord<R>,
  level: Level,
  outcome: Outcome,
): TurnRecord<R> {
  if (outcome === 'draw') return record;
  const { now, best } = record.streaks[level];
  const next = outcome === 'won' ? Math.min(now + 1, MAX_STREAK) : 0;
  return {
    ...record,
    streaks: { ...record.streaks, [level]: { now: next, best: Math.max(best, next) } },
  };
}

function isStreak(value: unknown): value is Streak {
  if (!value || typeof value !== 'object') return false;
  const { now, best } = value as Record<string, unknown>;
  const valid = (count: unknown) =>
    Number.isInteger(count) && (count as number) >= 0 && (count as number) <= MAX_STREAK;
  return valid(now) && valid(best) && (now as number) <= (best as number);
}

/** Read untrusted storage. Anything damaged gives a clean record. */
export function parseRecord<R extends string>(
  saved: string | null,
  rules: readonly R[],
  defaultRule: R,
): TurnRecord<R> {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<TurnRecord<R>> | null;
    if (value && rules.includes(value.rule as R) && levels.includes(value.level as Level)) {
      const streaks = value.streaks as Partial<Record<Level, unknown>> | undefined;
      if (levels.every((level) => isStreak(streaks?.[level]))) {
        return { rule: value.rule as R, level: value.level as Level, streaks: value.streaks! };
      }
    }
  } catch {
    // Damaged storage is treated as empty.
  }
  return emptyRecord(defaultRule);
}
