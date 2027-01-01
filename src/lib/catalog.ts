import { hasSiteLocale } from './i18n/ui.ts';
import {
  categoryIds,
  defaultLocale,
  directories,
  hasFullLocaleCoverage,
  isCategoryId,
  isDailyIn,
  isGameMeta,
  isInCategory,
  isLocaleId,
  localeIds,
  requiredGameLocaleIds,
  reservedSlugs,
  type GameLocaleCopy,
  type Card,
  type DirectorySection,
  type GameMeta,
  type LocaleId,
  type Meta,
  type Game,
} from './model.ts';

const manifests = import.meta.glob<Meta>('../apps/*/meta.ts', {
  eager: true,
  import: 'default',
});

const localeFiles = import.meta.glob<GameLocaleCopy>('../apps/*/locales/*.json', {
  eager: true,
  import: 'default',
});

const localesBySlug = new Map<string, Partial<Record<LocaleId, GameLocaleCopy>>>();

for (const [file, copy] of Object.entries(localeFiles)) {
  const parts = file.split('/');
  const slug = parts.at(-3);
  const langFile = parts.at(-1)?.replace(/\.json$/, '') ?? '';
  if (!slug || !isLocaleId(langFile)) {
    throw new Error(`Invalid game locale file path: ${file}`);
  }
  const bucket = localesBySlug.get(slug) ?? {};
  bucket[langFile] = copy;
  localesBySlug.set(slug, bucket);
}

function assertCompleteCopy(
  slug: string,
  lang: LocaleId,
  copy: GameLocaleCopy,
  referenceUiKeys?: string[],
) {
  const requiredStrings: [string, string | undefined][] = [
    ['name', copy.name],
    ['categoryName', copy.categoryName],
    ['title', copy.title],
    ['summary', copy.summary],
    ['description', copy.description],
    ['keywords', copy.keywords],
    ['example', copy.example],
  ];
  for (const [field, value] of requiredStrings) {
    if (!value || !value.trim() || value.includes('TODO')) {
      throw new Error(`Incomplete "${field}" copy for ${slug} in ${lang}`);
    }
  }
  if (!Array.isArray(copy.steps) || copy.steps.length === 0) {
    throw new Error(`Missing steps for ${slug} in ${lang}`);
  }
  for (const step of copy.steps) {
    if (!step.trim() || step.includes('TODO')) {
      throw new Error(`Incomplete step for ${slug} in ${lang}`);
    }
  }
  if (!Array.isArray(copy.faqs) || copy.faqs.length === 0) {
    throw new Error(`Missing FAQs for ${slug} in ${lang}`);
  }
  for (const faq of copy.faqs) {
    if (!faq.q?.trim() || !faq.a?.trim() || faq.q.includes('TODO') || faq.a.includes('TODO')) {
      throw new Error(`Incomplete FAQ for ${slug} in ${lang}`);
    }
  }
  if (!copy.ui || typeof copy.ui !== 'object') {
    throw new Error(`Missing ui dictionary for ${slug} in ${lang}`);
  }
  for (const [key, value] of Object.entries(copy.ui)) {
    if (typeof value !== 'string' || !value.trim() || value.includes('TODO')) {
      throw new Error(`Incomplete ui.${key} for ${slug} in ${lang}`);
    }
  }
  if (referenceUiKeys) {
    for (const key of referenceUiKeys) {
      if (!(key in copy.ui)) {
        throw new Error(`Missing ui.${key} for ${slug} in ${lang}`);
      }
    }
  }
}

const gameManifests = Object.entries(manifests).filter(
  (entry): entry is [string, GameMeta] =>
    isGameMeta(entry[1]) && (entry[1].published || import.meta.env.DEV),
);

export const games: Game[] = gameManifests
  .map(([file, meta]) => {
    const slug = file.split('/').at(-2)!;
    const gameLocales = localesBySlug.get(slug) ?? {};
    const availableLocales = localeIds.filter((id) => Boolean(gameLocales[id])) as LocaleId[];
    return {
      ...meta,
      slug,
      locales: gameLocales,
      availableLocales,
    };
  })
  .sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));

for (const game of games) {
  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(game.slug) ||
    reservedSlugs.has(game.slug) ||
    !isCategoryId(game.category) ||
    !Array.isArray(game.tags) ||
    game.tags.some((t) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(t)) ||
    !/^[a-z0-9-]+$/.test(game.icon)
  ) {
    throw new Error('Invalid manifest for ' + game.slug);
  }
  const enCopy = game.locales[defaultLocale];
  if (!enCopy) {
    throw new Error(`Missing canonical English locale (locales/en.json) for ${game.slug}`);
  }
  if (!game.published) continue;

  if (!['machine-draft', 'reviewed'].includes(game.translationStatus)) {
    throw new Error(`Published game ${game.slug} needs a translationStatus value.`);
  }
  if (!hasFullLocaleCoverage(game.availableLocales)) {
    const missing = requiredGameLocaleIds.filter((locale) => !game.availableLocales.includes(locale));
    throw new Error(`Published game ${game.slug} is missing locale copy: ${missing.join(', ')}`);
  }

  assertCompleteCopy(game.slug, defaultLocale, enCopy);
  const enUiKeys = Object.keys(enCopy.ui);

  for (const lang of game.availableLocales) {
    if (lang === defaultLocale) continue;
    assertCompleteCopy(game.slug, lang, game.locales[lang]!, enUiKeys);
  }
}

/**
 * Locales that have BOTH installed site UI/category packs AND at least one
 * published translated game. Before the first game, installed site locales
 * emit only the empty directory page and its matching sitemap.
 */
export const activeLocales: readonly LocaleId[] = localeIds.filter(
  (lang) => hasSiteLocale(lang) || games.some((game) => Boolean(game.locales[lang])),
) as LocaleId[];

const gamesByLocale = new Map<LocaleId, Game[]>();
const sectionsByLocale = new Map<LocaleId, DirectorySection<Game>[]>();
const pathLocaleMap = new Map<string, LocaleId[]>();

function registerPathLocale(path: string, lang: LocaleId) {
  const existing = pathLocaleMap.get(path) ?? [];
  existing.push(lang);
  pathLocaleMap.set(path, existing);
}

for (const lang of activeLocales) {
  const localizedGames = games
    .filter((t) => Boolean(t.locales[lang]))
    .map((t) => ({ ...t, daily: isDailyIn(t, lang) }));
  const localizedSections = hasSiteLocale(lang)
    ? directories(localizedGames)
    : directories(localizedGames).filter((section) => !section.category);
  gamesByLocale.set(lang, localizedGames);
  sectionsByLocale.set(lang, localizedSections);

  for (const section of localizedSections) {
    registerPathLocale(section.path, lang);
  }
  for (const game of localizedGames) {
    registerPathLocale(game.slug, lang);
  }
}

export function gamesForLocale(lang: LocaleId): Game[] {
  return gamesByLocale.get(lang) ?? [];
}

export function sectionsForLocale(lang: LocaleId): DirectorySection<Game>[] {
  return sectionsByLocale.get(lang) ?? [];
}

export function categoriesForLocale(lang: LocaleId) {
  const localized = gamesForLocale(lang);
  return categoryIds.filter((c) => localized.some((t) => isInCategory(t, c)));
}

export function localesForPath(path: string): LocaleId[] {
  return pathLocaleMap.get(path) ?? [defaultLocale];
}

export function getGameCopy(game: Game, lang: LocaleId): GameLocaleCopy {
  const copy = game.locales[lang];
  if (!copy) throw new Error(`Missing locale ${lang} for game ${game.slug}`);
  return copy;
}

export function card(game: Game, lang: LocaleId): Card {
  const copy = getGameCopy(game, lang);
  return {
    slug: game.slug,
    category: game.category,
    icon: game.icon,
    name: copy.name,
    summary: copy.summary,
    keywords: copy.keywords,
    tags: game.tags,
    daily: isDailyIn(game, lang),
  };
}

export function pathsForLocale(lang: LocaleId): string[] {
  return [...sectionsForLocale(lang).map((s) => s.path), ...gamesForLocale(lang).map((t) => t.slug)];
}
