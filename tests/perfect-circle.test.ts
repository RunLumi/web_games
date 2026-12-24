import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EMPTY_RECORD, parseRecord, recordRun } from '../src/apps/perfect-circle/best.ts';
import { assessCircle, averageScore, MAX_POINTS, type Point } from '../src/apps/perfect-circle/rules.ts';

function circle(steps = 120, radiusAt: (angle: number) => number = () => 0.32): Point[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = (index / steps) * Math.PI * 2;
    const radius = radiusAt(angle);
    return { x: 0.5 + Math.cos(angle) * radius, y: 0.5 + Math.sin(angle) * radius };
  });
}

test('a smooth closed circle earns a perfect score', () => {
  const result = assessCircle(circle());
  assert.equal(result.accepted, true);
  assert.equal(result.score, 100);
  assert.equal(result.reason, null);
});

test('radius wobble lowers the score without changing loop completion', () => {
  const result = assessCircle(circle(160, (angle) => 0.32 * (1 + 0.18 * Math.sin(angle * 5))));
  assert.equal(result.accepted, true);
  assert.ok(
    result.score < 85,
    `expected a visibly uneven circle to score below 85, got ${result.score}`,
  );
});

test('a partial arc and a line do not consume an attempt', () => {
  const arc = Array.from({ length: 80 }, (_, index) => {
    const angle = (index / 79) * Math.PI;
    return { x: 0.5 + Math.cos(angle) * 0.3, y: 0.5 + Math.sin(angle) * 0.3 };
  });
  const line = Array.from({ length: 80 }, (_, index) => ({ x: 0.2 + index / 200, y: 0.5 }));
  assert.equal(assessCircle(arc).accepted, false);
  assert.equal(assessCircle(line).accepted, false);
});

test('tiny, short, non-finite and out-of-bounds strokes are rejected safely', () => {
  const tiny = circle(80, () => 0.02);
  assert.equal(assessCircle(tiny).reason, 'too-small');
  assert.equal(assessCircle([{ x: 0.1, y: 0.1 }]).reason, 'too-short');
  assert.equal(
    assessCircle([
      { x: 0.1, y: 0.1 },
      { x: Number.NaN, y: 0.2 },
    ]).reason,
    'invalid',
  );
  assert.equal(assessCircle([{ x: -0.1, y: 0.2 }]).reason, 'invalid');
  assert.equal(
    assessCircle(Array.from({ length: MAX_POINTS + 1 }, () => ({ x: 0.5, y: 0.5 }))).reason,
    'invalid',
  );
});

test('run averages round to whole points', () => {
  assert.equal(averageScore([]), 0);
  assert.equal(averageScore([94, 91, 95, 93, 92]), 93);
});

test('the best record rejects malformed storage and only keeps whole scores', () => {
  assert.deepEqual(parseRecord(null), EMPTY_RECORD);
  assert.deepEqual(parseRecord({ best: 101, completedRuns: 2 }), EMPTY_RECORD);
  const record = recordRun(EMPTY_RECORD, 88);
  assert.deepEqual(record, { best: 88, completedRuns: 1 });
  assert.deepEqual(recordRun(record, 92), { best: 92, completedRuns: 2 });
  assert.deepEqual(recordRun(record, 101), record);
});
