import {
  categoryIds,
  categoryList,
  getCategory,
  isCategoryId,
  type CategoryId,
  type SchemaApplicationCategory,
} from './categories.ts';
import {
  defaultLocale,
  getLocale,
  isAdsenseEligible,
  isLocaleId,
  isRtlLocale,
  localeIds,
  locales,
  type LocaleDefinition,
  type LocaleId,
  type LocaleTier,
} from './i18n/locales.ts';
import type { ControlsUi } from './i18n/ui.ts';

export {
  categoryIds,
  categoryList,
  defaultLocale,
  getCategory,
  getLocale,
  isAdsenseEligible,
  isCategoryId,
  isLocaleId,
  isRtlLocale,
  localeIds,
  locales,
};
export type { CategoryId, LocaleDefinition, LocaleId, LocaleTier, SchemaApplicationCategory };

export type Lang = LocaleId;
export type Group = CategoryId;
export const groupKeys = categoryIds;

export type FaqItem = {
  q: string;
  a: string;
};

export type GameLocaleCopy = {
  name: string;
  categoryName: string;
  h1?: string;
  title: string;
  summary: string;
  description: string;
  keywords: string;
  steps: string[];
  example: string;
  faqs: FaqItem[];
  ui: Record<string, string>;
};

type LegacyMeta = {
  kind?: undefined;
  published: boolean;
  category:
    | 'pdf'
    | 'images'
    | 'audio-video'
    | 'files'
    | 'text'
    | 'developer'
    | 'design'
    | 'calculators'
    | 'converters'
    | 'productivity'
    | 'security'
    | 'everyday';
  tags: string[];
  order: number;
  icon: string;
  schemaCategory?:
    | 'UtilitiesApplication'
    | 'MultimediaApplication'
    | 'DeveloperApplication'
    | 'DesignApplication'
    | 'FinanceApplication'
    | 'BusinessApplication'
    | 'SecurityApplication'
    | 'LifestyleApplication';
};

export type GameMeta = {
  kind: 'game';
  published: boolean;
  translationStatus: 'machine-draft' | 'reviewed';
  /** Set when a round needs one language, such as a word bank. Omit when anyone can play. */
  playableIn?: LocaleId[];
  /** Set when the game has a new puzzle every day: in every language, or only in these. */
  dailyIn?: 'all' | LocaleId[];
  category: CategoryId;
  tags: string[];
  order: number;
  icon: string;
  schemaCategory?: SchemaApplicationCategory;
};

export type Meta = GameMeta | LegacyMeta;

export function isGameMeta(meta: Meta): meta is GameMeta {
  return meta.kind === 'game';
}

/**
 * Games are not made in Vietnamese any more (owner, 31 December 2026). Every other language is
 * required. The games published before still have their Vietnamese pages.
 */
export const requiredGameLocaleIds: readonly LocaleId[] = localeIds.filter((locale) => locale !== 'vi');

export function hasFullLocaleCoverage(available: readonly LocaleId[]): boolean {
  const covered = new Set(available);
  return requiredGameLocaleIds.every((locale) => covered.has(locale));
}

export type Game = GameMeta & {
  slug: string;
  locales: Partial<Record<LocaleId, GameLocaleCopy>>;
  availableLocales: LocaleId[];
  /** Whether there is a daily puzzle in the language this entry was made for. */
  daily?: boolean;
};

export type Card = {
  slug: string;
  category: CategoryId;
  icon: string;
  name: string;
  summary: string;
  keywords: string;
  tags: string[];
  daily?: boolean;
};

/**
 * A link to another game, offered when a round ends. `daily` is the slug when the link opens today's
 * puzzle, or `all` for the page with every daily puzzle.
 */
export type NextGame = { href: string; name: string; daily?: string };

export type AppProps<
  Ui extends Record<string, string> = Record<string, string>,
  Common extends Record<string, string> = ControlsUi,
> = {
  lang: LocaleId;
  ui: Ui;
  common: Common;
  next?: NextGame[];
};

export type DirectorySection<T = Game> = {
  path: string;
  category?: CategoryId;
  page: number;
  pages: number;
  total: number;
  items: T[];
};

/** Large enough that no game has to wait on a second page that few people open. */
export const pageSize = 48;
export const origin = 'https://runlumi.app';
export const base = '/webgames';

export const reservedSlugs: ReadonlySet<string> = new Set([
  ...localeIds,
  'category',
  'page',
  'sitemaps',
  'og',
  'icons',
  'brand',
  '404',
  'index',
]);

export const url = (lang: LocaleId, path = ''): string => {
  const prefix = getLocale(lang).urlPrefix;
  return base + (prefix ? '/' + prefix : '') + (path ? '/' + path : '');
};

export const routeParam = (lang: LocaleId, path = ''): string | undefined =>
  url(lang, path).slice(base.length + 1) || undefined;

export const browse = (category?: CategoryId, page = 1): string =>
  [category && 'category/' + category, page > 1 && 'page/' + page].filter(Boolean).join('/');

/** Site copy often ends in "| Lumi" already; the full brand replaces it instead of following it. */
export const pageTitle = (title: string, suffix = ''): string =>
  title.replace(/ \| Lumi$/, '') + suffix + ' | Lumi Web Games';

/** English is the original text, so only other languages can be unreviewed translations. */
export const showsDraftNotice = (lang: LocaleId, status: GameMeta['translationStatus']): boolean =>
  lang !== defaultLocale && status === 'machine-draft';

export const abs = (path: string): string => new URL(path, origin).href;

export function ogImageKey(path = ''): string {
  if (!path || path.startsWith('page/')) return 'index';
  if (path.startsWith('category/')) {
    const [, category] = path.split('/');
    return 'category-' + category;
  }
  return path.replaceAll('/', '-');
}

/**
 * Languages whose link previews are drawn in the language itself. The other scripts need letter shaping
 * or right-to-left layout, which the preview builder cannot do, so they keep the English picture.
 * Tier 4 keeps it too, so that new languages and games do not multiply the files without bound.
 */
export const hasOwnOgImage = (lang: LocaleId): boolean => {
  const { id, tier, script } = getLocale(lang);
  return id !== defaultLocale && tier < 4 && ['latin', 'cyrillic', 'cjk'].includes(script);
};

export const ogImagePath = (path = '', lang: LocaleId = defaultLocale): string =>
  `${base}/og/${hasOwnOgImage(lang) ? lang + '/' : ''}${ogImageKey(path)}.png`;
export const localeSitemapPath = (lang: LocaleId): string => `${base}/sitemaps/${lang}.xml`;
export const catalogJsonPath = (lang: LocaleId): string => `${base}/catalog-${lang}.json`;

export const isDailyIn = ({ dailyIn }: Pick<GameMeta, 'dailyIn'>, lang: LocaleId): boolean =>
  dailyIn === 'all' || Boolean(dailyIn?.includes(lang));

/** The daily category lists every game with a daily puzzle, which also stays in its own category. */
export const isInCategory = (
  game: { category: CategoryId; daily?: boolean },
  category: CategoryId,
): boolean =>
  category === 'daily' ? (game.daily ?? game.category === 'daily') : game.category === category;

export function directories<T extends { category: CategoryId; daily?: boolean }>(
  games: T[],
): DirectorySection<T>[] {
  return [undefined, ...categoryIds].flatMap((category) => {
    const members = category ? games.filter((game) => isInCategory(game, category)) : games;
    if (category && !members.length) return [];
    const pages = Math.max(1, Math.ceil(members.length / pageSize));
    return Array.from({ length: pages }, (_, i) => ({
      path: browse(category, i + 1),
      category,
      page: i + 1,
      pages,
      total: members.length,
      items: members.slice(i * pageSize, (i + 1) * pageSize),
    }));
  });
}

/** Most links to other games shown on one game page. */
export const relatedLimit = 6;

/** Most links to other games offered inside a game when a round ends. */
export const nextLimit = 2;

/**
 * Ranks other games by category match and shared tags. Games that share nothing
 * come last and only fill free slots, so no game page is a dead end.
 */
export function relatedGames<
  T extends { slug: string; category: CategoryId; tags: string[]; order: number },
>(game: T, all: readonly T[], limit = relatedLimit): T[] {
  const tagSet = new Set(game.tags);
  return all
    .filter((candidate) => candidate.slug !== game.slug)
    .map((candidate) => {
      let score = candidate.category === game.category ? 3 : 0;
      for (const tag of candidate.tags) {
        if (tagSet.has(tag)) score += 2;
      }
      return { candidate, score };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.candidate.order - b.candidate.order ||
        a.candidate.slug.localeCompare(b.candidate.slug),
    )
    .slice(0, limit)
    .map(({ candidate }) => candidate);
}

/** The related games a reader of this locale can actually play, for the end of a round. */
export function nextGames<T extends { playableIn?: LocaleId[] }>(
  related: readonly T[],
  lang: LocaleId,
  limit = nextLimit,
): T[] {
  return related.filter(({ playableIn }) => !playableIn || playableIn.includes(lang)).slice(0, limit);
}

const noSpaceScriptPattern =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

export function normalizeSearchText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/ł/g, 'l')
    .replace(/ß/g, 'ss')
    .replace(/ı/g, 'i')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function searchCards(
  cards: Card[],
  query: string,
  lang: LocaleId,
  categoryLabels?: Partial<Record<CategoryId, string>>,
): Card[] {
  const phrase = normalizeSearchText(query);
  if (!phrase) return cards;

  const locale = getLocale(lang);
  const useSubstringMode = Boolean(locale.noWordSpaces) || noSpaceScriptPattern.test(phrase);
  const compactPhrase = phrase.replaceAll(' ', '');

  const words = phrase.split(' ');
  const last = words.pop()!;
  const results: { card: Card; rank: number }[] = [];

  for (const card of cards) {
    const name = normalizeSearchText(card.name);
    const categoryLabel = categoryLabels?.[card.category] ?? card.category;
    const terms = normalizeSearchText(
      [name, card.slug, card.keywords, card.tags.join(' '), card.summary, categoryLabel].join(' '),
    );

    if (useSubstringMode) {
      const compactName = name.replaceAll(' ', '');
      const compactTerms = terms.replaceAll(' ', '');
      if (!compactTerms.includes(compactPhrase)) continue;
      const rank =
        compactName === compactPhrase
          ? 0
          : compactName.startsWith(compactPhrase)
            ? 1
            : compactName.includes(compactPhrase)
              ? 2
              : 3;
      results.push({ card, rank });
      continue;
    }

    // Match completed short words exactly ("phu de" must not match "phút đếm").
    // Keep prefix search for the word being typed and longer stems like "compress".
    const tokens = terms.split(' ');
    if (!tokens.some((t) => t.startsWith(last))) continue;
    if (
      !words.every((word) =>
        word.length <= 3 ? tokens.includes(word) : tokens.some((t) => t.startsWith(word)),
      )
    ) {
      continue;
    }

    const rank =
      name === phrase
        ? 0
        : name.startsWith(phrase)
          ? 1
          : name.includes(' ' + phrase)
            ? 2
            : terms.includes(phrase)
              ? 3
              : 4;
    results.push({ card, rank });
  }

  return results.sort((a, b) => a.rank - b.rank).map((result) => result.card);
}
