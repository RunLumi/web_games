import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  accuracyOf,
  createRun,
  isFinished,
  TARGET_COUNT,
  tapTarget,
} from '../src/apps/mobile-aim-trainer/rules.ts';
import { emptySaved, parseSaved, saveBest } from '../src/apps/mobile-aim-trainer/best.ts';
import { localeIds } from '../src/lib/i18n/locales.ts';
import { topSpeakerLanguageTargets2026 } from '../src/lib/i18n/top-speaker-languages-2026.ts';

test('a seed gives the same bounded 30-target course and different seeds give another course', () => {
  const first = createRun(42);
  const repeated = createRun(42);
  const changed = createRun(43);
  assert.equal(first.targets.length, TARGET_COUNT);
  assert.deepEqual(first.targets, repeated.targets);
  assert.notDeepEqual(first.targets, changed.targets);
  assert.ok(first.targets.every(({ x, y }) => x >= 0.15 && x <= 0.85 && y >= 0.15 && y <= 0.85));
  assert.ok(first.targets.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
});

test('misses do not advance a target; a centered tap scores and time never runs backward', () => {
  const start = createRun(9);
  const missed = tapTarget(start, { x: 0, y: 0 }, 400);
  assert.equal(missed.tap, 'miss');
  assert.equal(missed.run.targetIndex, 0);
  assert.equal(missed.run.misses, 1);
  const hit = tapTarget(missed.run, start.targets[0], 700);
  assert.equal(hit.tap, 'hit');
  assert.equal(hit.run.targetIndex, 1);
  assert.equal(hit.run.hits, 1);
  assert.throws(() => tapTarget(hit.run, { ...start.targets[1] }, 600), RangeError);
  assert.equal(accuracyOf(hit.run), 0.5);
});

test('a full clean course ends at exactly 30 hits and ignores later taps', () => {
  let run = createRun(7);
  for (let index = 0; index < run.targets.length; index++) {
    const result = tapTarget(run, run.targets[index], (index + 1) * 200);
    run = result.run;
    assert.equal(result.tap, index === TARGET_COUNT - 1 ? 'finished' : 'hit');
  }
  assert.equal(isFinished(run), true);
  assert.equal(run.hits, TARGET_COUNT);
  assert.equal(run.misses, 0);
  assert.equal(run.elapsedMs, 6_000);
  assert.equal(accuracyOf(run), 1);
  assert.deepEqual(tapTarget(run, { x: 0.5, y: 0.5 }, 7_000), { run, tap: 'finished' });
});

test('invalid seeds, coordinates and timestamps are rejected', () => {
  for (const seed of [-1, 1.2, 0x1_0000_0000, Number.NaN])
    assert.throws(() => createRun(seed), RangeError);
  const run = createRun(1);
  for (const [point, time] of [
    [{ x: -0.1, y: 0.5 }, 0],
    [{ x: 0.5, y: 1.1 }, 0],
    [{ x: Number.NaN, y: 0.5 }, 0],
    [{ x: 0.5, y: 0.5 }, -1],
  ] as const) {
    assert.throws(() => tapTarget(run, point, time), RangeError);
  }
  assert.throws(() => tapTarget(run, run.targets[0], 0, 119), RangeError);
  assert.equal(
    tapTarget(run, { x: run.targets[0].x + 40 / 560, y: run.targets[0].y }, 0, 560).tap,
    'miss',
  );
});

test('best time storage accepts only bounded positive values and keeps the fastest run', () => {
  assert.deepEqual(parseSaved(null), emptySaved);
  assert.deepEqual(parseSaved('{'), emptySaved);
  assert.deepEqual(parseSaved(JSON.stringify({ bestMs: -1 })), emptySaved);
  assert.deepEqual(parseSaved(JSON.stringify({ bestMs: 3_600_001 })), emptySaved);
  assert.deepEqual(saveBest(emptySaved, 0), emptySaved);
  const saved = saveBest(emptySaved, 6000);
  assert.deepEqual(saved, { bestMs: 6000 });
  assert.equal(saveBest(saved, 8000), saved);
  assert.deepEqual(saveBest(saved, 5000), { bestMs: 5000 });
});

test('all 122 locale routes have complete copy, including the 86 ranked targets', () => {
  const files = readdirSync('src/apps/mobile-aim-trainer/locales').sort();
  assert.deepEqual(files, localeIds.map((id) => `${id}.json`).sort());
  for (const target of topSpeakerLanguageTargets2026)
    assert.ok(files.includes(`${target.localeId}.json`));
  const english = JSON.parse(readFileSync('src/apps/mobile-aim-trainer/locales/en.json', 'utf8'));
  for (const lang of localeIds) {
    const copy = JSON.parse(readFileSync(`src/apps/mobile-aim-trainer/locales/${lang}.json`, 'utf8'));
    assert.ok(copy.name.trim(), `${lang}: missing game name`);
    assert.ok([...copy.title].length <= 65, `${lang}: title too long`);
    assert.ok([...copy.description].length <= 170, `${lang}: description too long`);
    assert.notEqual(copy.description, copy.summary, `${lang}: the description only repeats the summary`);
    assert.equal(copy.steps.length, 3, `${lang}: three steps`);
    assert.equal(copy.faqs.length, 4, `${lang}: four answers`);
    assert.deepEqual(Object.keys(copy.ui).sort(), Object.keys(english.ui).sort(), `${lang}: ui keys`);
    for (const [key, value] of Object.entries(copy.ui)) {
      assert.ok(
        typeof value === 'string' && value.trim() && !value.includes('TODO'),
        `${lang}: ui.${key}`,
      );
    }
  }
});
