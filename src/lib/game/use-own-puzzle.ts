import { useCallback, useEffect, useRef, useState } from 'react';
import { platform } from './platform';
import { useRoundClock } from './use-round-clock';
import { MAX_COUNT as MAX_HINTS, MAX_TIME } from './solo-saves';
import type { SoloRules } from './use-solo-puzzle';

/** No stored board of someone's own is longer than this. */
const MAX_MARKS = 4_000;

/** What the hook needs to know about a puzzle. Keep it in one constant outside the component. */
export type OwnRules<Puzzle extends { kind: number; seed: number }, Marks, Hint> = Pick<
  SoloRules<Puzzle, Marks, Hint>,
  'storageKey' | 'start' | 'pack' | 'unpack' | 'isSolved' | 'hintFor' | 'applyHint'
>;
type OwnRound<Marks, Hint> = { marks: Marks; hint: Hint | null; hints: number; isDone: boolean };

const isCount = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

/** What is stored of the last puzzle that someone made, when it is this one. */
function readStored<Puzzle extends { kind: number; seed: number }, Marks, Hint>(
  rules: OwnRules<Puzzle, Marks, Hint>,
  puzzle: Puzzle,
  link: string,
): (OwnRound<Marks, Hint> & { time: number }) | null {
  try {
    const text = window.localStorage.getItem(rules.storageKey);
    const saved = JSON.parse(text ?? 'null') as Record<string, unknown>;
    if (saved?.link !== link || typeof saved.marks !== 'string') return null;
    const marks = rules.unpack(puzzle, saved.marks.slice(0, MAX_MARKS));
    if (!marks || !isCount(saved.time, MAX_TIME) || !isCount(saved.hints, MAX_HINTS)) return null;
    const isDone = rules.isSolved(puzzle, marks);
    return { marks, hint: null, hints: saved.hints, isDone, time: saved.time };
  } catch {
    return null;
  }
}

/** One round of a puzzle that someone made. The last one goes on after a reload. */
export function useOwnPuzzle<Puzzle extends { kind: number; seed: number }, Marks, Hint>(
  rules: OwnRules<Puzzle, Marks, Hint>,
  puzzle: Puzzle,
  link: string,
) {
  type Round = OwnRound<Marks, Hint>;
  const emptyRound = (): Round => ({ marks: rules.start(puzzle), hint: null, hints: 0, isDone: false });
  // This never runs on the server: only a link or the form opens such a puzzle.
  const [stored] = useState(() => readStored(rules, puzzle, link));
  const [round, setRound] = useState<Round>(() => stored ?? emptyRound());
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
      const saved = { link, marks: rules.pack(marks), time: readTime(), hints };
      window.localStorage.setItem(rules.storageKey, JSON.stringify(saved));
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
      const changed = event.key === rules.storageKey ? readStored(rules, puzzle, link) : null;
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
    const isDone = rules.isSolved(puzzle, changed.marks);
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
      if (hint) play({ ...now.current, marks: rules.applyHint(marks, hint), hint: null });
      else {
        const found = rules.hintFor(puzzle, marks);
        if (found) play({ ...now.current, hint: found, hints: Math.min(MAX_HINTS, hints + 1) });
      }
    },
    /** Take all marks away, for the next player. */
    restart() {
      clock.start(0);
      clock.stop();
      setTime(0);
      setPlaying(false);
      show(emptyRound());
      keep();
    },
    skipTime(milliseconds: number) {
      clock.skip(milliseconds);
      setTime(readTime());
    },
  };
}
