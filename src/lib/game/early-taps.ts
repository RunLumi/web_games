import { useEffect, useState } from 'react';

type EarlyTap = { button: HTMLButtonElement; label: string };

declare global {
  interface Window {
    __lumiEarlyTaps?: EarlyTap[];
  }
}

/**
 * Runs in the page before the game's scripts arrive. It only remembers which buttons were tapped
 * while the game is still static HTML; it blocks nothing and sends nothing. A repeated tap on one
 * button counts once, because players tap again when nothing happens.
 *
 * - `data-early-tap="repeat"`: every tap counts, as on a plus or minus button.
 * - `data-early-tap="ignore"`: never played late. Use it where the prerendered content is not
 *   final, where typed text may be missing, and for sharing, which needs a fresh tap.
 */
export const earlyTapScript = `(() => {
  const taps = (window.__lumiEarlyTaps = []);
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('.workbench astro-island[ssr] button');
    if (!button || button.closest('[data-early-tap="ignore"]')) return;
    const repeats = button.closest('[data-early-tap="repeat"]');
    if (!repeats && taps.some((tap) => tap.button === button)) return;
    taps.push({ button, label: button.getAttribute('aria-label') ?? button.textContent });
  }, true);
})();`;

function labelOf(button: HTMLButtonElement) {
  return button.getAttribute('aria-label') ?? button.textContent;
}

/** Play the taps a visitor made before the game could respond. */
export function useEarlyTaps() {
  const [started, setStarted] = useState(false);

  // This commits together with state set by the game's own mount effects, such as a linked
  // challenge, so the taps below reach the game the player will actually see.
  useEffect(() => setStarted(true), []);

  useEffect(() => {
    if (!started) return;
    const taps = window.__lumiEarlyTaps ?? [];
    let timer: number | undefined;
    const playNext = () => {
      const tap = taps.shift();
      if (!tap) {
        delete window.__lumiEarlyTaps;
        return;
      }
      const { button, label } = tap;
      // Skip a button that is gone or now means something else. A disabled one ignores click().
      if (button.isConnected && labelOf(button) === label) button.click();
      // One tap per task: each move must be rendered before the next one is applied.
      timer = window.setTimeout(playNext, 0);
    };
    timer = window.setTimeout(playNext, 0);
    return () => window.clearTimeout(timer);
  }, [started]);
}
