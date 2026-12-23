import type { Level } from './computer.ts';
import { isRule, type Rule } from './rules.ts';

export const storageKey = 'lumi.webgames.gomoku.v1';

export const levels: readonly Level[] = ['easy', 'medium', 'hard'];

type Streak = { now: number; best: number };
export type GameRecord = { rule: Rule; level: Level; streaks: Record<Level, Streak> };
export type Outcome = 'won' | 'lost' | 'draw';

const MAX_STREAK = 99_999;

export function emptyRecord(rule: Rule): GameRecord {
  const none = (): Streak => ({ now: 0, best: 0 });
  return { rule, level: 'easy', streaks: { easy: none(), medium: none(), hard: none() } };
}

export function recordResult(record: GameRecord, level: Level, outcome: Outcome): GameRecord {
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
export function parseRecord(saved: string | null, defaultRule: Rule): GameRecord {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<GameRecord> | null;
    if (value && isRule(value.rule) && levels.includes(value.level as Level)) {
      const streaks = value.streaks as Partial<Record<Level, unknown>> | undefined;
      if (levels.every((level) => isStreak(streaks?.[level]))) {
        return { rule: value.rule, level: value.level as Level, streaks: value.streaks! };
      }
    }
  } catch {
    // Damaged storage is treated as empty.
  }
  return emptyRecord(defaultRule);
}
