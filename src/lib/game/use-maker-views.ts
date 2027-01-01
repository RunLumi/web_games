import { useEffect, useState } from 'react';
import { DAILY_HASH } from './daily-status';

export type MakerView<Own> =
  { name: 'solo' } | { name: 'maker' } | { name: 'own'; own: Own; link: string };

/** Marks the form in the browser's history. */
const FORM = 'form';

/**
 * The three screens of a game in which people can make a puzzle: the ready ones, the form, and a
 * puzzle that someone made. Each has its own place in the history, so that Back leads to the one before.
 * Both functions must stay the same for as long as the page lives.
 */
export function useMakerViews<Own>(
  /** Read an untrusted link. */
  readOwn: (fragment: string) => Own | null,
  /** Whether a link was meant to open a puzzle here, but cannot. */
  isDamagedLink: (fragment: string) => boolean,
) {
  const [view, setView] = useState<MakerView<Own>>({ name: 'solo' });
  const [isDamaged, setIsDamaged] = useState(false);

  useEffect(() => {
    /** A link can also be pasted into a page that is open already, and Back leaves it again. */
    const follow = () => {
      const { hash } = window.location;
      const own = readOwn(hash);
      setIsDamaged(isDamagedLink(hash));
      if (own) setView({ name: 'own', own, link: hash });
      else if (window.history.state === FORM) setView({ name: 'maker' });
      // A skip link changes the address too, and must not close the form or the puzzle.
      else if (!hash || hash === DAILY_HASH || hash.includes('=')) setView({ name: 'solo' });
    };
    if (window.location.hash.includes('=')) follow();
    // Going back to the form changes no fragment.
    window.addEventListener('popstate', follow);
    window.addEventListener('hashchange', follow);
    return () => {
      window.removeEventListener('popstate', follow);
      window.removeEventListener('hashchange', follow);
    };
  }, []);

  function show(next: MakerView<Own>) {
    const address = next.name === 'own' ? next.link : window.location.pathname;
    window.history.pushState(next.name === 'maker' ? FORM : null, '', address);
    setIsDamaged(false);
    setView(next);
  }

  return {
    view,
    isDamaged,
    /** The player has gone on to another puzzle, so the message has done its work. */
    forgetDamage: () => setIsDamaged(false),
    openSolo: () => show({ name: 'solo' }),
    openMaker: () => show({ name: 'maker' }),
    openOwn(link: string) {
      const own = readOwn(link);
      if (own) show({ name: 'own', own, link });
    },
  };
}
