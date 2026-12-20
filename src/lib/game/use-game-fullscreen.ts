import { useCallback, useEffect, useRef, useState } from 'react';

/** Native Fullscreen API with a CSS viewport fallback for browsers that deny it. */
export function useGameFullscreen() {
  const ref = useRef<HTMLElement | null>(null);
  const [active, setActive] = useState(false);
  const [native, setNative] = useState(false);

  useEffect(() => {
    const sync = () => {
      const isNative = document.fullscreenElement === ref.current;
      setNative(isNative);
      setActive(isNative);
    };
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (document.fullscreenElement === ref.current) {
        void document.exitFullscreen().catch(() => {
          setActive(false);
          setNative(false);
        });
      } else {
        setActive(false);
        setNative(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);

  const toggle = useCallback(async () => {
    if (!ref.current) return;
    if (document.fullscreenElement === ref.current) {
      try {
        await document.exitFullscreen();
      } catch {
        setActive(false);
        setNative(false);
      }
      return;
    }
    if (active) {
      setActive(false);
      setNative(false);
      return;
    }
    if (ref.current.requestFullscreen) {
      try {
        await ref.current.requestFullscreen({ navigationUI: 'hide' });
        return;
      } catch {
        // Use the CSS viewport fallback when the browser denies native fullscreen.
      }
    }
    setActive(true);
    setNative(false);
  }, [active]);

  return { ref, active, fallback: active && !native, toggle };
}
