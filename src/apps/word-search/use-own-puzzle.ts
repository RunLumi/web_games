import { useCallback, useEffect, useRef, useState } from 'react';
import { platform } from '../../lib/game/platform';
import { useRoundClock } from '../../lib/game/use-round-clock';
import { hintFor, isSolved, noMarks, packMarks, unpackMarks } from './rules';
import type { Hint, Marks, Puzzle } from './rules';

const KEY = 'lumi.webgames.word-search.own.v1';
const MAX_TIME = 36_000_000;
const MAX_HINTS = 999;
type Round = { marks: Marks; hint: Hint | null; hints: number; isDone: boolean };

const isCount = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

const emptyRound: Round = { marks: noMarks(), hint: null, hints: 0, isDone: false };

/** What is stored of the last puzzle with own words, when it is this one. */
function readStored(puzzle: Puzzle, link: string): (Round & { time: number }) | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Record<string, unknown>;
    if (saved?.link !== link || typeof saved.marks !== 'string') return null;
    const marks = unpackMarks(puzzle, saved.marks.slice(0, 1_000));
    if (!marks || !isCount(saved.time, MAX_TIME) || !isCount(saved.hints, MAX_HINTS)) return null;
    return { marks, hint: null, hints: saved.hints, isDone: isSolved(puzzle, marks), time: saved.time };
  } catch {
    return null;
  }
}

/** One round of a puzzle with someone's own words. The last one goes on after a reload. */
export function useOwnPuzzle(puzzle: Puzzle, link: string) {
  // This never runs on the server: only a link or the form opens such a puzzle.
  const [stored] = useState(() => readStored(puzzle, link));
  const [round, setRound] = useState<Round>(stored ?? emptyRound);
  const [time, setTime] = useState(stored?.time ?? 0);
  const clock = useRoundClock();
  const now = useRef(round);
  const isPlaying = useRef(false);
  const readTime = () => Math.min(MAX_TIME, Math.round(clock.read()));

  const setPlaying = useCallback((playing: boolean) => {
    if (isPlaying.current === playing) return;
    isPlaying.current = playing;
    void (playing ? platform.gameplayStart() : platform.gameplayStop());
  }, []);

  function keep() {
    const { marks, hints } = now.current;
    try {
      const saved = { link, marks: packMarks(marks), time: readTime(), hints };
      window.localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {
      // The round then lasts only as long as this page.
    }
  }

  function show(changed: Round) {
    now.current = changed;
    setRound(changed);
  }

  useEffect(() => {
    if (stored) {
      clock.start(stored.time);
      if (stored.isDone) clock.stop();
      else setPlaying(true);
    }
    /** Another tab went on with the same puzzle: take over what it did. */
    const follow = (event: StorageEvent) => {
      const changed = event.key === KEY ? readStored(puzzle, link) : null;
      if (!changed) return;
      const { time: spent, ...theirs } = changed;
      clock.start(spent);
      if (theirs.isDone || !isPlaying.current) clock.stop();
      if (theirs.isDone) setPlaying(false);
      setTime(spent);
      show(theirs);
    };
    const leave = () => {
      if (isPlaying.current) keep();
    };
    const hide = () => {
      if (document.visibilityState === 'hidden') leave();
    };
    window.addEventListener('storage', follow);
    window.addEventListener('pagehide', leave);
    document.addEventListener('visibilitychange', hide);
    const timer = window.setInterval(() => setTime(readTime()), 500);
    return () => {
      leave();
      setPlaying(false);
      window.clearInterval(timer);
      window.removeEventListener('storage', follow);
      window.removeEventListener('pagehide', leave);
      document.removeEventListener('visibilitychange', hide);
    };
    // The component has the link as its key, so this runs once for each puzzle.
  }, []);

  function play(changed: Round) {
    if (!isPlaying.current) {
      clock.start(clock.read());
      setPlaying(true);
    }
    const isDone = isSolved(puzzle, changed.marks);
    if (isDone) {
      clock.stop();
      setPlaying(false);
      setTime(readTime());
    }
    show({ ...changed, isDone });
    keep();
  }

  return {
    ...round,
    time,
    readTime,
    readMarks: () => now.current.marks,
    mark(marks: Marks) {
      if (!now.current.isDone) play({ ...now.current, marks, hint: null });
    },
    takeHint() {
      const { isDone, hint, marks, hints } = now.current;
      if (isDone) return;
      if (hint) play({ ...now.current, marks: [...marks, hint], hint: null });
      else {
        const found = hintFor(puzzle, marks);
        play({ ...now.current, hint: found, hints: Math.min(MAX_HINTS, hints + 1) });
      }
    },
    /** Take all marks away, for the next player. */
    restart() {
      clock.start(0);
      clock.stop();
      setTime(0);
      setPlaying(false);
      show(emptyRound);
      keep();
    },
    skipTime(milliseconds: number) {
      clock.skip(milliseconds);
      setTime(readTime());
    },
  };
}
