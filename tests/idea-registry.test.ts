import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsvRecords, verifyIdeaRegistry } from '../scripts/idea-registry.mjs';

test('idea registry parses quoted commas and escaped quotes', () => {
  assert.deepEqual(parseCsvRecords('ID,Name,Note\nG001,"A, B","said ""go"""\n'), [
    { ID: 'G001', Name: 'A, B', Note: 'said "go"' },
  ]);
});

test('all 500 ideas map to the published game catalog without counting merges twice', () => {
  const report = verifyIdeaRegistry(readFileSync('docs/idea_registry.csv', 'utf8'));
  assert.equal(report.total, 500);
  assert.equal(report.statusCounts.Published, report.publishedSlugs.length);
  assert.equal(report.statusCounts.Merged, report.mergedTargets.length);
  assert.equal(new Set(report.publishedSlugs).size, report.publishedSlugs.length);
  assert.ok(report.mergedTargets.every((slug) => report.publishedSlugs.includes(slug)));
  assert.equal(Object.values(report.statusCounts).reduce((sum, count) => sum + count, 0), 500);
});
