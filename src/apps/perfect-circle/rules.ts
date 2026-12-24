export type Point = { x: number; y: number };

export type CircleAssessment = {
  accepted: boolean;
  score: number;
  points: number;
  radiusVariation: number;
  closure: number;
  coverage: number;
  reason: 'too-short' | 'too-small' | 'open' | 'partial' | 'invalid' | null;
};

export const MIN_POINTS = 16;
export const MAX_POINTS = 4096;

const empty = (reason: CircleAssessment['reason']): CircleAssessment => ({
  accepted: false,
  score: 0,
  points: 0,
  radiusVariation: 1,
  closure: 1,
  coverage: 0,
  reason,
});

/** Score one bounded stroke by radial consistency, loop closure and angular coverage. */
export function assessCircle(input: readonly Point[]): CircleAssessment {
  if (!Array.isArray(input) || input.length > MAX_POINTS) return empty('invalid');

  const points: Point[] = [];
  for (const point of input) {
    if (
      !point ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.x < 0 ||
      point.x > 1 ||
      point.y < 0 ||
      point.y > 1
    ) {
      return empty('invalid');
    }
    const previous = points.at(-1);
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) >= 0.0015) {
      points.push({ x: point.x, y: point.y });
    }
  }

  if (points.length < MIN_POINTS) return { ...empty('too-short'), points: points.length };

  const center = points.reduce(
    (sum, point) => ({ x: sum.x + point.x / points.length, y: sum.y + point.y / points.length }),
    { x: 0, y: 0 },
  );
  const radii = points.map((point) => Math.hypot(point.x - center.x, point.y - center.y));
  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
  if (radius < 0.055) return { ...empty('too-small'), points: points.length };

  const radiusVariation =
    Math.sqrt(radii.reduce((sum, value) => sum + (value - radius) ** 2, 0) / radii.length) / radius;
  const angles = points
    .map((point) => Math.atan2(point.y - center.y, point.x - center.x))
    .sort((left, right) => left - right);
  let largestGap = angles[0] + Math.PI * 2 - angles.at(-1)!;
  for (let index = 1; index < angles.length; index += 1) {
    largestGap = Math.max(largestGap, angles[index] - angles[index - 1]);
  }
  const coverage = 1 - largestGap / (Math.PI * 2);
  const closure = Math.hypot(points[0].x - points.at(-1)!.x, points[0].y - points.at(-1)!.y) / radius;

  if (coverage < 0.66) {
    return {
      accepted: false,
      score: 0,
      points: points.length,
      radiusVariation,
      closure,
      coverage,
      reason: 'partial',
    };
  }
  if (closure > 0.6) {
    return {
      accepted: false,
      score: 0,
      points: points.length,
      radiusVariation,
      closure,
      coverage,
      reason: 'open',
    };
  }

  const penalty =
    Math.max(0, radiusVariation - 0.012) * 170 +
    Math.max(0, closure - 0.025) * 48 +
    Math.max(0, 1 - coverage - 0.015) * 62;
  const score = Math.max(0, Math.min(100, Math.round(100 - penalty)));
  return {
    accepted: true,
    score,
    points: points.length,
    radiusVariation,
    closure,
    coverage,
    reason: null,
  };
}

export function averageScore(scores: readonly number[]): number {
  if (scores.length === 0) return 0;
  return Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length);
}
