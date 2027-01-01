import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconCalendar,
  IconRefresh,
  IconShare3,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useSoloPuzzle } from '../../lib/game/use-solo-puzzle';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { dailyNumber, packMarks, slidingPuzzle } from './puzzle';
import { fewestMoves, kindOf, lineTo, sizes, slide, type Hint } from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const choices = sizes.toSorted((one, two) => one - two);
/** A hint moves its tiles one after the other, a long way faster than a short one. */
const SLOW_STEP_MS = 160;
const FAST_STEP_MS = 45;
const HINT_MS = 2_000;
/** A touch sends its click only after the finger has gone. */
const CLICK_MS = 300;

/** Invisible room for the longest of some texts, so that nothing moves when the text changes. */
const room = (texts: readonly string[]) =>
  texts.map((text) => <i key={text} data-text={text} aria-hidden="true" />);

export default function App({ lang, ui, next }: AppProps) {
  const solo = useSoloPuzzle(slidingPuzzle);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, hint, hints, isDone, day, rival } = game;
  const { size } = puzzle;
  const [notice, setNotice] = useState('');
  /** What the last press did, for players who cannot see the board. */
  const [news, setNews] = useState('');
  /** The slides of a hint that are still to come. */
  const [rest, setRest] = useState<readonly number[]>([]);
  /** The marks after the last slide of a hint, and what to say when it has arrived. */
  const moving = useRef({ marks, told: '' });
  const fullScreen = useGameFullscreen();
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
  const fewest = useMemo(() => (isDone ? fewestMoves(size, puzzle.start) : null), [isDone, puzzle]);

  useEffect(() => {
    setNotice('');
    setNews('');
    setRest([]);
  }, [puzzle]);

  // The Hint button goes away at the end, so the focus moves on to the result.
  const wasDone = useRef(false);
  const isDown = useRef(false);
  useEffect(() => {
    const follow = ({ type }: Event) => void (isDown.current = type === 'pointerdown');
    const types = ['pointerdown', 'pointerup', 'pointercancel'];
    // Before the board hears of it, and also when a mouse lets go outside the game.
    for (const type of types) window.addEventListener(type, follow, true);
    return () => {
      for (const type of types) window.removeEventListener(type, follow, true);
    };
  }, []);
  useEffect(() => {
    const isNew = isDone && !wasDone.current;
    wasDone.current = isDone;
    if (!isNew) return;
    let timer = 0;
    // The press that finished the puzzle still has to focus its tile; the result comes after it.
    const show = (wait: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        result.current?.focus({ preventScroll: true });
        result.current?.scrollIntoView({ block: 'nearest' });
      }, wait);
    };
    // The page must not move under a finger that is still down, or its click would hit a button.
    const lifted = () => show(CLICK_MS);
    const clicked = () => show(0);
    if (isDown.current) {
      window.addEventListener('pointerup', lifted);
      window.addEventListener('pointercancel', lifted);
      window.addEventListener('click', clicked, { once: true });
    } else show(0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerup', lifted);
      window.removeEventListener('pointercancel', lifted);
      window.removeEventListener('click', clicked);
    };
  }, [isDone]);

  // One slide of a hint after the other, so that the player sees how it is done.
  const pace = useRef(SLOW_STEP_MS);
  useEffect(() => {
    if (!rest.length) return;
    const timer = window.setTimeout(() => move(1), pace.current);
    return () => window.clearTimeout(timer);
  }, [rest]);

  // Another tab has changed or finished this puzzle, so the hint does not fit any more.
  useEffect(() => {
    const stop = ({ key }: StorageEvent) => {
      if (key === slidingPuzzle.storageKey) setRest([]);
    };
    window.addEventListener('storage', stop);
    return () => window.removeEventListener('storage', stop);
  }, []);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: !isReady ? 'starting' : isDone ? 'solved' : 'playing',
        kind: puzzle.kind,
        seed: puzzle.seed,
        size,
        marks: packMarks(marks),
        tiles: marks.tiles,
        moves: marks.moves,
        hint,
        hints,
        moving: rest.length,
        daily: day === null ? null : dailyNumber(day),
        streak,
        time: solo.readTime(),
        rival,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = solo.skipTime;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  const place = (cell: number) =>
    `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`;

  function press(cell: number) {
    // The player takes over from a hint that is still moving tiles.
    setRest([]);
    const before = solo.readMarks();
    const after = slide(size, before, cell);
    if (after === before) return;
    solo.mark(after);
    const moved = lineTo(size, before.tiles, cell).map((from) => before.tiles[from]);
    setNews(moved.map((tile) => `${format(tile)}: ${place(after.tiles.indexOf(tile))}.`).join(' '));
  }

  /** The next slides of a hint. It ends when the board is not as its last slide left it. */
  function move(count: number) {
    const now = solo.readMarks();
    if (now !== moving.current.marks) {
      setRest([]);
      return;
    }
    const after = rest.slice(0, count).reduce((next, cell) => slide(size, next, cell), now);
    moving.current.marks = after;
    solo.mark(after, true);
    setRest(rest.slice(count));
    if (rest.length <= count) setNews(moving.current.told);
  }

  /** The first press explains, the second moves the tiles, and one more brings them there at once. */
  function help() {
    setNews('');
    if (rest.length) {
      move(rest.length);
      return;
    }
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!hint || isStill || hint.path.length === 1) {
      solo.takeHint();
      if (hint) setNews(spell(hint));
      return;
    }
    const [first, ...others] = hint.path;
    pace.current = Math.min(SLOW_STEP_MS, Math.max(FAST_STEP_MS, HINT_MS / hint.path.length));
    const after = slide(size, solo.readMarks(), first);
    moving.current = { marks: after, told: spell(hint) };
    solo.mark(after);
    setRest(others);
  }

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(size)} × ${format(size)}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.moves}: ${format(marks.moves)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  const why: Record<Hint['reason'], string> = {
    tile: ui.whyTile,
    pair: ui.whyPair,
    end: ui.whyEnd,
  };
  /** Where a hint leads, for players who cannot see it. */
  const spell = ({ tiles, goals }: Hint) =>
    tiles.map((tile, index) => `${format(tile)}: ${place(goals[index])}.`).join(' ');
  const isOwn = day === null && !rival;
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  return (
    <section
      ref={fullScreen.ref}
      className={`plate-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="plate-top">
        <button className="plate-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="plate-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="plate-full"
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
      <p className="plate-count">
        {ui.moves}: <strong>{format(marks.moves)}</strong>
      </p>
      {rival && (
        <p className="plate-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="plate-stage">
        <Board
          size={size}
          tiles={marks.tiles}
          hint={hint}
          isDone={isDone}
          ui={ui}
          format={format}
          place={place}
          onPress={press}
        />
      </div>

      {isDone && (
        <div className="plate-result" ref={result} tabIndex={-1}>
          <p className="plate-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="plate-record">{ui.newBest}</p>}
          {rival && (
            <p dir="ltr">
              <span dir="auto">{ui.you}</span> {formatTime(time)}{' '}
              <b>{mine < theirs ? '<' : mine > theirs ? '>' : '='}</b> {formatTime(rival.time)}{' '}
              <span dir="auto">{ui.friend}</span>
            </p>
          )}
          {fewest !== null && (
            <p>
              {ui.fewest}: <strong>{format(fewest)}</strong>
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
          <button className="plate-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="plate-bar">
          <div className="plate-room">
            <p className="plate-news" role="status">
              {hint ? why[hint.reason] : ui.tapHint}
              {hint && <span className="sr-only"> {spell(hint)}</span>}
            </p>
            {room([...Object.values(why), ui.tapHint])}
          </div>
          <span className="plate-said sr-only" role="status">
            {news}
          </span>
          <button className="plate-button is-main" type="button" onClick={help}>
            <IconBulb size={20} aria-hidden="true" />
            <span className="plate-room">
              <span>{hint || rest.length ? ui.fillIn : ui.hint}</span>
              {room([ui.fillIn, ui.hint])}
            </span>
          </button>
        </div>
      )}
      <p className="plate-notice" role="status">
        {notice}
      </p>
      <button className="plate-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="plate-choices" role="group" aria-label={ui.size} dir="ltr">
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            data-size-choice={choice}
            aria-pressed={isOwn && choice === size}
            onClick={() => solo.openKind(kindOf(choice))}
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
