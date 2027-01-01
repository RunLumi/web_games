import { useCallback, useEffect, useRef, useState } from 'react';
import { DAILY_HASH } from './daily-status';
import { currentStreak, dayNumber, solvedOn } from './days';
import { platform } from './platform';
import {
  challengeFragment,
  emptySaves,
  MAX_COUNT,
  MAX_TIME,
  parseSaves,
  readChallenge,
  saveTime,
  withDaily,
  withFree,
  withoutFree,
  type DailyBoard,
  type FreeBoard,
  type Rival,
  type SoloSaves,
} from './solo-saves';
import { useRoundClock } from './use-round-clock';

/** What the hook needs to know about a puzzle. Keep it in one constant outside the component. */
export type SoloRules<Puzzle extends { kind: number; seed: number }, Marks, Hint> = {
  storageKey: string;
  /** The start of a link's fragment, such as `#h=`. */
  linkPrefix: string;
  kindCount: number;
  /** Every first visit starts with this puzzle, which is also in the prerendered page. */
  first: { kind: number; seed: number };
  dailyOf(day: number): { kind: number; seed: number };
  create(kind: number, seed: number): Puzzle;
  start(puzzle: Puzzle): Marks;
  pack(marks: Marks): string;
  /** The stored marks, or null when they do not fit this puzzle. */
  unpack(puzzle: Puzzle, text: string): Marks | null;
  isSolved(puzzle: Puzzle, marks: Marks): boolean;
  hintFor(puzzle: Puzzle, marks: Marks): Hint | null;
  applyHint(marks: Marks, hint: Hint): Marks;
  /** Only for games where fewer turns win: the best result and links then count these, not the time. */
  turnsOf?(marks: Marks): number;
  /** False when results of different puzzles cannot be compared. Then no best one is stored. */
  hasBest?: boolean;
};

export type SoloGame<Puzzle, Marks, Hint> = {
  puzzle: Puzzle;
  marks: Marks;
  /** Earlier marks, the latest last, for Undo. */
  past: readonly Marks[];
  hint: Hint | null;
  hints: number;
  isDone: boolean;
  /** The day of a daily puzzle, else null. */
  day: number | null;
  /** The friend who sent the puzzle. */
  rival: Rival | null;
  isNewBest: boolean;
};

const CLOCK_STEP_MS = 500;
const MAX_UNDO = 300;
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/**
 * A puzzle for one player: a daily one with a run of days, one unfinished puzzle of each kind, a
 * friend's puzzle by link with a time to beat, hints, Undo, and other tabs with the same puzzle.
 */
export function useSoloPuzzle<Puzzle extends { kind: number; seed: number }, Marks, Hint>(
  rules: SoloRules<Puzzle, Marks, Hint>,
) {
  type Game = SoloGame<Puzzle, Marks, Hint>;
  const [saved, setSaved] = useState<SoloSaves>(emptySaves);
  const [game, setGame] = useState<Game>(() =>
    newGame(rules.create(rules.first.kind, rules.first.seed)),
  );
  const [isReady, setIsReady] = useState(false);
  const [time, setTime] = useState(0);
  const clock = useRoundClock();
  const gameRef = useRef(game);
  const savedRef = useRef(saved);
  const openedLink = useRef('');
  const isPlaying = useRef(false);

  function newGame(puzzle: Puzzle, more: Partial<Game> = {}): Game {
    return {
      puzzle,
      marks: rules.start(puzzle),
      past: [],
      hint: null,
      hints: 0,
      isDone: false,
      day: null,
      rival: null,
      isNewBest: false,
      ...more,
    };
  }

  /** What is stored now, which another tab may have changed, or `known` when nothing can be read. */
  function readSaved(known: SoloSaves): SoloSaves {
    try {
      const text = window.localStorage.getItem(rules.storageKey);
      return text === null ? known : parseSaves(text, rules.kindCount);
    } catch {
      return known;
    }
  }

  // Taps can come faster than the screen is drawn, so they are played on the refs.
  const show = useCallback((changed: Game) => {
    gameRef.current = changed;
    setGame(changed);
  }, []);
  const keep = useCallback((changed: SoloSaves) => {
    savedRef.current = changed;
    setSaved(changed);
    try {
      window.localStorage.setItem(rules.storageKey, JSON.stringify(changed));
    } catch {
      // Times and the streak then last only as long as this page.
    }
  }, []);

  /** Tell the host about each start and each stop once. */
  const setPlaying = useCallback((playing: boolean) => {
    if (isPlaying.current === playing) return;
    isPlaying.current = playing;
    void (playing ? platform.gameplayStart() : platform.gameplayStop());
  }, []);

  const readTime = () => Math.min(MAX_TIME, Math.round(clock.read()));

  /** Put the puzzle on the screen into the saved state, so that it can be finished later. */
  function storeGame(kept: SoloSaves, now: Game, spent: number): SoloSaves {
    const { puzzle, day, hints, rival, isDone: done } = now;
    const marks = rules.pack(now.marks);
    if (day !== null) {
      return withDaily(kept, { day, marks, time: spent, hints, done }, dayNumber(new Date()));
    }
    const { kind, seed } = puzzle;
    if (done) return withoutFree(kept, { kind, seed, rival });
    return withFree(kept, { kind, seed, marks, time: spent, hints, rival });
  }

  /** The stored state of the puzzle on the screen, which another tab may have changed. */
  function storedGame(kept: SoloSaves, { puzzle, day, rival }: Game): DailyBoard | FreeBoard | null {
    if (day !== null) return kept.daily?.day === day ? kept.daily : null;
    const board = rival ? kept.linked : kept.free[puzzle.kind];
    return board?.kind === puzzle.kind && board.seed === puzzle.seed ? board : null;
  }

  /** Thinking time counts too, also when the page closes before the next tap. */
  function keepTime() {
    const now = gameRef.current;
    if (now.isDone || !isPlaying.current) return;
    keep(storeGame(readSaved(savedRef.current), now, readTime()));
  }

  function open(made: Game, spent = 0) {
    keepTime();
    // A puzzle that was begun goes on at once, so a reload buys no time to think.
    const isGoingOn = spent > 0 && !made.isDone;
    clock.start(spent);
    if (!isGoingOn) clock.stop();
    setTime(spent);
    setPlaying(isGoingOn);
    show(made);
  }

  /** Go on with an unfinished puzzle, if it is really there. */
  function resume(board: FreeBoard | null | undefined, friend?: Rival): boolean {
    if (!board) return false;
    const puzzle = rules.create(board.kind, board.seed);
    const marks = rules.unpack(puzzle, board.marks);
    if (!marks || rules.isSolved(puzzle, marks)) return false;
    open(newGame(puzzle, { marks, hints: board.hints, rival: friend ?? board.rival }), board.time);
    return true;
  }

  /** The player's own puzzle of this kind, or a new one when none is unfinished. */
  function openOwn(kind: number) {
    // What is on the screen is stored first: it may be the one to go on with.
    keepTime();
    // Storing it once more would make it the last one played.
    setPlaying(false);
    const kept = readSaved(savedRef.current);
    keep({ ...kept, kind, last: 'free' });
    if (!resume(kept.free[kind])) open(newGame(rules.create(kind, randomSeed())));
  }

  function showDaily(friend: Rival | null = null) {
    // Today's puzzle may be on the screen already, with time that is not stored yet.
    keepTime();
    const today = dayNumber(new Date());
    const { kind, seed } = rules.dailyOf(today);
    const created = newGame(rules.create(kind, seed), { day: today, rival: friend });
    const { daily } = readSaved(savedRef.current);
    const marks = daily?.day === today ? rules.unpack(created.puzzle, daily.marks) : null;
    if (!daily || !marks) {
      open(created);
      return;
    }
    const isDone = rules.isSolved(created.puzzle, marks);
    open({ ...created, marks, hints: daily.hints, isDone }, daily.time);
  }

  /** After this a reload does not bring the friend's puzzle back. */
  function leaveLink() {
    openedLink.current = '';
    if (!window.location.hash) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }

  useEffect(() => {
    void platform.gameReady();
    const kept = readSaved(emptySaves);
    savedRef.current = kept;
    setSaved(kept);
    const openLink = () => {
      const { hash } = window.location;
      if (!hash && openedLink.current) {
        // The Back button has left the friend's puzzle.
        openedLink.current = '';
        openOwn(savedRef.current.kind);
        return true;
      }
      if (hash === DAILY_HASH) {
        if (openedLink.current === hash) return false;
        openedLink.current = hash;
        showDaily();
        return true;
      }
      const linked = readChallenge(rules.linkPrefix, hash, rules.kindCount, rules.turnsOf !== undefined);
      // A skip link and the Back button can repeat the same fragment; keep the game.
      if (!linked || hash === openedLink.current) return false;
      openedLink.current = hash;
      const { kind, seed, ...friend } = linked;
      const today = rules.dailyOf(dayNumber(new Date()));
      if (today.seed === seed && today.kind === kind) showDaily(friend);
      else {
        // The friend's puzzle on the screen may have changed since it was stored.
        keepTime();
        const { linked: old } = readSaved(savedRef.current);
        const isOld = old?.kind === kind && old.seed === seed;
        if (!isOld || !resume(old, friend)) {
          open(newGame(rules.create(kind, seed), { rival: friend }));
        }
      }
      return true;
    };
    if (!openLink() && kept !== emptySaves) {
      // What was left in the middle comes back by itself.
      const isDailyOpen = kept.daily?.day === dayNumber(new Date()) && !kept.daily.done;
      if (kept.last === 'daily' && isDailyOpen) showDaily();
      else if (kept.last !== 'linked' || !resume(kept.linked)) openOwn(kept.kind);
    }
    setIsReady(true);
    /** Another tab went on with the same puzzle: take over what it did. */
    const follow = (event: StorageEvent) => {
      const now = gameRef.current;
      if (event.key !== rules.storageKey || now.isDone) return;
      const changed = readSaved(savedRef.current);
      const wasStored = storedGame(savedRef.current, now) !== null;
      savedRef.current = changed;
      setSaved(changed);
      const board = storedGame(changed, now);
      const marks = board ? rules.unpack(now.puzzle, board.marks) : null;
      if (!board || !marks) {
        // Finished or given up over there: this tab stores nothing more until it is played again.
        if (wasStored) {
          clock.stop();
          setPlaying(false);
        }
        return;
      }
      const isDone = rules.isSolved(now.puzzle, marks);
      const spent = isDone ? board.time : Math.max(board.time, readTime());
      clock.start(spent);
      if (isDone || !isPlaying.current) clock.stop();
      setTime(spent);
      if (isDone) setPlaying(false);
      const hints = Math.max(now.hints, board.hints);
      if (rules.pack(now.marks) === board.marks) show({ ...now, hints });
      else show({ ...now, marks, past: [], hint: null, hints, isDone });
    };
    const leave = () => {
      if (document.visibilityState === 'hidden') keepTime();
    };
    window.addEventListener('hashchange', openLink);
    window.addEventListener('storage', follow);
    window.addEventListener('pagehide', keepTime);
    document.addEventListener('visibilitychange', leave);
    return () => {
      window.removeEventListener('hashchange', openLink);
      window.removeEventListener('storage', follow);
      window.removeEventListener('pagehide', keepTime);
      document.removeEventListener('visibilitychange', leave);
      // A page can also put something else in the place of the game.
      keepTime();
      setPlaying(false);
    };
    // The helpers only use refs and setters, which never change; this runs once.
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setTime(readTime()), CLOCK_STEP_MS);
    return () => window.clearInterval(timer);
  }, [clock.read]);

  /** Put changed marks on the screen. The finished puzzle ends the game. */
  function play(changed: Game) {
    if (!isPlaying.current) {
      clock.start(clock.read());
      setPlaying(true);
    }
    const isFinished = rules.isSolved(changed.puzzle, changed.marks);
    // The clock stops before it is read, or the stored time could differ from the one on the screen.
    if (isFinished) clock.stop();
    const spent = readTime();
    let after = changed;
    let kept = readSaved(savedRef.current);
    if (isFinished) {
      setPlaying(false);
      setTime(spent);
      after = { ...after, isDone: true };
      if (changed.day !== null) kept = { ...kept, days: solvedOn(kept.days, changed.day) };
      // A friend's puzzle can be opened again once it is known, so it never counts as a best.
      else if (!changed.rival && !changed.hints && rules.hasBest !== false) {
        const result = rules.turnsOf?.(changed.marks) ?? spent;
        const better = saveTime(kept, changed.puzzle.kind, result);
        after = { ...after, isNewBest: better !== kept };
        kept = better;
      }
    }
    keep(storeGame(kept, after, spent));
    show(after);
  }

  /** The player's next marks. They can be undone, together with the last ones in the same turn. */
  function mark(marks: Marks, isSameTurn = false) {
    const now = gameRef.current;
    if (now.isDone) return;
    const past = isSameTurn ? now.past : [...now.past, now.marks].slice(-MAX_UNDO);
    play({ ...now, marks, past, hint: null });
  }

  function undo() {
    const now = gameRef.current;
    const marks = now.past.at(-1);
    if (now.isDone || marks === undefined) return;
    play({ ...now, marks, past: now.past.slice(0, -1), hint: null });
  }

  /** The first call explains the next step, the second one does it. */
  function takeHint() {
    const now = gameRef.current;
    if (now.isDone) return;
    if (now.hint) {
      mark(rules.applyHint(now.marks, now.hint));
      return;
    }
    const hint = rules.hintFor(now.puzzle, now.marks);
    if (hint) play({ ...now, hint, hints: Math.min(MAX_COUNT, now.hints + 1) });
  }

  function openKind(kind: number) {
    const now = gameRef.current;
    // A tap on the current choice must not throw away the puzzle.
    if (kind === now.puzzle.kind && now.day === null && !now.rival) return;
    leaveLink();
    openOwn(kind);
  }

  function openNew() {
    const now = gameRef.current;
    leaveLink();
    // The daily puzzle and a friend's one give way to the player's own, which is never lost.
    if (now.day !== null || now.rival) {
      openOwn(now.day === null ? now.puzzle.kind : savedRef.current.kind);
      return;
    }
    // The old puzzle is given up on purpose, so its clock must not store it again.
    setPlaying(false);
    const { kind, seed } = now.puzzle;
    const kept = withoutFree(readSaved(savedRef.current), { kind, seed, rival: null });
    if (kept.free[kind]) {
      // Another tab has begun a newer one, which must not be lost.
      openOwn(kind);
      return;
    }
    keep({ ...kept, kind });
    open(newGame(rules.create(kind, randomSeed())));
  }

  function openDaily() {
    if (gameRef.current.day === dayNumber(new Date())) return;
    leaveLink();
    showDaily();
  }

  const { puzzle, hints, day } = game;
  const today = dayNumber(new Date());
  return {
    game,
    time,
    isReady,
    isToday: day === today,
    best: saved.best[puzzle.kind] ?? null,
    /** The run of days up to the daily puzzle on the screen, or up to today. */
    streak: currentStreak(saved.days, day ?? today),
    /** The marks on the screen now, also between two taps that come faster than it is drawn. */
    readMarks: () => gameRef.current.marks,
    readTime,
    mark,
    undo,
    takeHint,
    openKind,
    openNew,
    openDaily,
    linkFragment: () =>
      challengeFragment(rules.linkPrefix, {
        kind: puzzle.kind,
        seed: puzzle.seed,
        time,
        hints,
        turns: rules.turnsOf?.(game.marks),
      }),
    /** For tests: let time pass at once. */
    skipTime(milliseconds: number) {
      clock.skip(milliseconds);
      setTime(readTime());
    },
  };
}
