export type Point = { x: number; y: number };

export type CircleAssessment = {
  accepted: boolean;
  score: number;
  points: number;
  radiusVariation: number;
  closure: number;
  coverage: number;
  reason: 'too-short' | 'too-small' | 'open' | 'partial' | 'not-one-loop' | 'invalid' | null;
};

export const MIN_POINTS = 10;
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

const SAMPLES = 256;

/** Points at even distances along the stroke, so that drawing slowly in one place changes nothing. */
function evenly(points: readonly Point[]): Point[] {
  const at = [0];
  for (let index = 1; index < points.length; index += 1) {
    const step = Math.hypot(
      points[index].x - points[index - 1].x,
      points[index].y - points[index - 1].y,
    );
    at.push(at[index - 1] + step);
  }
  const total = at.at(-1)!;
  let from = 0;
  return Array.from({ length: SAMPLES }, (_, sample) => {
    const wanted = (total * sample) / (SAMPLES - 1);
    while (from < points.length - 2 && at[from + 1] < wanted) from += 1;
    const share = Math.min(1, (wanted - at[from]) / (at[from + 1] - at[from]));
    return {
      x: points[from].x + (points[from + 1].x - points[from].x) * share,
      y: points[from].y + (points[from + 1].y - points[from].y) * share,
    };
  });
}

/** Center of the circle that fits best by least squares, or null for a straight line. */
function fitCenter(points: readonly Point[]): Point | null {
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  let xx = 0;
  let yy = 0;
  let xy = 0;
  let pullX = 0;
  let pullY = 0;
  for (const point of points) {
    const x = point.x - meanX;
    const y = point.y - meanY;
    const square = x * x + y * y;
    xx += x * x;
    yy += y * y;
    xy += x * y;
    pullX += (x * square) / 2;
    pullY += (y * square) / 2;
  }
  const determinant = xx * yy - xy * xy;
  if (determinant <= 1e-6 * (xx + yy) ** 2) return null;
  return {
    x: meanX + (pullX * yy - pullY * xy) / determinant,
    y: meanY + (pullY * xx - pullX * xy) / determinant,
  };
}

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

  const line = evenly(points);
  const center = fitCenter(line);
  if (!center) return { ...empty('partial'), points: points.length };
  const radii = line.map((point) => Math.hypot(point.x - center.x, point.y - center.y));
  const radius = radii.reduce((sum, value) => sum + value, 0) / radii.length;
  if (radius < 0.055) return { ...empty('too-small'), points: points.length };

  const radiusVariation =
    Math.sqrt(radii.reduce((sum, value) => sum + (value - radius) ** 2, 0) / radii.length) / radius;
  const angles = line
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
  // One loop turns once around the center. Going round twice, or back along the same arc, does not.
  let turned = 0;
  let travelled = 0;
  for (let index = 1; index < line.length; index += 1) {
    const before = Math.atan2(line[index - 1].y - center.y, line[index - 1].x - center.x);
    const after = Math.atan2(line[index].y - center.y, line[index].x - center.x);
    const step = Math.atan2(Math.sin(after - before), Math.cos(after - before));
    turned += step;
    travelled += Math.abs(step);
  }
  const loops = Math.abs(turned) / (Math.PI * 2);
  if (loops < 0.66 || loops > 1.35 || travelled > Math.abs(turned) * 1.5) {
    return {
      accepted: false,
      score: 0,
      points: points.length,
      radiusVariation,
      closure,
      coverage,
      reason: 'not-one-loop',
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
