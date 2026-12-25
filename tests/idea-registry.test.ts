import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseCsv, validateIdeaRegistry } from '../scripts/idea-registry.mjs';

test('CSV parsing preserves quoted commas and escaped quotes', () => {
  assert.deepEqual(parseCsv('ID,Why\nG001,"one, two and ""three"""\n'), [
    ['ID', 'Why'],
    ['G001', 'one, two and "three"'],
  ]);
  assert.throws(() => parseCsv('ID,Why\nG001,"unfinished\n'), /Unclosed quoted CSV field/);
});

test('the 500-idea lifecycle tracker matches every published game manifest', () => {
  const text = readFileSync('docs/idea_registry.csv', 'utf8');
  assert.deepEqual(validateIdeaRegistry(text), {
    counts: { Idea: 470, Pilot: 0, Draft: 0, Published: 23, Merged: 7, Retired: 0 },
    published: 23,
    apps: 23,
    designs: 23,
    total: 500,
  });
});

test('duplicate published app mappings and missing live manifests fail the registry check', () => {
  const text = readFileSync('docs/idea_registry.csv', 'utf8');
  assert.throws(
    () =>
      validateIdeaRegistry(text.replace('Published,mobile-aim-trainer', 'Published,sequence-memory')),
    /duplicate published app mapping/,
  );
  assert.throws(() => validateIdeaRegistry(text, ['sequence-memory']), /points to missing app/);
});
