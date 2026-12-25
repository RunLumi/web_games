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
    counts: { Idea: 465, Pilot: 0, Draft: 0, Published: 27, Merged: 8, Retired: 0 },
    published: 27,
    apps: 27,
    designs: 27,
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
