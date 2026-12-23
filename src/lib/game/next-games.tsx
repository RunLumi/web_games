import { useEffect, useId, useRef, type MouseEvent } from 'react';
import { IconArrowRight } from '@tabler/icons-react';
import type { NextGame } from '../model';

/** Fast games end while the player is still tapping; those taps must not leave the page. */
const settleMs = 700;

type NextGamesProps = { label: string; games?: NextGame[] };

/** Links to other games, for the moment a round ends. Render it last in the finished view. */
export function NextGames({ label, games = [] }: NextGamesProps) {
  const labelId = useId();
  const shownAt = useRef(Infinity);

  useEffect(() => {
    shownAt.current = performance.now();
  }, []);

  if (!games.length) return null;

  function ignoreStrayTap(event: MouseEvent) {
    if (performance.now() - shownAt.current < settleMs) event.preventDefault();
  }

  return (
    <nav className="next-games" aria-labelledby={labelId}>
      <p id={labelId}>{label}</p>
      {games.map(({ href, name }) => (
        <a key={href} href={href} onClick={ignoreStrayTap}>
          <span>{name}</span>
          <IconArrowRight size={18} className="rtl-flip" aria-hidden="true" />
        </a>
      ))}
    </nav>
  );
}
