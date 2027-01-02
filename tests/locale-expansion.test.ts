import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { locales } from '../src/lib/i18n/locales.ts';
import { localesOf } from './game-locales.ts';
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
  'checkers',
  'nine-mens-morris',
  'sea-battle',
  'schulte-table',
  'backgammon',
  'sea-battle-solitaire',
  'sequence-memory',
  'minesweeper',
  'nonogram',
  'hashi',
  'kakuro',
  'code-breaker',
  'star-battle',
  'futoshiki',
  'binary-puzzle',
  'killer-sudoku',
  'jigsaw-sudoku',
  'number-path',
  'tents-and-trees',
  'sliding-puzzle',
  'sliding-block-puzzle',
  'snakes-and-ladders',
  'bingo',
  'word-search',
  'crossword-maker',
  'friend-quiz',
  'word-guess-maker',
  'dominoes',
  'mexican-train',
  'dots-and-boxes',
  'four-in-a-row',
  'gomoku',
  'hex-path-blocker',
  'mancala',
  'mental-math-sprint',
  'reversi',
  'secret-word-party',
  'ultimate-tic-tac-toe',
  'vietnamese-daily-word-guess',
  'word-group-maker',
] as const;

const scriptByFamily = {
  latin: 'Latin',
  cjk: 'Han',
  arabic: 'Arabic',
  hebrew: 'Hebrew',
  cyrillic: 'Cyrillic',
  greek: 'Greek',
  thai: 'Thai',
  devanagari: 'Devanagari',
  bengali: 'Bengali',
  tamil: 'Tamil',
  telugu: 'Telugu',
  gujarati: 'Gujarati',
  kannada: 'Kannada',
  malayalam: 'Malayalam',
  sinhala: 'Sinhala',
  gurmukhi: 'Gurmukhi',
  odia: 'Oriya',
  khmer: 'Khmer',
  myanmar: 'Myanmar',
  lao: 'Lao',
  georgian: 'Georgian',
  armenian: 'Armenian',
  ethiopic: 'Ethiopic',
} as const;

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
  'MCP',
  'MCP_LIMIT',
  'Google Analytics',
  'Cloudflare',
  'Lumi Web Games',
  'Lumi',
  // The usual name of the game in most languages with a Latin script.
  'Reversi',
  // What a player shouts on a full line, in Latin-script languages that keep the word.
  'Bingo!',
  'Mancala',
  'Backgammon',
  'Minesweeper',
  'Nonogram',
  'Hashi',
  'Kakuro',
  'Killer Sudoku',
  'Jigsaw Sudoku',
  'Star Battle',
  'Futoshiki',
  'Google',
  '/webgames/',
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

test('every locale has complete full-directory UI and category packs in its registered script', () => {
  const englishUi = JSON.parse(readFileSync('src/i18n/ui/en.json', 'utf8')) as Record<string, unknown>;
  const englishCategories = JSON.parse(readFileSync('src/i18n/categories/en.json', 'utf8')) as Record<
    string,
    unknown
  >;

  for (const locale of locales) {
    const uiPath = `src/i18n/ui/${locale.id}.json`;
    const categoryPath = `src/i18n/categories/${locale.id}.json`;
    const uiFiles = new Set(readdirSync('src/i18n/ui').filter((file) => file.endsWith('.json')));
    const categoryFiles = new Set(
      readdirSync('src/i18n/categories').filter((file) => file.endsWith('.json')),
    );
    assert.ok(uiFiles.has(`${locale.id}.json`), `${locale.id}: missing site UI pack`);
    assert.ok(categoryFiles.has(`${locale.id}.json`), `${locale.id}: missing category pack`);

    const ui = JSON.parse(readFileSync(uiPath, 'utf8')) as Record<string, unknown>;
    const categories = JSON.parse(readFileSync(categoryPath, 'utf8')) as Record<string, unknown>;
    assertSameShape(englishUi, ui, `${locale.id}/site-ui`);
    assertSameShape(englishCategories, categories, `${locale.id}/categories`);
    const categoryCopy = Object.values(categories) as Array<{
      summary: string;
      description: string;
    }>;
    assert.equal(
      new Set(categoryCopy.map((copy) => copy.summary)).size,
      12,
      `${locale.id}: category summaries need distinct intent`,
    );
    assert.equal(
      new Set(categoryCopy.map((copy) => copy.description)).size,
      12,
      `${locale.id}: category descriptions need distinct intent`,
    );
    assert.ok(
      ui.translationStatus === 'machine-draft' || ui.translationStatus === 'reviewed',
      `${locale.id}: missing translation status`,
    );
    assert.ok(!JSON.stringify(ui).includes('TODO'), `${locale.id}: UI placeholder`);
    assert.ok(!JSON.stringify(categories).includes('TODO'), `${locale.id}: category placeholder`);

    if (locale.id !== 'en') {
      const { translationStatus: _status, ...englishText } = englishUi;
      const { translationStatus: _localizedStatus, ...localizedText } = ui;
      assertNoExactEnglishFallbacks(englishText, localizedText, `${locale.id}/site-ui`);
      assertNoExactEnglishFallbacks(englishCategories, categories, `${locale.id}/categories`);
    }

    const writingSystem =
      locale.script === 'cjk' && locale.id === 'ko' ? 'Hangul' : scriptByFamily[locale.script];
    assert.match(
      `${JSON.stringify(ui)}${JSON.stringify(categories)}`,
      new RegExp(`\\p{Script=${writingSystem}}`, 'u'),
      `${locale.id}: missing ${writingSystem} site copy`,
    );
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

test('no new game is made in Vietnamese', () => {
  // The owner's rule of 31 December 2026. The 28 games published before it still have theirs, and so
  // do the eight inherited utilities, which are not in the catalog.
  const made = readdirSync('src/apps').filter((slug) => existsSync(`src/apps/${slug}/locales/vi.json`));
  assert.ok(made.length <= 28 + 8, `one of these is new: ${made.join(', ')}`);
  assert.ok(!made.includes('binary-puzzle'));
  assert.ok(!made.includes('killer-sudoku'));
  assert.ok(!made.includes('jigsaw-sudoku'));
  assert.ok(!made.includes('number-path'));
  assert.ok(!made.includes('tents-and-trees'));
  assert.ok(!made.includes('sliding-puzzle'));
  assert.ok(!made.includes('sliding-block-puzzle'));
  assert.ok(!made.includes('snakes-and-ladders'));
  assert.ok(!made.includes('bingo'));
  assert.ok(!made.includes('word-search'));
  assert.ok(!made.includes('crossword-maker'));
  assert.ok(!made.includes('dominoes'));
  assert.ok(!made.includes('mexican-train'));
});

test('every published game has a distinct title for each of its locale routes', () => {
  for (const slug of gameSlugs) {
    const localeDir = join('src/apps', slug, 'locales');
    const routes = localesOf(slug);
    assert.ok(routes.length >= locales.length - 1, `${slug} misses a language`);
    const titles = routes.map((locale) => {
      const copy = JSON.parse(readFileSync(join(localeDir, `${locale.id}.json`), 'utf8')) as {
        title: string;
      };
      return copy.title;
    });
    assert.equal(new Set(titles).size, routes.length, `${slug} has duplicate localized titles`);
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
