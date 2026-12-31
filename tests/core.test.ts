import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adsenseLocaleIds, locales, rtlLocaleIds, tier4LocaleIds } from '../src/lib/i18n/locales.ts';
import { topSpeakerLanguageTargets2026 } from '../src/lib/i18n/top-speaker-languages-2026.ts';
import { categoryIds } from '../src/lib/categories.ts';
import { gameNumberFormatter } from '../src/lib/i18n/format.ts';
import {
  directories,
  hasFullLocaleCoverage,
  isGameMeta,
  localeIds,
  nextGames,
  pageSize,
  pageTitle,
  relatedGames,
  reservedSlugs,
  searchCards,
  showsDraftNotice,
  url,
  type CategoryId,
} from '../src/lib/model.ts';
import { buildCanonicalSeo, buildGameSchema } from '../src/lib/seo.ts';

test('122 locale routes include all 86 ranked language targets and preserve SEO tiers', () => {
  assert.equal(locales.length, 122);
  assert.equal(locales.filter((locale) => locale.tier === 1).length, 13);
  assert.equal(locales.filter((locale) => locale.tier === 2).length, 12);
  assert.equal(locales.filter((locale) => locale.tier === 3).length, 26);
  assert.equal(locales.filter((locale) => locale.tier === 4).length, 71);
  assert.equal(adsenseLocaleIds.length, 51);
  assert.equal(tier4LocaleIds.length, 71);
  assert.deepEqual(
    [...rtlLocaleIds].sort(),
    ['apc', 'apd', 'ar', 'arq', 'arz', 'dcc', 'fa', 'he', 'ps', 'sd', 'skr', 'ur', 'ary'].sort(),
  );
  assert.equal(new Set(locales.map((locale) => locale.id)).size, 122);
  assert.equal(new Set(locales.map((locale) => locale.code)).size, 122);
  assert.equal(new Set(locales.map((locale) => locale.code.toLowerCase().split('-')[0])).size, 119);
  assert.equal(locales.find((locale) => locale.id === 'si')?.script, 'sinhala');
  assert(locales.every((locale) => Intl.getCanonicalLocales(locale.code).length === 1));
  assert(locales.every((locale) => reservedSlugs.has(locale.id)));
  assert.equal(topSpeakerLanguageTargets2026.length, 86);
  assert(topSpeakerLanguageTargets2026.every((target, index) => target.rank === index + 1));
  assert.equal(new Set(topSpeakerLanguageTargets2026.map((target) => target.rank)).size, 86);
  assert.equal(new Set(topSpeakerLanguageTargets2026.map((target) => target.localeId)).size, 86);
  assert(
    topSpeakerLanguageTargets2026.every((target) =>
      locales.some((locale) => locale.id === target.localeId),
    ),
  );
});

test('game counters keep locale digits stable across SSR and browser ICU versions', () => {
  assert.equal(gameNumberFormatter('ps').format(123), '۱۲۳');
  assert.equal(gameNumberFormatter('ne').format(123), '१२३');
  assert.equal(gameNumberFormatter('my').format(123), '၁၂၃');
  assert.equal(gameNumberFormatter('sd').format(123), '١٢٣');
  assert.equal(gameNumberFormatter('bho').format(123), '१२३');
  assert.equal(gameNumberFormatter('as').format(123), '১২৩');
  assert.equal(gameNumberFormatter('bgc').format(123), '१२३');
  assert.equal(gameNumberFormatter('ar').format(123), '123');
  assert.equal(gameNumberFormatter('en').format(1234), '1234');
});

test('game taxonomy has twelve categories and legacy utility manifests are not games', () => {
  assert.equal(categoryIds.length, 12);
  assert.equal(new Set(categoryIds).size, 12);
  assert.equal(
    isGameMeta({
      published: true,
      category: 'developer',
      tags: ['json'],
      order: 1,
      icon: 'braces',
    }),
    false,
  );
  assert.equal(
    isGameMeta({
      kind: 'game',
      published: false,
      translationStatus: 'machine-draft',
      category: 'logic',
      tags: ['grid'],
      order: 1,
      icon: 'puzzle',
    }),
    true,
  );
  const empty = directories([]);
  assert.equal(empty.length, 1);
  assert.equal(empty[0].path, '');
  assert.equal(empty[0].total, 0);
  assert.deepEqual(empty[0].items, []);
});

test('published games must have complete packs for every registered locale route', () => {
  assert.equal(localeIds.length, 122);
  assert.equal(hasFullLocaleCoverage(localeIds), true);
  assert.equal(hasFullLocaleCoverage(['en', 'vi']), false);
  // Vietnamese is the only language that a game may leave out.
  for (const locale of localeIds) {
    const others = localeIds.filter((id) => id !== locale);
    assert.equal(hasFullLocaleCoverage(others), locale === 'vi', locale);
  }
});

test('game directory pagination covers 500 games once across twelve categories', () => {
  const catalog = Array.from({ length: 500 }, (_, index) => ({
    slug: 'game-' + index,
    category: categoryIds[index % categoryIds.length],
  }));
  const sections = directories(catalog);
  const all = sections.filter((section) => !section.category);
  assert.equal(all.length, Math.ceil(500 / pageSize));
  assert.equal(all[0].path, '');
  assert.deepEqual(
    all.flatMap((section) => section.items),
    catalog,
  );
  assert.equal(new Set(sections.map((section) => section.path)).size, sections.length);
  assert(sections.every((section) => section.items.length > 0 && section.items.length <= pageSize));
  for (const category of categoryIds) {
    assert.deepEqual(
      sections.filter((section) => section.category === category).flatMap((section) => section.items),
      catalog.filter((game) => game.category === category),
    );
  }
  assert.equal(url('vi', all[1].path), '/webgames/vi/page/2');
  assert.equal(url('pt-br', 'dots-and-boxes'), '/webgames/pt-br/dots-and-boxes');
  assert.equal(url('en'), '/webgames');
});

test('related games rank same-category and shared-tag candidates first', () => {
  const pool = [
    { slug: 'a', category: 'logic' as const, tags: ['grid', 'seeded'], order: 1 },
    { slug: 'b', category: 'logic' as const, tags: ['daily'], order: 2 },
    { slug: 'c', category: 'daily' as const, tags: ['seeded'], order: 3 },
    { slug: 'd', category: 'logic' as const, tags: ['grid', 'seeded'], order: 4 },
  ];
  assert.deepEqual(
    relatedGames(pool[0], pool, 3).map((game) => game.slug),
    ['d', 'b', 'c'],
  );
});

test('related games fill free slots with games that share nothing, after every real match', () => {
  const pool = [
    { slug: 'a', category: 'logic' as const, tags: ['grid'], order: 5 },
    { slug: 'unrelated-late', category: 'party' as const, tags: ['roles'], order: 4 },
    { slug: 'unrelated-early', category: 'daily' as const, tags: ['words'], order: 1 },
    { slug: 'match', category: 'logic' as const, tags: ['tiles'], order: 9 },
  ];
  const slugs = (limit: number) => relatedGames(pool[0], pool, limit).map((game) => game.slug);
  assert.deepEqual(slugs(6), ['match', 'unrelated-early', 'unrelated-late']);
  assert.deepEqual(slugs(1), ['match']);
});

test('a game that needs one language is offered only to readers of that language', () => {
  const related = [{ slug: 'viet', playableIn: ['vi' as const] }, { slug: 'a' }, { slug: 'b' }];
  const slugs = (lang: 'vi' | 'en') => nextGames(related, lang, 2).map((game) => game.slug);
  assert.deepEqual(slugs('vi'), ['viet', 'a']);
  assert.deepEqual(slugs('en'), ['a', 'b']);
});

test('multilingual search handles Vietnamese diacritics, CJK, and Arabic normalization', () => {
  const wordGame = {
    slug: 'viet-word-chain',
    category: 'word' as const,
    name: 'Nối từ tiếng Việt',
    icon: 'book',
    summary: 'Chơi nối từ nhanh',
    keywords: 'nối chữ tiếng việt',
    tags: ['word', 'vietnamese'],
  };
  assert.deepEqual(searchCards([wordGame], 'noi tu', 'vi'), [wordGame]);
  assert.deepEqual(searchCards([wordGame], 'TIẾNG việt', 'vi'), [wordGame]);

  const jaGame = {
    ...wordGame,
    slug: 'kana-match',
    name: 'かな合わせ',
    summary: 'ひらがなのゲーム',
    keywords: 'かな あわせ',
  };
  assert.deepEqual(searchCards([jaGame], 'あわせ', 'ja'), [jaGame]);

  const arGame = {
    ...wordGame,
    slug: 'arabic-letters',
    name: 'لعبة الكلمات',
    summary: 'لعبة كلمات عربية',
    keywords: 'كلمات عربية',
  };
  assert.deepEqual(searchCards([arGame], 'كلمات', 'ar'), [arGame]);
});

test('search ranks game names before keyword matches and keeps prefix matching', () => {
  const first = {
    slug: 'quick-reaction',
    name: 'Quick reaction test',
    summary: '',
    category: 'skill-tests' as const,
    icon: 'target',
    keywords: '',
    tags: ['reaction'],
  };
  const second = {
    ...first,
    name: 'Tap target game',
    slug: 'tap-target',
    keywords: 'quick reaction',
  };
  assert.deepEqual(searchCards([second, first], 'quick', 'en'), [first, second]);
  assert.deepEqual(searchCards([second, first], 'reaction qui', 'en'), [second, first]);
});

test('game SEO uses localized canonicals and GameApplication schema', () => {
  const seo = buildCanonicalSeo('vi', 'dots-and-boxes', ['en', 'vi']);
  assert.equal(seo.canonical, 'https://runlumi.app/webgames/vi/dots-and-boxes');
  assert.equal(seo.xDefault, 'https://runlumi.app/webgames/dots-and-boxes');
  assert.equal(seo.locale.dir, 'ltr');

  const copy = {
    name: 'Dots and boxes',
    categoryName: 'Two-player games',
    title: 'Dots and boxes online',
    summary: 'A two-player grid game.',
    description: 'Connect dots and close boxes.',
    keywords: 'dots boxes two player',
    steps: ['Draw an edge.'],
    example: 'Complete the last edge to claim a box.',
    faqs: [{ q: 'How do I win?', a: 'Claim more boxes.' }],
    ui: {},
  };
  const game = {
    kind: 'game' as const,
    published: true,
    translationStatus: 'reviewed' as const,
    category: 'two-player' as CategoryId,
    tags: ['grid', 'same-screen'],
    order: 1,
    icon: 'device-gamepad-2',
    slug: 'dots-and-boxes',
    locales: { en: copy },
    availableLocales: ['en' as const],
  };
  const graph = buildGameSchema({
    lang: 'en',
    canonical: 'https://runlumi.app/webgames/dots-and-boxes',
    description: copy.description,
    game,
    copy,
    allGamesLabel: 'All games',
    categoryUrl: 'https://runlumi.app/webgames/category/two-player',
  });
  assert.equal(graph[0]['@type'], 'WebApplication');
  assert.equal(graph[0].applicationCategory, 'GameApplication');
  assert.equal(graph.at(-1)?.['@type'], 'FAQPage');
});

test('page titles name the brand once, also with a page number', () => {
  assert.equal(
    pageTitle('Free mobile browser games | Lumi'),
    'Free mobile browser games | Lumi Web Games',
  );
  assert.equal(pageTitle('Free puzzles | Lumi', ' · Page 2'), 'Free puzzles · Page 2 | Lumi Web Games');
  assert.equal(pageTitle('Star Battle | Queens Puzzle'), 'Star Battle | Queens Puzzle | Lumi Web Games');
});

test('the machine translation notice is for unreviewed translations, never for the English original', () => {
  assert.equal(showsDraftNotice('en', 'machine-draft'), false);
  assert.equal(showsDraftNotice('de', 'machine-draft'), true);
  assert.equal(showsDraftNotice('ar', 'machine-draft'), true);
  assert.equal(showsDraftNotice('de', 'reviewed'), false);
});
