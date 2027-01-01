import { useEffect, useId, useMemo, useRef, type MouseEvent } from 'react';
import { IconArrowRight } from '@tabler/icons-react';
import type { LocaleId, NextGame } from '../model';
import { pickNextGames, readDailyStatus } from './daily-status';
import { dayNumber } from './days';

/** Fast games end while the player is still tapping; those taps must not leave the page. */
const settleMs = 700;

const noGames: NextGame[] = [];

type NextGamesProps = {
  label: string;
  games?: NextGame[];
  /** Both only in games with a daily puzzle: the finished round was today's. */
  lang?: LocaleId;
  isDaily?: boolean;
};

/** Links to other games, for the moment a round ends. Render it last in the finished view. */
export function NextGames({ label, games = noGames, lang = 'en', isDaily = false }: NextGamesProps) {
  const labelId = useId();
  const shownAt = useRef(Infinity);
  // Not read on every render, so that no link moves under the finger. A finished daily puzzle can
  // follow another finished one without a pause, and then it is read again.
  const done = useMemo(() => {
    const today = dayNumber(new Date());
    const daily = games.flatMap((game) => (isDaily && game.daily ? [game.daily] : []));
    return new Set(daily.filter((slug) => readDailyStatus(slug, lang, today).isDone));
  }, [games, lang, isDaily]);
  const offered = pickNextGames(games, isDaily, (slug) => done.has(slug));

  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  if (!offered.length) return null;

  function ignoreStrayTap(event: MouseEvent) {
    if (performance.now() - shownAt.current < settleMs) event.preventDefault();
  }

  return (
    <nav className="next-games" aria-labelledby={labelId}>
      <p id={labelId}>{label}</p>
      {offered.map(({ href, name }) => (
        <a key={href} href={href} onClick={ignoreStrayTap}>
          <span>{name}</span>
          <IconArrowRight size={18} className="rtl-flip" aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}
