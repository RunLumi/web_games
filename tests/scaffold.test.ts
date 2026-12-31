import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiredGameLocaleIds } from '../src/lib/model.ts';
import { createApp } from '../scripts/scaffold.mjs';

test('new game drafts include a file for every language a game needs and the review status', () => {
  const root = mkdtempSync(join(tmpdir(), 'lumi-game-draft-'));
  const gameRoot = join(root, 'src/apps/dots-and-boxes');
  try {
    createApp(root, 'dots-and-boxes', 'two-player');
    const files = readdirSync(join(gameRoot, 'locales')).sort();
    assert.deepEqual(files, requiredGameLocaleIds.map((id) => `${id}.json`).sort());
    const meta = JSON.parse(
      readFileSync(join(gameRoot, 'meta.ts'), 'utf8').split('default ')[1].split(' satisfies')[0],
    );
    assert.equal(meta.kind, 'game');
    assert.equal(meta.published, false);
    assert.equal(meta.translationStatus, 'machine-draft');
    assert.equal(readFileSync(join(gameRoot, 'DESIGN.md'), 'utf8').includes('TODO'), true);
    assert.equal(
      readFileSync(join(gameRoot, 'App.tsx'), 'utf8').includes('data-fullscreen-toggle'),
      true,
    );
    assert.equal(
      JSON.parse(readFileSync(join(gameRoot, 'locales/en.json'), 'utf8')).categoryName,
      'TODO',
    );
    assert.equal(
      JSON.parse(readFileSync(join(gameRoot, 'locales/en.json'), 'utf8')).ui.fullscreen,
      'TODO',
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
