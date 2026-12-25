export type CircleRecord = { best: number; completedRuns: number };

export const EMPTY_RECORD: CircleRecord = { best: 0, completedRuns: 0 };

export function parseRecord(value: unknown): CircleRecord {
  if (!value || typeof value !== 'object') return EMPTY_RECORD;
  const record = value as Record<string, unknown>;
  if (
    !Number.isInteger(record.best) ||
    (record.best as number) < 0 ||
    (record.best as number) > 100 ||
    !Number.isInteger(record.completedRuns) ||
    (record.completedRuns as number) < 0 ||
    (record.completedRuns as number) > 10_000_000
  ) {
    return EMPTY_RECORD;
  }
  return { best: record.best as number, completedRuns: record.completedRuns as number };
}

export function recordRun(record: CircleRecord, score: number): CircleRecord {
  if (!Number.isInteger(score) || score < 0 || score > 100) return record;
  return { best: Math.max(record.best, score), completedRuns: record.completedRuns + 1 };
}
