import { createRandom } from '../../lib/game/random.ts';

export const TARGET_COUNT = 30;
export const TARGET_RADIUS_PX = 25;
export const MAX_MISSES = 99_999;

export type Point = { x: number; y: number };
export type Run = {
  seed: number;
  targetIndex: number;
  hits: number;
  misses: number;
  elapsedMs: number;
  targets: readonly Point[];
};
export type TapKind = 'hit' | 'miss' | 'finished';

export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 0xffff_ffff;

function targetSequence(seed: number, count: number): Point[] {
  const random = createRandom(seed);
  const points: Point[] = [];
  for (let index = 0; index < count; index++) {
    let best = { x: 0.5, y: 0.5 };
    let bestDistance = -1;
    // Choosing the most separated of several seeded points keeps the field lively and repeatable.
    for (let sample = 0; sample < 10; sample++) {
      const point = { x: 0.15 + random() * 0.7, y: 0.15 + random() * 0.7 };
      const previous = points.at(-1);
      const distance = previous
        ? (point.x - previous.x) ** 2 + (point.y - previous.y) ** 2
        : (point.x - 0.5) ** 2 + (point.y - 0.5) ** 2;
      if (distance > bestDistance) {
        best = point;
        bestDistance = distance;
      }
    }
    points.push(best);
  }
  return points;
}

export function createRun(seed: number): Run {
  if (!isSeed(seed)) throw new RangeError('The seed must be an unsigned 32-bit integer.');
  return {
    seed,
    targetIndex: 0,
    hits: 0,
    misses: 0,
    elapsedMs: 0,
    targets: targetSequence(seed, TARGET_COUNT),
  };
}

export const isFinished = (run: Run): boolean => run.targetIndex >= TARGET_COUNT;

/** A tap outside the ring is a miss. Target locations are normalized within a square playfield. */
export function tapTarget(
  run: Run,
  point: Point,
  at: number,
  fieldSize = 320,
): { run: Run; tap: TapKind } {
  if (!Number.isFinite(point.x) || point.x < 0 || point.x > 1)
    throw new RangeError('The x coordinate is invalid.');
  if (!Number.isFinite(point.y) || point.y < 0 || point.y > 1)
    throw new RangeError('The y coordinate is invalid.');
  if (!Number.isFinite(at) || at < run.elapsedMs) throw new RangeError('The time must move forward.');
  if (!Number.isFinite(fieldSize) || fieldSize < 120 || fieldSize > 2_000) {
    throw new RangeError('The square field size must be from 120 to 2000 pixels.');
  }
  if (isFinished(run)) return { run, tap: 'finished' };

  const target = run.targets[run.targetIndex];
  const hit =
    ((point.x - target.x) * fieldSize) ** 2 + ((point.y - target.y) * fieldSize) ** 2 <=
    TARGET_RADIUS_PX ** 2;
  const elapsedMs = Math.max(run.elapsedMs, Math.round(at));
  if (!hit) {
    return {
      run: { ...run, misses: Math.min(MAX_MISSES, run.misses + 1), elapsedMs },
      tap: 'miss',
    };
  }
  return {
    run: { ...run, targetIndex: run.targetIndex + 1, hits: run.hits + 1, elapsedMs },
    tap: run.targetIndex + 1 === TARGET_COUNT ? 'finished' : 'hit',
  };
}

export function accuracyOf(run: Pick<Run, 'hits' | 'misses'>): number {
  const attempts = run.hits + run.misses;
  return attempts === 0 ? 1 : run.hits / attempts;
}
