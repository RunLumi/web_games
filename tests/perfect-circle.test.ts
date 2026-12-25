import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { EMPTY_RECORD, parseRecord, recordRun } from '../src/apps/perfect-circle/best.ts';
import { assessCircle, averageScore, MAX_POINTS, type Point } from '../src/apps/perfect-circle/rules.ts';
import { localeIds } from '../src/lib/i18n/locales.ts';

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

test('drawing slowly in one part changes nothing, on a good circle or a poor one', () => {
  const at = (turn: number, wobble: number) => {
    const angle = turn * Math.PI * 2;
    const radius = 0.3 * (1 + wobble * Math.sin(angle * 3));
    return { x: 0.5 + Math.cos(angle) * radius, y: 0.5 + Math.sin(angle) * radius };
  };
  // The first half of the way takes three quarters of the points.
  const slow = (part: number) => (part < 0.75 ? (part * 2) / 3 : 0.5 + (part - 0.75) * 2);
  for (const wobble of [0, 0.1]) {
    const steady = Array.from({ length: 201 }, (_, index) => at(index / 200, wobble));
    const uneven = Array.from({ length: 201 }, (_, index) => at(slow(index / 200), wobble));
    const fast = Array.from({ length: 41 }, (_, index) => at(index / 40, wobble));
    const score = assessCircle(steady).score;
    assert.ok(wobble ? score < 95 : score === 100, `steady: ${score}`);
    assert.ok(Math.abs(assessCircle(uneven).score - score) <= 1, 'uneven speed');
    assert.ok(Math.abs(assessCircle(fast).score - score) <= 1, 'few points');
  }
});

test('an oval scores below a circle, and the place on the pad does not matter', () => {
  const oval = circle().map(({ x, y }) => ({ x, y: 0.5 + (y - 0.5) * 0.8 }));
  assert.ok(assessCircle(oval).score < 92);
  const moved = circle(120, () => 0.2).map(({ x, y }) => ({ x: x + 0.2, y: y - 0.25 }));
  assert.equal(assessCircle(moved).score, 100);
});

test('two loops, a line back along itself and scribbles use up no attempt', () => {
  const along = (turns: (part: number) => number) =>
    Array.from({ length: 301 }, (_, index) => {
      const angle = turns(index / 300) * Math.PI * 2;
      return { x: 0.5 + Math.cos(angle) * 0.3, y: 0.5 + Math.sin(angle) * 0.3 };
    });
  const back = (part: number) => 1 - Math.abs(1 - part * 2);
  for (const turns of [
    (part: number) => part * 2,
    (part: number) => part * 5,
    back,
    (part: number) => back(part) * 0.75,
  ]) {
    assert.equal(assessCircle(along(turns)).reason, 'not-one-loop');
  }
  const eight = Array.from({ length: 201 }, (_, index) => {
    const angle = (index / 200) * Math.PI * 2;
    return { x: 0.5 + 0.35 * Math.sin(angle), y: 0.5 + 0.3 * Math.sin(angle * 2) };
  });
  assert.equal(assessCircle(eight).accepted, false);
  // Going a little past the start is normal.
  assert.ok(assessCircle(along((part) => part * 1.08)).accepted);
  assert.ok(assessCircle(along((part) => part * 0.95)).accepted);
});

test('a very quick circle with few points still counts', () => {
  assert.ok(assessCircle(circle(11)).score >= 95);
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

test('every language has its own full copy', () => {
  const read = (lang: string) =>
    JSON.parse(readFileSync(`src/apps/perfect-circle/locales/${lang}.json`, 'utf8'));
  const english = read('en');
  for (const lang of localeIds) {
    const copy = read(lang);
    assert.ok([...copy.title].length <= 65, `${lang}: title too long`);
    assert.ok([...copy.description].length <= 170, `${lang}: description too long`);
    assert.notEqual(copy.description, copy.summary, `${lang}: the description only repeats the summary`);
    assert.equal(copy.steps.length, 3, `${lang}: three steps`);
    assert.equal(copy.faqs.length, 5, `${lang}: five answers`);
    assert.deepEqual(Object.keys(copy.ui).sort(), Object.keys(english.ui).sort(), `${lang}: ui keys`);
    if (lang !== 'en') assert.notEqual(copy.ui.closeLoop, english.ui.closeLoop, `${lang}: untranslated`);
  }
});
