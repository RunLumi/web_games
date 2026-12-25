export type Saved = { bestMs: number | null };
export const emptySaved: Saved = { bestMs: null };

export function parseSaved(value: unknown): Saved {
  if (typeof value !== 'string') return emptySaved;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptySaved;
    const bestMs = (parsed as Record<string, unknown>).bestMs;
    return Number.isInteger(bestMs) && (bestMs as number) > 0 && (bestMs as number) <= 3_600_000
      ? { bestMs: bestMs as number }
      : emptySaved;
  } catch {
    return emptySaved;
  }
}

export function saveBest(saved: Saved, elapsedMs: number): Saved {
  if (!Number.isInteger(elapsedMs) || elapsedMs < 1 || elapsedMs > 3_600_000) return saved;
  if (saved.bestMs !== null && saved.bestMs <= elapsedMs) return saved;
  return { bestMs: elapsedMs };
}
