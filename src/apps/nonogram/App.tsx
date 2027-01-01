import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconCalendar,
  IconRefresh,
  IconShare3,
  IconSquareFilled,
  IconX,
} from '@tabler/icons-react';
import { DAILY_HASH } from '../../lib/game/daily-status';
import { currentStreak, dayNumber, solvedOn } from '../../lib/game/days';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useRoundClock } from '../../lib/game/use-round-clock';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { dailyNumber, dailyPuzzleOf } from './daily';
import { challengeFragment, readChallenge, type Rival } from './link';
import {
  applyHint,
  createPuzzle,
  CROSSED,
  FILLED,
  hintFor,
  isSolved,
  paintCells,
  seedForTurn,
  sizes,
  startMarks,
  type Hint,
  type Mark,
  type Marks,
  type Puzzle,
  type Size,
} from './rules';
import {
  bestTime,
  defaultSize,
  emptySaved,
  MAX_COUNT,
  MAX_TIME,
  packMarks,
  parseSaved,
  saveTime,
  unpackMarks,
  turnOf,
  withDaily,
  withFree,
  withoutFree,
  withTurn,
  type DailyBoard,
  type FreeBoard,
  type Saved,
} from './saved';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Game = {
  puzzle: Puzzle;
  marks: Marks;
  /** Earlier marks, the latest last, for Undo. */
  past: readonly Marks[];
  hint: Hint | null;
  hints: number;
  isDone: boolean;
  /** The day of a daily picture, else null. */
  day: number | null;
  /** The friend who sent the picture. */
  rival: Rival | null;
  isNewBest: boolean;
};

const STORAGE_KEY = 'lumi.webgames.nonogram.v1';
/** Every first visit starts with the first small picture, which is also in the prerendered page. */
const FIRST_SEED = seedForTurn(defaultSize, 0, 0);
const CLOCK_STEP_MS = 500;
const MAX_UNDO = 300;
/** A screen reader names no more squares of one hint than this. */
const MAX_NAMED = 8;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function newGame(puzzle: Puzzle, more: Partial<Game> = {}): Game {
  return {
    puzzle,
    marks: startMarks(puzzle),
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
function readSaved(known: Saved): Saved {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    return text === null ? known : parseSaved(text);
  } catch {
    return known;
  }
}

function store(saved: Saved) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Times and the streak then last only as long as this page.
  }
}

/** Put the picture on the screen into the saved state, so that it can be finished later. */
function storeGame(kept: Saved, game: Game, time: number): Saved {
  const { puzzle, day, hints, rival, isDone: done } = game;
  const marks = packMarks(game.marks);
  if (day !== null) {
    return withDaily(kept, { day, marks, time, hints, done }, dayNumber(new Date()));
  }
  const { size, seed } = puzzle;
  if (done) return withoutFree(kept, { size, rival });
  return withFree(kept, { size, seed, marks, time, hints, rival });
}

/** The stored state of the picture on the screen, which another tab may have changed. */
function storedGame(kept: Saved, { puzzle, day, rival }: Game): DailyBoard | FreeBoard | null {
  if (day !== null) return kept.daily?.day === day ? kept.daily : null;
  const board = rival ? kept.linked : kept.free[puzzle.size];
  return board?.seed === puzzle.seed ? board : null;
}

export default function App({ lang, ui, next }: AppProps) {
  const [saved, setSaved] = useState<Saved>(emptySaved);
  const [game, setGame] = useState<Game>(() => newGame(createPuzzle(defaultSize, FIRST_SEED)));
  const [tool, setTool] = useState<Mark>(FILLED);
  const [isReady, setIsReady] = useState(false);
  const [time, setTime] = useState(0);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const clock = useRoundClock();
  const gameRef = useRef(game);
  const savedRef = useRef(saved);
  const openedLink = useRef('');
  const isPlaying = useRef(false);
  const result = useRef<HTMLDivElement | null>(null);
  useEarlyTaps();

  const { format } = useMemo(() => gameNumberFormatter(lang), [lang]);
  const formatTime = useMemo(() => {
    const { locale, numberingSystem } = gameNumberFormatter(lang).resolvedOptions();
    const pair = new Intl.NumberFormat(locale, { numberingSystem, minimumIntegerDigits: 2 });
    return (hundredths: number) => {
      const seconds = Math.floor(hundredths / 100);
      return `${format(Math.floor(seconds / 60))}:${pair.format(seconds % 60)}`;
    };
  }, [format, lang]);

  const { puzzle, marks, past, hint, hints, isDone, day, rival } = game;

  // Taps can come faster than the screen is drawn, so they are played on the refs.
  const show = useCallback((changed: Game) => {
    gameRef.current = changed;
    setGame(changed);
  }, []);
  const keep = useCallback((changed: Saved) => {
    savedRef.current = changed;
    setSaved(changed);
    store(changed);
  }, []);

  /** Tell the host about each start and each stop once. */
  const setPlaying = useCallback((playing: boolean) => {
    if (isPlaying.current === playing) return;
    isPlaying.current = playing;
    void (playing ? platform.gameplayStart() : platform.gameplayStop());
  }, []);

  const readTime = () => Math.min(MAX_TIME, Math.round(clock.read()));

  /** Thinking time counts too, also when the page closes before the next tap. */
  function keepTime() {
    const now = gameRef.current;
    if (now.isDone || !isPlaying.current) return;
    keep(storeGame(readSaved(savedRef.current), now, readTime()));
  }

  function open(made: Game, spent = 0) {
    keepTime();
    // A picture that was begun goes on at once, so a reload buys no time to think.
    const isGoingOn = spent > 0 && !made.isDone;
    clock.start(spent);
    if (!isGoingOn) clock.stop();
    setTime(spent);
    setPlaying(isGoingOn);
    setTool(FILLED);
    setNotice('');
    show(made);
  }

  function openLinked(size: Size, seed: number, friend: Rival) {
    open(newGame(createPuzzle(size, seed), { rival: friend }));
  }

  function openFree(size: Size) {
    const kept = readSaved(savedRef.current);
    const seed = seedForTurn(size, turnOf(kept, size), randomSeed());
    open(newGame(createPuzzle(size, seed)));
    keep(withTurn(readSaved(savedRef.current), size));
  }

  /** Go on with an unfinished picture, if it is really there. */
  function resume(board: FreeBoard | null | undefined, friend?: Rival): boolean {
    const old = board ? unpackMarks(board.size, board.marks) : null;
    if (!board || !old) return false;
    const { size, seed, hints, time, rival } = board;
    const made = createPuzzle(size, seed);
    if (isSolved(made, old)) return false;
    open(newGame(made, { marks: old, hints, rival: friend ?? rival }), time);
    return true;
  }

  /** The player's own picture of this size, or a new one when none is unfinished. */
  function openOwn(size: Size) {
    // What is on the screen is stored first: it may be the one to go on with.
    keepTime();
    // Storing it once more would make it the last one played.
    setPlaying(false);
    const kept = readSaved(savedRef.current);
    keep({ ...kept, size, last: 'free' });
    if (!resume(kept.free[size])) openFree(size);
  }

  function openDaily(friend: Rival | null = null) {
    const today = dayNumber(new Date());
    const { size, seed } = dailyPuzzleOf(today);
    const created = newGame(createPuzzle(size, seed), { day: today, rival: friend });
    const { daily } = readSaved(savedRef.current);
    const old = daily?.day === today ? unpackMarks(size, daily.marks) : null;
    if (!daily || !old) {
      open(created);
      return;
    }
    const { hints, time } = daily;
    open({ ...created, marks: old, hints, isDone: isSolved(created.puzzle, old) }, time);
  }

  /** After this a reload does not bring the friend's picture back. */
  function leaveLink() {
    openedLink.current = '';
    if (!window.location.hash) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }

  useEffect(() => {
    void platform.gameReady();
    const kept = readSaved(emptySaved);
    savedRef.current = kept;
    setSaved(kept);
    const openLink = () => {
      const { hash } = window.location;
      if (!hash && openedLink.current) {
        // The Back button has left the friend's picture.
        openedLink.current = '';
        openOwn(savedRef.current.size);
        return true;
      }
      if (hash === DAILY_HASH) {
        if (openedLink.current === hash) return false;
        openedLink.current = hash;
        openDaily();
        return true;
      }
      const linked = readChallenge(hash);
      // A skip link and the Back button can repeat the same fragment; keep the game.
      if (!linked || hash === openedLink.current) return false;
      openedLink.current = hash;
      const { size, seed, ...friend } = linked;
      const today = dailyPuzzleOf(dayNumber(new Date()));
      if (today.seed === seed && today.size === size) openDaily(friend);
      else {
        const { linked: old } = readSaved(savedRef.current);
        const isOld = old?.size === size && old.seed === seed;
        if (!isOld || !resume(old, friend)) openLinked(size, seed, friend);
      }
      return true;
    };
    if (!openLink() && kept !== emptySaved) {
      // What was left in the middle comes back by itself.
      const isDailyOpen = kept.daily?.day === dayNumber(new Date()) && !kept.daily.done;
      if (kept.last === 'daily' && isDailyOpen) openDaily();
      else if (kept.last !== 'linked' || !resume(kept.linked)) openOwn(kept.size);
    }
    setIsReady(true);
    /** Another tab went on with the same picture: take over what it did. */
    const follow = (event: StorageEvent) => {
      const now = gameRef.current;
      if (event.key !== STORAGE_KEY || now.isDone) return;
      const changed = readSaved(savedRef.current);
      const wasStored = storedGame(savedRef.current, now) !== null;
      savedRef.current = changed;
      setSaved(changed);
      const board = storedGame(changed, now);
      const theirs = board ? unpackMarks(now.puzzle.size, board.marks) : null;
      if (!board || !theirs) {
        // Finished or given up over there: this tab stores nothing more until it is played again.
        if (wasStored) {
          clock.stop();
          setPlaying(false);
        }
        return;
      }
      const isDone = isSolved(now.puzzle, theirs);
      const spent = isDone ? board.time : Math.max(board.time, readTime());
      clock.start(spent);
      if (isDone || !isPlaying.current) clock.stop();
      setTime(spent);
      if (isDone) setPlaying(false);
      const hints = Math.max(now.hints, board.hints);
      if (packMarks(now.marks) === board.marks) show({ ...now, hints });
      else show({ ...now, marks: theirs, past: [], hint: null, hints, isDone });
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
      setPlaying(false);
    };
    // The helpers only use refs and setters, which never change; this runs once.
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setTime(readTime()), CLOCK_STEP_MS);
    return () => window.clearInterval(timer);
  }, [clock.read]);

  // The Hint button goes away at the end, so the focus moves on to the result.
  const wasDone = useRef(false);
  useEffect(() => {
    const isNew = isDone && !wasDone.current;
    wasDone.current = isDone;
    if (!isNew) return;
    // The press that finished the picture still has to focus its square; the result comes after it.
    const timer = window.setTimeout(() => {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isDone]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: !isReady ? 'starting' : isDone ? 'solved' : 'playing',
        size: puzzle.size,
        seed: puzzle.seed,
        clues: puzzle.clues,
        marks: packMarks(marks),
        tool: tool === FILLED ? 'fill' : 'cross',
        hint,
        hints,
        daily: day === null ? null : dailyNumber(day),
        streak: currentStreak(saved.days, dayNumber(new Date())),
        time: readTime(),
        rival,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = (milliseconds) => {
      clock.skip(milliseconds);
      setTime(readTime());
    };
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  /** Put changed marks on the screen. The finished picture ends the game. */
  function play(changed: Game) {
    if (!isPlaying.current) {
      clock.start(clock.read());
      setPlaying(true);
    }
    const isFinished = isSolved(changed.puzzle, changed.marks);
    // Stopped before it is read, so that the stored time is the one on the screen.
    if (isFinished) clock.stop();
    const spent = readTime();
    let after = changed;
    let kept = readSaved(savedRef.current);
    if (isFinished) {
      setPlaying(false);
      setTime(spent);
      after = { ...after, isDone: true };
      if (changed.day !== null) kept = { ...kept, days: solvedOn(kept.days, changed.day) };
      // A friend's picture can be opened again once it is known, so it never counts as a best.
      else if (!changed.rival && !changed.hints) {
        const better = saveTime(kept, changed.puzzle.size, spent);
        after = { ...after, isNewBest: better !== kept };
        kept = better;
      }
    }
    keep(storeGame(kept, after, spent));
    show(after);
  }

  function mark(changed: Marks) {
    const now = gameRef.current;
    if (now.isDone) return;
    const past = [...now.past, now.marks].slice(-MAX_UNDO);
    play({ ...now, marks: changed, past, hint: null });
  }

  const paint = (cells: readonly number[], with_: Mark) =>
    mark(paintCells(gameRef.current.marks, cells, with_));

  function undo() {
    const now = gameRef.current;
    const before = now.past.at(-1);
    if (now.isDone || !before) return;
    play({ ...now, marks: before, past: now.past.slice(0, -1), hint: null });
  }

  /** The first tap explains the next step, the second one does it. */
  function takeHint() {
    const now = gameRef.current;
    if (now.isDone) return;
    if (now.hint) {
      mark(applyHint(now.marks, now.hint));
      return;
    }
    const found = hintFor(now.puzzle, now.marks);
    if (found) play({ ...now, hint: found, hints: Math.min(MAX_COUNT, now.hints + 1) });
  }

  function changeSize(size: Size) {
    const now = gameRef.current;
    // A tap on the current choice must not throw away the picture.
    if (size === now.puzzle.size && now.day === null && !now.rival) return;
    leaveLink();
    openOwn(size);
  }

  function newPuzzle() {
    const now = gameRef.current;
    leaveLink();
    // The daily picture and a friend's one give way to the player's own, which is never lost.
    if (now.day !== null || now.rival) {
      openOwn(now.day === null ? now.puzzle.size : savedRef.current.size);
      return;
    }
    // The old picture is given up on purpose, so its clock must not store it again.
    setPlaying(false);
    const { size } = now.puzzle;
    keep({ ...withoutFree(readSaved(savedRef.current), { size, rival: null }), size });
    openFree(size);
  }

  async function shareResult() {
    const { size, seed } = puzzle;
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(size)} × ${format(size)}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, challengeFragment({ size, seed, time, hints })));
  }

  const why: Record<Hint['reason'], string> = {
    rest: ui.whyRest,
    fit: ui.whyFit,
    slide: ui.whySlide,
    agree: ui.whyAgree,
    wrong: ui.whyWrong,
  };
  const { size } = puzzle;
  const best = bestTime(saved, size);
  const isToday = day !== null && day === dayNumber(new Date());
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));
  /** The line and the squares of a hint, for players who cannot see them. */
  function spell({ line, cells, isFilled, reason }: Hint): string {
    const rest = cells.length - MAX_NAMED;
    const more = rest > 0 ? ` +${format(rest)}` : '';
    const from = line ? `${line.isRow ? ui.row : ui.column} ${format(line.index + 1)}. ` : '';
    const squares = cells
      .slice(0, MAX_NAMED)
      .map(
        (cell) =>
          `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`,
      )
      .join('; ');
    const mark = reason === 'wrong' ? '' : `: ${isFilled ? ui.filled : ui.crossed}`;
    return ` ${from}${squares}${more}${mark}`;
  }
  const streak = day === null ? 0 : currentStreak(saved.days, day);

  return (
    <section
      ref={fullScreen.ref}
      className={`tile-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="tile-top">
        <button
          className="tile-daily"
          type="button"
          aria-pressed={isToday}
          onClick={() => {
            if (gameRef.current.day === dayNumber(new Date())) return;
            leaveLink();
            openDaily();
          }}
        >
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="tile-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="tile-full"
          type="button"
          data-fullscreen-toggle
          aria-label={ui.fullscreen}
          title={ui.fullscreen}
          aria-pressed={fullScreen.active}
          onClick={() => void fullScreen.toggle()}
        >
          {fullScreen.active ? (
            <IconArrowsMinimize size={20} aria-hidden="true" />
          ) : (
            <IconArrowsMaximize size={20} aria-hidden="true" />
          )}
        </button>
      </header>
      {rival && (
        <p className="tile-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="tile-stage">
        <Board
          puzzle={puzzle}
          marks={marks}
          hint={hint}
          tool={tool}
          isDone={isDone}
          ui={ui}
          format={format}
          onPaint={paint}
        />
      </div>

      {isDone && (
        <div className="tile-result" ref={result} tabIndex={-1}>
          <p className="tile-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="tile-record">{ui.newBest}</p>}
          {rival && (
            <p dir="ltr">
              <span dir="auto">{ui.you}</span> {formatTime(time)}{' '}
              <b>{mine < theirs ? '<' : mine > theirs ? '>' : '='}</b> {formatTime(rival.time)}{' '}
              <span dir="auto">{ui.friend}</span>
            </p>
          )}
          <p>
            {ui.hints}: {format(hints)}
            {day === null && best !== null && ` · ${ui.best}: ${formatTime(best)}`}
          </p>
          {day !== null && (
            <p>
              {ui.dayStreak}: <strong>{format(streak)}</strong>. {isToday && ui.nextDaily}
            </p>
          )}
          <button className="tile-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="tile-bar">
          <p className="tile-news" role="status">
            {hint ? why[hint.reason] : ui.tapHint}
            {hint && <span className="sr-only">{spell(hint)}</span>}
          </p>
          <div className="tile-actions">
            <div className="tile-tools" role="group" aria-label={ui.tool}>
              <button type="button" aria-pressed={tool === FILLED} onClick={() => setTool(FILLED)}>
                <IconSquareFilled size={18} aria-hidden="true" />
                <span>{ui.fill}</span>
              </button>
              <button type="button" aria-pressed={tool === CROSSED} onClick={() => setTool(CROSSED)}>
                <IconX size={20} aria-hidden="true" />
                <span>{ui.cross}</span>
              </button>
            </div>
            <button
              className="tile-button is-square"
              type="button"
              aria-label={ui.undo}
              title={ui.undo}
              aria-disabled={!past.length}
              data-early-tap="ignore"
              onClick={undo}
            >
              <IconArrowBackUp size={22} aria-hidden="true" />
            </button>
            <button className="tile-button is-main" type="button" onClick={takeHint}>
              <IconBulb size={20} aria-hidden="true" />
              <span>{hint ? ui.fillIn : ui.hint}</span>
            </button>
          </div>
        </div>
      )}
      <p className="tile-notice" role="status">
        {notice}
      </p>
      <button className="tile-button" type="button" onClick={newPuzzle}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="tile-sizes" role="group" aria-label={ui.size} dir="ltr">
        {sizes.map((choice) => (
          <button
            key={choice}
            type="button"
            data-size-choice={choice}
            aria-pressed={day === null && !rival && choice === size}
            onClick={() => changeSize(choice)}
          >
            {format(choice)}×{/* Digits of some fonts are too wide for one line here. */}
            <wbr />
            {format(choice)}
          </button>
        ))}
      </div>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </section>
  );
}
