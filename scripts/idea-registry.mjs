import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const statuses = new Set(['Idea', 'Pilot', 'Draft', 'Published', 'Merged', 'Retired']);

export function parseCsvRecords(source) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (character !== '"') {
        field += character;
      } else if (source[index + 1] === '"') {
        field += '"';
        index++;
      } else {
        quoted = false;
      }
    } else if (character === '"' && field === '') {
      quoted = true;
    } else if (character === ',') {
      row.push(field);
      field = '';
    } else if (character === '\n') {
      if (row.length || field) {
        row.push(field);
        rows.push(row);
      }
      row = [];
      field = '';
    } else if (character !== '\r') {
      field += character;
    }
  }

  assert.equal(quoted, false, 'Idea registry CSV has an unclosed quoted field.');
  if (row.length || field) {
    row.push(field);
    rows.push(row);
  }
  assert.ok(rows.length > 0, 'Idea registry CSV is empty.');

  const [headers, ...values] = rows;
  assert.equal(new Set(headers).size, headers.length, 'Idea registry CSV has duplicate headers.');
  return values.map((cells, index) => {
    assert.equal(
      cells.length,
      headers.length,
      `Idea registry row ${index + 2} has ${cells.length} fields; expected ${headers.length}.`,
    );
    return Object.fromEntries(headers.map((header, column) => [header, cells[column]]));
  });
}

function readGameMeta(appsDir, slug) {
  const path = join(appsDir, slug, 'meta.ts');
  assert.ok(existsSync(path), `Registry app slug has no manifest: ${slug}`);
  const source = readFileSync(path, 'utf8');
  assert.match(source, /kind:\s*['"]game['"]/, `Registry app slug is not a game: ${slug}`);
  return { published: /\bpublished:\s*true\b/.test(source) };
}

export function verifyIdeaRegistry(source, appsDir = 'src/apps') {
  const entries = parseCsvRecords(source);
  assert.equal(entries.length, 500, 'The scored idea registry must contain exactly 500 rows.');
  for (const header of ['ID', 'Status', 'App_Slug']) {
    assert.ok(Object.hasOwn(entries[0], header), `Idea registry is missing its ${header} column.`);
  }

  const ids = new Set();
  const publishedSlugs = new Set();
  const mergedTargets = [];
  const statusCounts = Object.fromEntries([...statuses].map((status) => [status, 0]));

  for (const entry of entries) {
    assert.match(entry.ID, /^G\d{3}$/, `Invalid idea ID: ${entry.ID}`);
    assert.ok(!ids.has(entry.ID), `Duplicate idea ID: ${entry.ID}`);
    ids.add(entry.ID);
    assert.ok(statuses.has(entry.Status), `Invalid status for ${entry.ID}: ${entry.Status}`);
    statusCounts[entry.Status]++;

    if (entry.Status === 'Idea') {
      assert.equal(entry.App_Slug, '', `Unbuilt idea ${entry.ID} must not claim an app slug.`);
      continue;
    }

    if (entry.Status === 'Retired') continue;
    assert.match(entry.App_Slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `${entry.ID} needs a valid app slug.`);
    const meta = readGameMeta(appsDir, entry.App_Slug);

    if (entry.Status === 'Published') {
      assert.ok(meta.published, `${entry.ID} maps to an unpublished game: ${entry.App_Slug}`);
      assert.ok(!publishedSlugs.has(entry.App_Slug), `Duplicate published app mapping: ${entry.App_Slug}`);
      publishedSlugs.add(entry.App_Slug);
    } else if (entry.Status === 'Draft') {
      assert.equal(meta.published, false, `${entry.ID} draft is already published: ${entry.App_Slug}`);
    } else if (entry.Status === 'Merged') {
      assert.ok(meta.published, `${entry.ID} must merge into a published game: ${entry.App_Slug}`);
      mergedTargets.push(entry.App_Slug);
    }
  }

  const livePublishedSlugs = readdirSync(appsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((slug) => {
      const path = join(appsDir, slug, 'meta.ts');
      if (!existsSync(path)) return false;
      const source = readFileSync(path, 'utf8');
      return /kind:\s*['"]game['"]/.test(source) && /\bpublished:\s*true\b/.test(source);
    })
    .sort();

  assert.deepEqual(
    [...publishedSlugs].sort(),
    livePublishedSlugs,
    'Published registry rows must map one-to-one to published game manifests.',
  );
  for (const slug of mergedTargets) {
    assert.ok(publishedSlugs.has(slug), `Merged idea points outside the published registry: ${slug}`);
  }

  return {
    total: entries.length,
    statusCounts,
    publishedSlugs: livePublishedSlugs,
    mergedTargets,
  };
}
