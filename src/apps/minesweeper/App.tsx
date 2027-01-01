import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconCalendar,
  IconFlagFilled,
  IconHandFinger,
  IconRefresh,
  IconShare3,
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
import { dailyNumber, dailyPuzzleOf } from './daily';
import { Lawn, placeOf } from './Lawn';
import { challengeFragment, readChallenge, type Rival } from './link';
import {
  applyHint,
  CLOSED,
  createPuzzle,
  explainMine,
  FLAG,
  hintFor,
  isCleared,
  openCells,
  shapes,
  startSeen,
  targetsOf,
  toggleFlag,
  type Hint,
  type Puzzle,
  type Setup as SetupValue,
} from './rules';
import {
  bestTime,
  defaultSetup,
  emptySaved,
  MAX_COUNT,
  MAX_TIME,
  packSeen,
  parseSaved,
  saveTime,
  unpackSeen,
  withBoard,
  type Saved,
} from './saved';
import { Setup } from './Setup';
import type { Seen } from './solver';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Game = {
  puzzle: Puzzle;
  seen: Seen;
  hint: Hint | null;
  hints: number;
  mistakes: number;
  /** The mine that was just opened, until the player goes back. */
  hit: number | null;
  /** What the numbers said before that. */
  lesson: Hint | null;
  isDone: boolean;
  /** The day of a daily board, else null. */
  day: number | null;
  /** The friend who sent the board. */
  rival: Rival | null;
  isNewBest: boolean;
};

const STORAGE_KEY = 'lumi.webgames.minesweeper.v1';
/** Every first visit starts with this small board, which is also in the prerendered page. */
const FIRST_SEED = 7;
const CLOCK_STEP_MS = 500;
/** Long enough for the pressed button to be painted before a large board is made. */
const PAINT_MS = 20;
/** "Go back" turns into "Hint", so a double tap must not ask for one. */
const DOUBLE_TAP_MS = 500;
/** A screen reader names no more squares of one hint than this. */
const MAX_NAMED = 8;
/** From this width on, the tallest board lies on its side. */
const WIDE_SCREEN = '(min-width: 1024px)';

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const oneMore = (count: number) => Math.min(MAX_COUNT, count + 1);

function newGame(puzzle: Puzzle, more: Partial<Game> = {}): Game {
  return {
    puzzle,
    seen: startSeen(puzzle),
    hint: null,
    hints: 0,
    mistakes: 0,
    hit: null,
    lesson: null,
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

function storeBoard(kept: Saved, game: Game, time: number): Saved {
  const { day, seen, hints, mistakes, isDone: done } = game;
  if (day === null) return kept;
  const board = { day, squares: packSeen(seen), time, hints, mistakes, done };
  return withBoard(kept, board, dayNumber(new Date()));
}

export default function App({ lang, ui, next }: AppProps) {
  const [saved, setSaved] = useState<Saved>(emptySaved);
  const [game, setGame] = useState<Game>(() => newGame(createPuzzle(defaultSetup, FIRST_SEED)));
  const [isFlagging, setIsFlagging] = useState(false);
  const [isMaking, setIsMaking] = useState(false);
  const [isWideScreen, setIsWideScreen] = useState(false);
  const [time, setTime] = useState(0);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const clock = useRoundClock();
  const gameRef = useRef(game);
  const savedRef = useRef(saved);
  const openedLink = useRef('');
  const making = useRef<number | undefined>(undefined);
  /** True until the next board is there; the old one takes no more taps. */
  const isWaiting = useRef(false);
  const isPlaying = useRef(false);
  const wentBackAt = useRef(-Infinity);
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

  const { puzzle, seen, hint, hints, mistakes, hit, lesson, isDone, day, rival } = game;
  const isTurned = isWideScreen && puzzle.size === '16x30';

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
  function keepDailyTime() {
    const now = gameRef.current;
    if (now.day === null || now.isDone || !isPlaying.current || isWaiting.current) return;
    const kept = readSaved(savedRef.current);
    const changed = storeBoard(kept, now, readTime());
    if (changed !== kept) keep(changed);
  }

  /** Making a large hard board takes a moment, so the page is painted first. */
  function open(make: () => { game: Game; time?: number }) {
    keepDailyTime();
    window.clearTimeout(making.current);
    isWaiting.current = true;
    setIsMaking(true);
    setNotice('');
    making.current = window.setTimeout(() => {
      const made = make();
      const spent = made.time ?? 0;
      // A board that was begun goes on at once, so a reload buys no time to think.
      const isGoingOn = spent > 0 && !made.game.isDone;
      clock.start(spent);
      if (!isGoingOn) clock.stop();
      setTime(spent);
      setPlaying(isGoingOn);
      setIsFlagging(false);
      show(made.game);
      isWaiting.current = false;
      setIsMaking(false);
    }, PAINT_MS);
  }

  const openFree = (setup: SetupValue, seed = randomSeed()) =>
    open(() => ({ game: newGame(createPuzzle(setup, seed)) }));

  function openDaily(friend: Rival | null = null) {
    open(() => {
      const today = dayNumber(new Date());
      const { seed, ...setup } = dailyPuzzleOf(today);
      const created = newGame(createPuzzle(setup, seed), { day: today, rival: friend });
      const { board } = readSaved(savedRef.current);
      const old = board?.day === today ? unpackSeen(created.puzzle, board.squares) : null;
      if (!board || !old) return { game: created };
      const { hints, mistakes, time } = board;
      const isFinished = isCleared(created.puzzle, old);
      return { game: { ...created, seen: old, hints, mistakes, isDone: isFinished }, time };
    });
  }

  /** After this a reload does not bring the friend's board back. */
  function leaveLink() {
    openedLink.current = '';
    if (!window.location.hash) return;
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }

  useEffect(() => {
    const screen = window.matchMedia(WIDE_SCREEN);
    const follow = () => setIsWideScreen(screen.matches);
    follow();
    screen.addEventListener('change', follow);
    return () => screen.removeEventListener('change', follow);
  }, []);

  useEffect(() => {
    void platform.gameReady();
    const kept = readSaved(emptySaved);
    savedRef.current = kept;
    setSaved(kept);
    const hasPlayed = kept !== emptySaved;
    const openLink = () => {
      const { hash } = window.location;
      if (!hash && openedLink.current) {
        // The Back button has left the friend's board.
        openedLink.current = '';
        openFree(savedRef.current.setup);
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
      const { seed, time, hints, mistakes, ...setup } = linked;
      const friend = { time, hints, mistakes };
      const today = dailyPuzzleOf(dayNumber(new Date()));
      const isToday = today.seed === seed && today.size === setup.size && today.level === setup.level;
      if (isToday) openDaily(friend);
      else open(() => ({ game: newGame(createPuzzle(setup, seed), { rival: friend }) }));
      return true;
    };
    if (!openLink() && hasPlayed) {
      // A daily board that was left in the middle comes back by itself.
      const isStarted = kept.board?.day === dayNumber(new Date()) && !kept.board.done;
      if (isStarted) openDaily();
      else openFree(kept.setup);
    }
    /** Another tab went on with today's board: take over what it did. */
    const follow = (event: StorageEvent) => {
      const now = gameRef.current;
      if (event.key !== STORAGE_KEY || now.day === null || now.isDone || isWaiting.current) return;
      const changed = readSaved(savedRef.current);
      savedRef.current = changed;
      setSaved(changed);
      const { board } = changed;
      const theirs = board?.day === now.day ? unpackSeen(now.puzzle, board.squares) : null;
      if (!board || !theirs) return;
      const seen = now.seen.map((value, cell) => (theirs[cell] >= 0 ? theirs[cell] : value));
      const isDone = isCleared(now.puzzle, seen);
      if (isDone) {
        clock.start(board.time);
        clock.stop();
        setTime(board.time);
        setPlaying(false);
      }
      show({
        ...now,
        seen,
        isDone,
        hint: null,
        hit: isDone ? null : now.hit,
        lesson: isDone ? null : now.lesson,
        hints: Math.max(now.hints, board.hints),
        mistakes: Math.max(now.mistakes, board.mistakes),
      });
    };
    const leave = () => {
      if (document.visibilityState === 'hidden') keepDailyTime();
    };
    window.addEventListener('hashchange', openLink);
    window.addEventListener('storage', follow);
    window.addEventListener('pagehide', keepDailyTime);
    document.addEventListener('visibilitychange', leave);
    return () => {
      window.removeEventListener('hashchange', openLink);
      window.removeEventListener('storage', follow);
      window.removeEventListener('pagehide', keepDailyTime);
      document.removeEventListener('visibilitychange', leave);
      window.clearTimeout(making.current);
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
    // The press that cleared the board still has to focus its square; the result comes after it.
    const timer = window.setTimeout(() => {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isDone]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: isMaking ? 'making' : isDone ? 'solved' : hit === null ? 'playing' : 'mine',
        size: puzzle.size,
        level: puzzle.level,
        seed: puzzle.seed,
        mines: puzzle.mines,
        squares: packSeen(seen),
        flagging: isFlagging,
        hint: hint && { reason: hint.reason, isSafe: hint.isSafe, cells: hint.cells },
        lesson: lesson && { reason: lesson.reason, isSafe: lesson.isSafe, cells: lesson.cells },
        hit,
        hints,
        mistakes,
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

  /** Put a changed board on the screen. A mine stops the clock, a cleared board ends the game. */
  function play(changed: Game) {
    if (!isPlaying.current) {
      clock.start(clock.read());
      setPlaying(true);
    }
    const isSolved = isCleared(changed.puzzle, changed.seen);
    // Stopped before it is read, so that the stored time is the one on the screen.
    if (isSolved || changed.hit !== null) clock.stop();
    const spent = readTime();
    let after = changed;
    let kept = readSaved(savedRef.current);
    if (isSolved || changed.hit !== null) {
      setPlaying(false);
      setTime(spent);
    }
    if (isSolved) {
      after = { ...after, isDone: true };
      if (changed.day !== null) kept = { ...kept, days: solvedOn(kept.days, changed.day) };
      // A friend's board can be opened again with its mines known, so it never counts as a best.
      else if (!changed.rival && !changed.hints && !changed.mistakes) {
        const better = saveTime(kept, changed.puzzle, spent);
        after = { ...after, isNewBest: better !== kept };
        kept = better;
      }
    }
    // A mistake is stored at once, so closing the page does not take it back.
    kept = storeBoard(kept, after, spent);
    if (isSolved || changed.day !== null) keep(kept);
    show(after);
  }

  const canPlay = ({ isDone, hit }: Game) => !isDone && hit === null && !isWaiting.current;

  function flag(cell: number) {
    const now = gameRef.current;
    if (!canPlay(now)) return;
    const changed = toggleFlag(now.seen, cell);
    if (changed !== now.seen) play({ ...now, seen: changed, hint: null });
  }

  function tap(cell: number) {
    const now = gameRef.current;
    if (!canPlay(now)) return;
    // Numbers work the same with both tools.
    if (isFlagging && now.seen[cell] < 0) {
      flag(cell);
      return;
    }
    const targets = targetsOf(now.puzzle, now.seen, cell);
    if (!targets.length) return;
    const { seen: opened, hit: mine } = openCells(now.puzzle, now.seen, targets);
    if (mine === null) {
      play({ ...now, seen: opened, hint: null });
      return;
    }
    const taught = explainMine(now.puzzle, now.seen, mine);
    play({ ...now, hint: null, hit: mine, lesson: taught, mistakes: oneMore(now.mistakes) });
  }

  /** Close the mine again with a flag on it, and take away the flag that misled. */
  function goBack() {
    const now = gameRef.current;
    if (now.hit === null || isWaiting.current) return;
    wentBackAt.current = performance.now();
    const misled = now.lesson?.reason === 'wrong' ? now.lesson.cells : [];
    const seen = now.seen.map((value, cell) =>
      cell === now.hit ? FLAG : misled.includes(cell) ? CLOSED : value,
    );
    play({ ...now, seen, hit: null, lesson: null });
  }

  /** The first tap explains the next step, the second one does it. */
  function takeHint() {
    const now = gameRef.current;
    if (!canPlay(now) || performance.now() - wentBackAt.current < DOUBLE_TAP_MS) return;
    if (now.hint) {
      play({ ...now, seen: applyHint(now.puzzle, now.seen, now.hint), hint: null });
      return;
    }
    const found = hintFor(now.puzzle, now.seen);
    if (found) play({ ...now, hint: found, hints: oneMore(now.hints) });
  }

  function changeSetup(setup: SetupValue) {
    const { size, level } = gameRef.current.puzzle;
    const isSame = size === setup.size && level === setup.level;
    // A tap on the current choice must not throw away the board.
    if (isSame && gameRef.current.day === null) return;
    leaveLink();
    keep({ ...readSaved(savedRef.current), setup });
    openFree(setup);
  }

  function newPuzzle() {
    const now = gameRef.current;
    leaveLink();
    const kept = readSaved(savedRef.current);
    const { size, level } = now.day === null ? now.puzzle : kept.setup;
    keep({ ...kept, setup: { size, level } });
    openFree({ size, level });
  }

  async function shareResult() {
    const { size, level, seed } = puzzle;
    const { columns, rows } = shapes[size];
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(columns)} × ${format(rows)}, ${ui[level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
      `${ui.mistakes}: ${format(mistakes)}`,
    ];
    const fragment = challengeFragment({ size, level, seed, time, hints, mistakes });
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  const why: Record<Hint['reason'], string> = {
    full: ui.whyFull,
    need: ui.whyNeed,
    pair: ui.whyPair,
    try: ui.whyTry,
    count: ui.whyCount,
    wrong: ui.whyWrong,
  };
  const shown = hint ?? lesson;
  const best = bestTime(saved, puzzle);
  const isToday = day !== null && day === dayNumber(new Date());
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));
  const nameOf = (cell: number) => {
    const { row, column } = placeOf(puzzle, cell, isTurned);
    return `${ui.row} ${format(row + 1)}, ${ui.column} ${format(column + 1)}`;
  };
  /** The outlined numbers and the marked squares, for players who cannot see them. */
  function spell({ because, cells, isSafe }: Hint): string {
    const rest = cells.length - MAX_NAMED;
    const more = rest > 0 ? ` +${format(rest)}` : '';
    const numbers = because.map((cell) => `${nameOf(cell)}: ${format(seen[cell])}. `).join('');
    const squares = cells.slice(0, MAX_NAMED).map(nameOf).join('; ');
    return ` ${numbers}${squares}${more}: ${isSafe ? ui.safe : ui.mine}`;
  }
  const streak = day === null ? 0 : currentStreak(saved.days, day);
  const minesLeft = isDone ? 0 : puzzle.mines - seen.filter((value) => value === FLAG).length;
  const main = isDone
    ? { label: ui.share, act: shareResult, Icon: IconShare3 }
    : hit !== null
      ? { label: ui.goBack, act: goBack, Icon: IconArrowBackUp }
      : { label: hint ? ui.fillIn : ui.hint, act: takeHint, Icon: IconBulb };

  return (
    <section
      ref={fullScreen.ref}
      className={`leaf-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="leaf-top">
        <button
          className="leaf-daily"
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
        <span className="leaf-left" role="group" aria-label={`${ui.minesLeft}: ${format(minesLeft)}`}>
          <IconFlagFilled size={18} aria-hidden="true" />
          <span aria-hidden="true">{format(minesLeft)}</span>
        </span>
        <span className="leaf-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="leaf-full"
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
        <p className="leaf-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)} ·{' '}
          {ui.mistakes}: {format(rival.mistakes)}
        </p>
      )}

      <div
        className={`leaf-stage${isMaking ? ' is-making' : ''}${isTurned ? ' is-turned' : ''}`}
        aria-busy={isMaking}
      >
        <Lawn
          puzzle={puzzle}
          seen={seen}
          shown={shown}
          hit={hit}
          isDone={isDone}
          isTurned={isTurned}
          ui={ui}
          format={format}
          onTap={tap}
          onFlag={flag}
        />
      </div>

      {isDone && (
        <div className="leaf-result" ref={result} tabIndex={-1}>
          <p className="leaf-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="leaf-record">{ui.newBest}</p>}
          {rival && (
            <p dir="ltr">
              <span dir="auto">{ui.you}</span> {formatTime(time)}{' '}
              <b>{mine < theirs ? '<' : mine > theirs ? '>' : '='}</b> {formatTime(rival.time)}{' '}
              <span dir="auto">{ui.friend}</span>
            </p>
          )}
          <p>
            {ui.hints}: {format(hints)} · {ui.mistakes}: {format(mistakes)}
            {day === null && best !== null && ` · ${ui.best}: ${formatTime(best)}`}
          </p>
          {day !== null && (
            <p>
              {ui.dayStreak}: <strong>{format(streak)}</strong>. {isToday && ui.nextDaily}
            </p>
          )}
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      <div className={`leaf-bar${isDone ? ' is-done' : ''}`}>
        {!isDone && (
          <p className="leaf-news" role="status">
            {hit !== null && <strong>{ui.boom} </strong>}
            {shown ? why[shown.reason] : ui.tapHint}
            {shown && <span className="sr-only">{spell(shown)}</span>}
          </p>
        )}
        <div className="leaf-actions">
          {!isDone && (
            <div className="leaf-tools" role="group" aria-label={ui.tool}>
              <button type="button" aria-pressed={!isFlagging} onClick={() => setIsFlagging(false)}>
                <IconHandFinger size={20} aria-hidden="true" />
                <span>{ui.open}</span>
              </button>
              <button type="button" aria-pressed={isFlagging} onClick={() => setIsFlagging(true)}>
                <IconFlagFilled size={18} aria-hidden="true" />
                <span>{ui.flag}</span>
              </button>
            </div>
          )}
          <button className="leaf-button is-main" type="button" onClick={main.act}>
            <main.Icon size={20} aria-hidden="true" />
            <span>{main.label}</span>
          </button>
        </div>
      </div>
      <p className="leaf-notice" role="status">
        {notice}
      </p>
      <button className="leaf-button" type="button" onClick={newPuzzle}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <Setup
        setup={day === null ? puzzle : saved.setup}
        isCurrent={day === null}
        ui={ui}
        format={format}
        onChange={changeSetup}
      />
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </section>
  );
}
