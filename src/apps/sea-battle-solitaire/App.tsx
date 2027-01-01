import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconCalendar,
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
import { challengeFragment, readChallenge } from './link';
import {
  createPuzzle,
  foundShips,
  hintFor,
  isSolved,
  mark,
  startMarks,
  type Hint,
  type Puzzle,
  type Setup as SetupValue,
} from './rules';
import {
  bestTime,
  defaultSetup,
  emptySaved,
  MAX_HINTS,
  MAX_TIME,
  packMarks,
  parseSaved,
  saveTime,
  unpackMarks,
  type Saved,
} from './saved';
import { Sea } from './Sea';
import { Setup } from './Setup';
import { SHIP, type Mark } from './solver';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Rival = { time: number; hints: number };
type Game = {
  puzzle: Puzzle;
  marks: readonly Mark[];
  history: readonly (readonly Mark[])[];
  hint: Hint | null;
  hints: number;
  isDone: boolean;
  /** The day of a daily puzzle, else null. */
  day: number | null;
  /** The friend who sent the puzzle. */
  rival: Rival | null;
  isNewBest: boolean;
};

const STORAGE_KEY = 'lumi.webgames.sea-battle-solitaire.v1';
/** Every first visit starts with this small puzzle, which is also in the prerendered page. */
const FIRST_SEED = 4;
const CLOCK_STEP_MS = 500;
/** Long enough for the pressed button to be painted before a large puzzle is made. */
const PAINT_MS = 20;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function newGame(puzzle: Puzzle, more: Partial<Game> = {}): Game {
  return {
    puzzle,
    marks: startMarks(puzzle),
    history: [],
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

export default function App({ lang, ui, next }: AppProps) {
  const [saved, setSaved] = useState<Saved>(emptySaved);
  const [game, setGame] = useState<Game>(() => newGame(createPuzzle(defaultSetup, FIRST_SEED)));
  const [isMaking, setIsMaking] = useState(false);
  const [time, setTime] = useState(0);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const clock = useRoundClock();
  const gameRef = useRef(game);
  const savedRef = useRef(saved);
  const openedLink = useRef('');
  const making = useRef<number | undefined>(undefined);
  /** True until the next puzzle is there; the old one takes no more taps. */
  const isWaiting = useRef(false);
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

  const { puzzle, marks, hint, hints, isDone, day, rival } = game;
  const found = useMemo(() => foundShips(puzzle, marks), [puzzle, marks]);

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

  /** Store a daily board, unless another tab is further: on a later day, or done with this one. */
  function withBoard(kept: Saved, { day, marks, hints, isDone }: Game, spent: number): Saved {
    const { board } = kept;
    if (day === null || (board && board.day > day)) return kept;
    if (board?.day === day && board.done) return kept;
    return { ...kept, board: { day, marks: packMarks(marks), time: spent, hints, done: isDone } };
  }

  /** Thinking time counts too, also when the page closes before the next mark. */
  function keepDailyTime() {
    const now = gameRef.current;
    if (now.day === null || now.isDone || !isPlaying.current || isWaiting.current) return;
    const kept = readSaved(savedRef.current);
    const changed = withBoard(kept, now, readTime());
    if (changed !== kept) keep(changed);
  }

  /** Making a large hard puzzle takes a moment, so the page is painted first. */
  function open(make: () => { game: Game; time?: number }) {
    keepDailyTime();
    window.clearTimeout(making.current);
    isWaiting.current = true;
    setIsMaking(true);
    setNotice('');
    making.current = window.setTimeout(() => {
      const made = make();
      const spent = made.time ?? 0;
      clock.start(spent);
      clock.stop();
      setTime(spent);
      setPlaying(false);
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
      const kept = readSaved(savedRef.current);
      const { board } = kept;
      const squares = created.marks.length;
      const old = board?.day === today ? unpackMarks(board.marks, squares) : null;
      if (!board || !old) return { game: created };
      // Shown squares are put back in case the stored text was changed.
      const resumed = created.marks.map((shown, cell) => shown || old[cell]);
      const isFinished = isSolved(created.puzzle, resumed);
      return {
        game: { ...created, marks: resumed, hints: board.hints, isDone: isFinished },
        time: board.time,
      };
    });
  }

  /** After this a reload does not bring the friend's puzzle back. */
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
    const hasPlayed = kept !== emptySaved;
    const openLink = () => {
      const { hash } = window.location;
      if (!hash && openedLink.current) {
        // The Back button has left the friend's puzzle.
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
      const { seed, time, hints, ...setup } = linked;
      const today = dailyPuzzleOf(dayNumber(new Date()));
      const isToday = today.seed === seed && today.size === setup.size && today.level === setup.level;
      if (isToday) openDaily({ time, hints });
      else open(() => ({ game: newGame(createPuzzle(setup, seed), { rival: { time, hints } }) }));
      return true;
    };
    if (!openLink() && hasPlayed) {
      // A daily puzzle that was left in the middle comes back by itself.
      const isStarted = kept.board?.day === dayNumber(new Date()) && !kept.board.done;
      if (isStarted) openDaily();
      else openFree(kept.setup);
    }
    const leave = () => {
      if (document.visibilityState === 'hidden') keepDailyTime();
    };
    window.addEventListener('hashchange', openLink);
    window.addEventListener('pagehide', keepDailyTime);
    document.addEventListener('visibilitychange', leave);
    return () => {
      window.removeEventListener('hashchange', openLink);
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

  // The Undo and Hint buttons go away at the end, so the focus moves on to the result.
  const wasDone = useRef(false);
  useEffect(() => {
    const isNew = isDone && !wasDone.current;
    wasDone.current = isDone;
    if (!isNew) return;
    // The press that solved the puzzle still has to focus its square; the result comes after it.
    const timer = window.setTimeout(() => result.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [isDone]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: isMaking ? 'making' : isDone ? 'solved' : 'playing',
        size: puzzle.size,
        level: puzzle.level,
        seed: puzzle.seed,
        rows: puzzle.rows,
        columns: puzzle.columns,
        marks: packMarks(marks),
        hint: hint && { reason: hint.reason, cells: hint.cells },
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

  /** Put a changed sea on the screen, and finish when it is solved. */
  function play(changed: Game) {
    if (!isPlaying.current) {
      clock.start(clock.read());
      setPlaying(true);
    }
    const solved = isSolved(changed.puzzle, changed.marks);
    // Stopped before it is read, so that the stored time is the one on the screen.
    if (solved) clock.stop();
    const spent = readTime();
    let after: Game = { ...changed, hint: null };
    let kept = readSaved(savedRef.current);
    if (solved) {
      setPlaying(false);
      setTime(spent);
      after = { ...after, marks: changed.puzzle.answer, history: [], isDone: true };
      if (changed.day !== null) kept = { ...kept, days: solvedOn(kept.days, changed.day) };
      // A friend's puzzle can be opened again with its answer known, so it never counts as a best.
      else if (!changed.rival && !changed.hints) {
        const better = saveTime(kept, changed.puzzle, spent);
        after = { ...after, isNewBest: better !== kept };
        kept = better;
      }
    }
    kept = withBoard(kept, after, spent);
    if (solved || changed.day !== null) keep(kept);
    show(after);
  }

  function markCells(cells: readonly number[], value: Mark, isNewStroke: boolean) {
    const now = gameRef.current;
    if (now.isDone || isWaiting.current) return;
    const changed = mark(now.puzzle, now.marks, cells, value);
    if (changed === now.marks) return;
    const history = isNewStroke ? [...now.history, now.marks] : now.history;
    play({ ...now, marks: changed, history });
  }

  function undo() {
    const now = gameRef.current;
    const before = now.history.at(-1);
    if (!before || now.isDone || isWaiting.current) return;
    play({ ...now, marks: before, history: now.history.slice(0, -1) });
  }

  /** The first tap explains the next deduction, the second one fills it in. */
  function takeHint() {
    const now = gameRef.current;
    if (isWaiting.current) return;
    if (now.hint) {
      markCells(now.hint.cells, now.hint.mark, true);
      return;
    }
    const found = hintFor(now.puzzle, now.marks);
    if (!found) return;
    play({ ...now, hints: Math.min(MAX_HINTS, now.hints + 1) });
    show({ ...gameRef.current, hint: found });
  }

  function changeSetup(setup: SetupValue) {
    const { size, level } = gameRef.current.puzzle;
    const isSame = size === setup.size && level === setup.level;
    // A tap on the current choice must not throw away the puzzle.
    if (isSame && gameRef.current.day === null) return;
    leaveLink();
    keep({ ...readSaved(savedRef.current), setup });
    openFree(setup);
  }

  function newPuzzle() {
    const now = gameRef.current;
    leaveLink();
    const kept = readSaved(savedRef.current);
    const setup = now.day === null ? { size: now.puzzle.size, level: now.puzzle.level } : kept.setup;
    keep({ ...kept, setup } as Saved);
    openFree(setup as SetupValue);
  }

  async function shareResult() {
    const { size, level, seed } = puzzle;
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(size)} × ${format(size)}, ${ui[level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    const fragment = challengeFragment({ size, level, seed, time, hints } as Parameters<
      typeof challengeFragment
    >[0]);
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  const why: Record<Hint['reason'], string> = {
    full: ui.whyFull,
    need: ui.whyNeed,
    corner: ui.whyCorner,
    shape: ui.whyShape,
    fleet: ui.whyFleet,
    try: ui.whyTry,
    wrong: ui.whyWrong,
  };
  const best = bestTime(saved, puzzle);
  const isToday = day !== null && day === dayNumber(new Date());
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));
  const hintSquares = (hint?.cells ?? [])
    .map((cell) => {
      const [row, column] = [Math.floor(cell / puzzle.size), cell % puzzle.size];
      return `${ui.row} ${format(row + 1)}, ${ui.column} ${format(column + 1)}`;
    })
    .join('; ');
  const streak = day === null ? 0 : currentStreak(saved.days, day);

  return (
    <section
      ref={fullScreen.ref}
      className={`fleet-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="fleet-top">
        <button
          className="fleet-daily"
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
        <span className="fleet-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="fleet-full"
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
        <p className="fleet-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className={`fleet-stage${isMaking ? ' is-making' : ''}`} aria-busy={isMaking}>
        <Sea
          puzzle={puzzle}
          marks={marks}
          hint={hint}
          isDone={isDone || isMaking}
          ui={ui}
          format={format}
          onMark={markCells}
          onCancelStroke={undo}
        />
      </div>

      <ul className="fleet-list" aria-label={ui.fleet} dir="ltr">
        {puzzle.fleet.map((length, index) => (
          <li key={index} className={found[index] ? 'is-found' : undefined}>
            <span className="sr-only">{`${format(length)}${found[index] ? ' ✓' : ''}`}</span>
            {Array.from({ length }, (_, part) => (
              <i key={part} aria-hidden="true" />
            ))}
          </li>
        ))}
      </ul>

      {isDone ? (
        <div className="fleet-result" ref={result} tabIndex={-1}>
          <p className="fleet-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="fleet-record">{ui.newBest}</p>}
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
        </div>
      ) : (
        <p className="fleet-news" role="status">
          {hint ? why[hint.reason] : ui.tapHint}
          {hint && (
            <span className="sr-only">
              {` ${hintSquares}: ${hint.mark === SHIP ? ui.ship : ui.water}`}
            </span>
          )}
        </p>
      )}

      <div className="fleet-actions">
        {isDone ? (
          <button className="fleet-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            {ui.share}
          </button>
        ) : (
          <>
            <button
              className="fleet-button"
              type="button"
              aria-disabled={!game.history.length}
              onClick={undo}
            >
              <IconArrowBackUp size={20} aria-hidden="true" />
              {ui.undo}
            </button>
            <button className="fleet-button is-main" type="button" onClick={takeHint}>
              <IconBulb size={20} aria-hidden="true" />
              {hint ? ui.fillIn : ui.hint}
            </button>
          </>
        )}
        <button className="fleet-button" type="button" onClick={newPuzzle}>
          <IconRefresh size={20} aria-hidden="true" />
          {ui.newGame}
        </button>
      </div>
      <p className="fleet-notice" role="status">
        {notice}
      </p>
      <Setup
        setup={day === null ? (puzzle as SetupValue) : saved.setup}
        isCurrent={day === null}
        ui={ui}
        format={format}
        onChange={changeSetup}
      />
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </section>
  );
}
