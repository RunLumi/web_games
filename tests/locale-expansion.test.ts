import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { locales } from '../src/lib/i18n/locales.ts';
import { topSpeakerLanguageTargets2026 } from '../src/lib/i18n/top-speaker-languages-2026.ts';

const addedLocaleIds = [
  'wuu',
  'yue',
  'arz',
  'pcm',
  'apc',
  'om',
  'sd',
  'hsn',
  'nan',
  'arq',
  'bho',
  'hak',
  'su',
  'ary',
  'apd',
  'skr',
  'mg',
  'awa',
  'so',
  'gan',
  'bar',
  'mai',
  'ny',
  'as',
  'mad',
  'rkt',
  'bgc',
  'mag',
  'mwr',
  'tts',
  'fuv',
  'hne',
  'dcc',
  'sn',
  'ak',
  'wo',
] as const;

const gameSlugs = [
  'dots-and-boxes',
  'hex-path-blocker',
  'mental-math-sprint',
  'secret-word-party',
  'vietnamese-daily-word-guess',
  'word-group-maker',
] as const;

const scriptByLocale: Record<(typeof addedLocaleIds)[number], string> = {
  wuu: 'Han',
  yue: 'Han',
  arz: 'Arabic',
  pcm: 'Latin',
  apc: 'Arabic',
  om: 'Latin',
  sd: 'Arabic',
  hsn: 'Han',
  nan: 'Han',
  arq: 'Arabic',
  bho: 'Devanagari',
  hak: 'Han',
  su: 'Latin',
  ary: 'Arabic',
  apd: 'Arabic',
  skr: 'Arabic',
  mg: 'Latin',
  awa: 'Devanagari',
  so: 'Latin',
  gan: 'Han',
  bar: 'Latin',
  mai: 'Devanagari',
  ny: 'Latin',
  as: 'Bengali',
  mad: 'Latin',
  rkt: 'Bengali',
  bgc: 'Devanagari',
  mag: 'Devanagari',
  mwr: 'Devanagari',
  tts: 'Thai',
  fuv: 'Latin',
  hne: 'Devanagari',
  dcc: 'Arabic',
  sn: 'Latin',
  ak: 'Latin',
  wo: 'Latin',
};

const allowedSharedTerms = new Set([
  'UTC',
  'HTML5',
  'URL',
  'JSON',
  '4×4',
  '00:00 UTC',
  ...Array.from({ length: 10 }, (_, number) => String(number)),
]);

function assertSameShape(reference: unknown, localized: unknown, path: string) {
  if (Array.isArray(reference)) {
    assert.ok(Array.isArray(localized), `${path}: expected an array`);
    assert.equal(localized.length, reference.length, `${path}: array length mismatch`);
    reference.forEach((value, index) => assertSameShape(value, localized[index], `${path}[${index}]`));
    return;
  }

  if (reference && typeof reference === 'object') {
    assert.ok(localized && typeof localized === 'object', `${path}: expected an object`);
    assert.deepEqual(
      Object.keys(localized).sort(),
      Object.keys(reference).sort(),
      `${path}: object keys differ`,
    );
    for (const key of Object.keys(reference)) {
      assertSameShape(
        (reference as Record<string, unknown>)[key],
        (localized as Record<string, unknown>)[key],
        path ? `${path}.${key}` : key,
      );
    }
    return;
  }

  assert.equal(typeof localized, typeof reference, `${path}: value type differs`);
  if (typeof reference === 'string') {
    const localizedText = localized as string;
    assert.ok(localizedText.trim(), `${path}: empty text`);
  }
}

function assertNoExactEnglishFallbacks(reference: unknown, localized: unknown, path: string) {
  if (Array.isArray(reference)) {
    assert.ok(Array.isArray(localized), `${path}: expected an array`);
    reference.forEach((value, index) =>
      assertNoExactEnglishFallbacks(value, localized[index], `${path}[${index}]`),
    );
    return;
  }

  if (reference && typeof reference === 'object') {
    for (const [key, value] of Object.entries(reference)) {
      assertNoExactEnglishFallbacks(
        value,
        (localized as Record<string, unknown>)[key],
        path ? `${path}.${key}` : key,
      );
    }
    return;
  }

  if (typeof reference === 'string' && reference === localized) {
    assert.ok(allowedSharedTerms.has(reference), `${path} is unchanged English: ${reference}`);
  }
}

test('all 86 ranked speaker targets map to registered locales', () => {
  assert.equal(topSpeakerLanguageTargets2026.length, 86);
  const registered = new Set(locales.map((locale) => locale.id));
  assert.equal(new Set(topSpeakerLanguageTargets2026.map((target) => target.localeId)).size, 86);
  for (const [index, target] of topSpeakerLanguageTargets2026.entries()) {
    assert.equal(target.rank, index + 1);
    assert.ok(registered.has(target.localeId), `Missing route for ${target.name}`);
  }
});

test('36 added locale packs use their declared writing system with complete translated copy', () => {
  assert.equal(locales.length, 122);
  for (const slug of gameSlugs) {
    const localeDir = join('src/apps', slug, 'locales');
    const english = JSON.parse(readFileSync(join(localeDir, 'en.json'), 'utf8')) as unknown;
    const files = new Set(
      readdirSync(localeDir)
        .filter((file) => file.endsWith('.json'))
        .map((file) => file.slice(0, -5)),
    );

    for (const localeId of addedLocaleIds) {
      assert.ok(files.has(localeId), `${slug} is missing ${localeId}.json`);
      const localized = JSON.parse(readFileSync(join(localeDir, `${localeId}.json`), 'utf8')) as unknown;
      assertSameShape(english, localized, `${slug}/${localeId}`);
      assert.ok(!JSON.stringify(localized).includes('TODO'), `${slug}/${localeId} has placeholder text`);
      assertNoExactEnglishFallbacks(english, localized, `${slug}/${localeId}`);

      const definition = locales.find((locale) => locale.id === localeId)!;
      const script = scriptByLocale[localeId];
      assert.equal(definition.dir, script === 'Arabic' ? 'rtl' : 'ltr', `${localeId} direction`);
      assert.match(
        JSON.stringify(localized),
        new RegExp(`\\p{Script=${script}}`, 'u'),
        `${slug}/${localeId} is missing ${script} text`,
      );
    }
  }
});

test('every published game has a distinct title for each of the 122 locale routes', () => {
  for (const slug of gameSlugs) {
    const localeDir = join('src/apps', slug, 'locales');
    const titles = locales.map((locale) => {
      const copy = JSON.parse(readFileSync(join(localeDir, `${locale.id}.json`), 'utf8')) as {
        title: string;
      };
      return copy.title;
    });
    assert.equal(new Set(titles).size, locales.length, `${slug} has duplicate localized titles`);
  }
});

test('Secret Word Party has four distinct translated pairs in every new locale', () => {
  const localeDir = join('src/apps/secret-word-party/locales');
  for (const localeId of addedLocaleIds) {
    const copy = JSON.parse(readFileSync(join(localeDir, `${localeId}.json`), 'utf8')) as {
      wordPairs: [string, string][];
    };
    assert.equal(copy.wordPairs.length, 4, `${localeId}: pair count`);
    for (const [left, right] of copy.wordPairs) {
      assert.ok(left.trim() && right.trim(), `${localeId}: empty pair`);
      assert.notEqual(left, right, `${localeId}: duplicate pair word`);
    }
  }
});
