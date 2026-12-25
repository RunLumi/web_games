import { useCallback, useEffect, useRef } from 'react';

/** A round's clock in hundredths of a second. It stands still while the page is hidden. */
export function useRoundClock() {
  const spent = useRef(0);
  const since = useRef<number | null>(null);
  const running = useRef(false);

  const read = useCallback(
    () => (spent.current + (since.current === null ? 0 : performance.now() - since.current)) / 10,
    [],
  );

  const stop = useCallback(() => {
    spent.current = read() * 10;
    since.current = null;
    running.current = false;
  }, [read]);

  /** Start from nothing, or go on from an earlier time. */
  const start = useCallback((from = 0) => {
    spent.current = from * 10;
    // Another tab can start it here while this page is hidden; it then waits to be seen.
    since.current = document.visibilityState === 'hidden' ? null : performance.now();
    running.current = true;
  }, []);

  /** For tests: let time pass at once. */
  const skip = useCallback((milliseconds: number) => {
    if (running.current) spent.current += milliseconds;
  }, []);

  useEffect(() => {
    const followPage = () => {
      if (!running.current) return;
      if (document.visibilityState === 'hidden') {
        spent.current = read() * 10;
        since.current = null;
      } else {
        since.current ??= performance.now();
      }
    };
    document.addEventListener('visibilitychange', followPage);
    return () => document.removeEventListener('visibilitychange', followPage);
  }, [read]);

  return { read, start, stop, skip };
}
