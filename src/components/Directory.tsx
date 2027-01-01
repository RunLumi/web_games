import { useEffect, useRef, useState } from 'react';
import {
  IconApps,
  IconArrowLeft,
  IconArrowRight,
  IconArrowsSort,
  IconCircleCheckFilled,
  IconBookmark,
  IconBook,
  IconCalendar,
  IconCards,
  IconChess,
  IconChevronDown,
  IconConfetti,
  IconDeviceGamepad2,
  IconLayoutGrid,
  IconLink,
  IconList,
  IconClock,
  IconPuzzle,
  IconSearch,
  IconTarget,
  IconUsers,
  IconX,
} from '@tabler/icons-react';
import { DAILY_HASH, type DailyStatus } from '../lib/game/daily-status';
import { useDailyStatus } from '../lib/game/use-daily-status';
import { gameNumberFormatter } from '../lib/i18n/format';
import type { ControlsUi, DirectoryUi } from '../lib/i18n/ui';
import {
  base,
  browse,
  catalogJsonPath,
  pageSize,
  searchCards,
  url,
  type Card,
  type CategoryId,
  type LocaleId,
} from '../lib/model';
import { useSaved } from '../lib/preferences';
import { Bookmark, SaveError } from './Save';

/** A game's own words for its finished daily puzzle and its run of days. */
export type DailyLabels = { done: string; streak: string };

type Props = {
  lang: LocaleId;
  items: Card[];
  page: number;
  pages: number;
  category?: CategoryId;
  categories: CategoryId[];
  count: number;
  ui: DirectoryUi;
  common: ControlsUi;
  categoryLabels: Record<CategoryId, string>;
  /** Only on the page with the daily puzzles, for the games whose progress can be read. */
  dailyLabels?: Record<string, DailyLabels>;
};

const icons: Record<CategoryId, typeof IconApps> = {
  logic: IconPuzzle,
  'two-player': IconUsers,
  'skill-tests': IconTarget,
  word: IconBook,
  party: IconConfetti,
  arcade: IconDeviceGamepad2,
  daily: IconCalendar,
  solitaire: IconCards,
  idle: IconClock,
  sorting: IconArrowsSort,
  board: IconChess,
  challenges: IconLink,
};

const layoutKey = 'lumi.webgames.list';

type DailyFootProps = {
  labels: DailyLabels;
  status: DailyStatus;
  format: (value: number) => string;
  /** Shown while there is nothing to tell. */
  fallback: string;
};

/** What a player has done with today's puzzle of one game. */
function DailyFoot({ labels, status: { isDone, streak }, format, fallback }: DailyFootProps) {
  if (!isDone && !streak) return <span>{fallback}</span>;
  return (
    <span className={isDone ? 'daily-state is-done' : 'daily-state'}>
      {isDone && (
        <span>
          <IconCircleCheckFilled size={16} aria-hidden />
          {labels.done}
        </span>
      )}
      {streak > 0 && (
        <span>
          {labels.streak}: {format(streak)}
        </span>
      )}
    </span>
  );
}

export default function Directory({
  lang,
  items,
  category,
  page,
  pages,
  categories,
  count,
  ui,
  common,
  categoryLabels,
  dailyLabels,
}: Props) {
  const [query, setQuery] = useState('');
  const [onlySaved, setOnlySaved] = useState(false);
  const [list, setList] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const search = useRef<HTMLInputElement>(null);
  const { saved, toggle, failed } = useSaved();
  const [index, setIndex] = useState<Card[] | null>(items.length === count ? items : null);
  const [error, setError] = useState(false);
  const filtering = !!query.trim() || onlySaved;
  const daily = useDailyStatus(dailyLabels, lang);
  const { format } = gameNumberFormatter(lang);
  const showsDaily = dailyLabels !== undefined && !filtering;
  const dailySlugs = Object.keys(dailyLabels ?? {});
  const dailyDone = dailySlugs.filter((slug) => daily[slug]?.isDone).length;

  useEffect(() => {
    const sync = () => {
      setOnlySaved(location.hash === '#saved');
      setQuery('');
      setLimit(pageSize);
    };
    sync();
    try {
      setList(localStorage.getItem(layoutKey) === '1');
    } catch {
      /* optional */
    }
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        document.activeElement !== search.current &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault();
        search.current?.focus();
      }
    }
    const savedLink = document.querySelector('[data-saved]');
    function showSaved() {
      setQuery('');
      setOnlySaved(true);
      setLimit(pageSize);
    }
    savedLink?.addEventListener('click', showSaved);
    window.addEventListener('hashchange', sync);
    window.addEventListener('keydown', shortcut);
    return () => {
      savedLink?.removeEventListener('click', showSaved);
      window.removeEventListener('hashchange', sync);
      window.removeEventListener('keydown', shortcut);
    };
  }, []);

  useEffect(() => {
    if (!filtering || index || error) return;
    const controller = new AbortController();
    fetch(catalogJsonPath(lang), { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(setIndex)
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [filtering, index, error, lang]);

  const results = filtering
    ? searchCards(
        onlySaved ? (index ?? []).filter((t) => saved.has(t.slug)) : (index ?? []),
        query,
        lang,
        categoryLabels,
      )
    : items;

  function view(next: boolean) {
    setList(next);
    try {
      if (next) localStorage.setItem(layoutKey, '1');
      else localStorage.removeItem(layoutKey);
    } catch {
      /* optional */
    }
  }

  return (
    <>
      <div className="search" role="search">
        <IconSearch size={23} aria-hidden />
        <input
          type="search"
          value={query}
          ref={search}
          autoComplete="off"
          maxLength={160}
          spellCheck={false}
          placeholder={ui.searchPlaceholder}
          aria-label={ui.searchLabel}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(pageSize);
          }}
        />
        {query ? (
          <button
            className="icon-btn"
            aria-label={ui.clearSearch}
            onClick={() => {
              setQuery('');
              search.current?.focus();
            }}
          >
            <IconX size={20} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </div>
      <div className="toolbar">
        <details className="mobile-categories">
          <summary>
            <IconApps size={18} aria-hidden />
            {category && !filtering ? categoryLabels[category] : ui.allGamesShort}
            <IconChevronDown size={18} aria-hidden />
          </summary>
          <nav aria-label={ui.categoriesAria}>
            {[undefined, ...categories].map((c) => (
              <a
                key={c || 'all'}
                href={url(lang, browse(c))}
                aria-current={!filtering && category === c ? 'page' : undefined}
              >
                {c ? categoryLabels[c] : ui.allGamesShort}
              </a>
            ))}
          </nav>
        </details>
        <nav className="categories" aria-label={ui.categoriesAria}>
          {[undefined, ...categories].map((c) => {
            const Icon = c ? icons[c] : IconApps;
            return (
              <a
                key={c || 'all'}
                href={url(lang, browse(c))}
                aria-current={!filtering && category === c ? 'page' : undefined}
              >
                <Icon size={18} aria-hidden />
                {c ? categoryLabels[c] : ui.allGamesShort}
              </a>
            );
          })}
        </nav>
        <div className="switch">
          <button aria-label={ui.gridView} aria-pressed={!list} onClick={() => view(false)}>
            <IconLayoutGrid size={20} />
          </button>
          <button aria-label={ui.listView} aria-pressed={list} onClick={() => view(true)}>
            <IconList size={21} />
          </button>
        </div>
      </div>
      {failed && <SaveError common={common} />}
      {filtering && (
        <div className="row result-head" role="status">
          <span className="actions">
            {onlySaved && <IconBookmark size={18} />}
            {onlySaved ? ui.savedGames : ui.searchResults}
            {index ? ' (' + results.length + ')' : '…'}
          </span>
          <a href={url(lang)}>{ui.showAll}</a>
        </div>
      )}
      {error && filtering && (
        <div className="empty" role="alert">
          {ui.indexError}{' '}
          <button className="btn" onClick={() => setError(false)}>
            {ui.retry}
          </button>
        </div>
      )}
      {index && !results.length && (
        <div className="empty">
          <h2>
            {onlySaved && !saved.size ? ui.noSavedTitle : filtering ? ui.noResultsTitle : ui.emptyTitle}
          </h2>
          <p>
            {onlySaved && !saved.size ? ui.noSavedBody : filtering ? ui.noResultsBody : ui.emptyBody}
          </p>
        </div>
      )}
      {showsDaily && (
        <div className="daily-progress">
          <p>
            {categoryLabels.daily}{' '}
            <strong dir="ltr">
              {format(dailyDone)} / {format(dailySlugs.length)}
            </strong>
          </p>
          <span aria-hidden="true">
            {dailySlugs.map((slug, index) => (
              <i key={slug} className={index < dailyDone ? 'is-done' : undefined} />
            ))}
          </span>
        </div>
      )}
      <ul className={list ? 'cards list' : 'cards'} aria-label={ui.gamesAria}>
        {results.slice(0, limit).map((t) => (
          <li key={t.slug} className="card">
            <a href={url(lang, t.slug) + (showsDaily ? DAILY_HASH : '')}>
              <span className="glyph">
                <img width="30" height="30" src={base + '/icons/' + t.icon + '.svg'} alt="" />
              </span>
              <div>
                <h2>{t.name}</h2>
                <p>{t.summary}</p>
              </div>
              <span className="card-foot">
                {showsDaily && dailyLabels[t.slug] && daily[t.slug] ? (
                  <DailyFoot
                    labels={dailyLabels[t.slug]}
                    status={daily[t.slug]}
                    format={format}
                    fallback={categoryLabels[t.category]}
                  />
                ) : (
                  <span>{categoryLabels[t.category]}</span>
                )}
                <IconArrowRight size={20} className="rtl-flip" aria-hidden />
              </span>
            </a>
            <Bookmark
              common={common}
              name={t.name}
              active={saved.has(t.slug)}
              onClick={() => toggle(t.slug)}
            />
          </li>
        ))}
      </ul>
      {filtering && limit < results.length && (
        <button className="btn more" onClick={() => setLimit(limit + pageSize)}>
          {ui.showMore}
        </button>
      )}
      {!filtering && pages > 1 && (
        <nav className="pager">
          {page > 1 && (
            <a className="btn" href={url(lang, browse(category, page - 1))} rel="prev">
              <IconArrowLeft size={18} className="rtl-flip" />
              {ui.prev}
            </a>
          )}
          <span>
            {page} / {pages}
          </span>
          {page < pages && (
            <a className="btn" href={url(lang, browse(category, page + 1))} rel="next">
              {ui.next}
              <IconArrowRight size={18} className="rtl-flip" />
            </a>
          )}
        </nav>
      )}
    </>
  );
}
