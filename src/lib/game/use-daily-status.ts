import { useEffect, useState } from 'react';
import type { LocaleId } from '../model';
import { readDailyStatus, type DailyStatus } from './daily-status';
import { dayNumber } from './days';

/** How long a page left open can show yesterday after midnight. */
const REFRESH_MS = 60_000;

/**
 * How far the player is with today's puzzle of each game, by slug. It is empty in the prerendered
 * page, which does not know the player, and follows other tabs, midnight and the Back button.
 */
export function useDailyStatus(
  games: Readonly<Record<string, unknown>> | undefined,
  lang: LocaleId,
): Readonly<Record<string, DailyStatus>> {
  const [status, setStatus] = useState<Readonly<Record<string, DailyStatus>>>({});
  useEffect(() => {
    if (!games) return;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      const today = dayNumber(new Date());
      setStatus(
        Object.fromEntries(Object.keys(games).map((slug) => [slug, readDailyStatus(slug, lang, today)])),
      );
    };
    refresh();
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener('storage', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [games, lang]);
  return status;
}
