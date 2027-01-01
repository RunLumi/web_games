import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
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
import { Board, Star } from './Board';
import { dailyNumber, packMarks, starBattle } from './puzzle';
import {
  clashesOf,
  CROSS,
  cycle,
  fill,
  kindOf,
  kinds,
  STAR,
  starCount,
  type Hint,
  type Level,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const sizes = kinds.filter(({ level }) => level === 'easy');
const levels: readonly Level[] = ['easy', 'hard'];

/** Invisible room for the longest of some texts, so that nothing moves when the text changes. */
const room = (texts: readonly string[]) =>
  texts.map((text) => <i key={text} data-text={text} aria-hidden="true" />);

export default function App({ lang, ui, next }: AppProps) {
  const solo = useSoloPuzzle(starBattle);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, past, hint, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  /** What the last tap did, for players who cannot see the board. */
  const [news, setNews] = useState('');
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

  useEffect(() => {
    setNotice('');
    setNews('');
  }, [puzzle]);

  // The Hint button goes away at the end, so the focus moves on to the result.
  const wasDone = useRef(false);
  useEffect(() => {
    const isNew = isDone && !wasDone.current;
    wasDone.current = isDone;
    if (!isNew) return;
    // The press that finished the puzzle still has to focus its cell; the result comes after it.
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
        kind: puzzle.kind,
        seed: puzzle.seed,
        size: puzzle.size,
        areas: puzzle.areas,
        marks: packMarks(marks),
        hint,
        hints,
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
    `${ui.row} ${format(Math.floor(cell / puzzle.size) + 1)}, ${ui.column} ${format((cell % puzzle.size) + 1)}`;
  const nameOf = (mark: number) => (mark === STAR ? ui.star : mark === CROSS ? ui.cross : ui.empty);

  function tap(cell: number) {
    const changed = cycle(puzzle, solo.readMarks(), cell);
    solo.mark(changed);
    setNews(`${place(cell)}. ${nameOf(changed[cell])}`);
  }

  function paint(cells: readonly number[], mark: number) {
    solo.mark(fill(solo.readMarks(), cells, mark));
    setNews(`${cells.map(place).join('; ')}. ${nameOf(mark)}`);
  }

  /** Such as 10 × 10 ★★. One star is the usual game, so it is not said. */
  const sizeName = (across: number, stars: number) =>
    `${format(across)} × ${format(across)}${stars > 1 ? ` ${'★'.repeat(stars)}` : ''}`;

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${sizeName(puzzle.size, puzzle.stars)} · ${ui[kinds[puzzle.kind].level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  const why: Record<Hint['reason'], string> = {
    only: ui.whyOnly,
    room: ui.whyRoom,
    group: ui.whyGroup,
    wrong: ui.whyWrong,
  };
  /** Where a hint is, for players who cannot see it. */
  const spell = ({ adds, cells, reason, isStar }: Hint) => {
    const what = reason === 'wrong' ? ui.empty : isStar ? ui.star : ui.cross;
    const because = reason === 'wrong' ? '' : ` ${ui.hint}: ${cells.map(place).join('; ')}.`;
    return `${adds.map(place).join('; ')}. ${what}.${because}`;
  };
  const hasClash = useMemo(() => clashesOf(puzzle, marks).size > 0, [puzzle, marks]);
  const line = hint ? why[hint.reason] : hasClash ? ui.clash : ui.tapHint;
  const { level, size } = kinds[puzzle.kind];
  const isOwn = day === null && !rival;
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  return (
    <section
      ref={fullScreen.ref}
      className={`quilt-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="quilt-top">
        <button className="quilt-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="quilt-count">
          <Star />
          <span className="sr-only">{ui.stars}: </span>
          {format(starCount(marks))}/{format(puzzle.solution.length)}
        </span>
        <span className="quilt-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="quilt-full"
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
        <p className="quilt-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="quilt-stage">
        <Board
          puzzle={puzzle}
          marks={marks}
          hint={hint}
          isDone={isDone}
          ui={ui}
          format={format}
          onTap={tap}
          onPaint={paint}
        />
      </div>

      {isDone && (
        <div className="quilt-result" ref={result} tabIndex={-1}>
          <p className="quilt-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="quilt-record">{ui.newBest}</p>}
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
          <button className="quilt-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="quilt-bar">
          <div className="quilt-room">
            <p className="quilt-news" role="status">
              {line}
              {hint && <span className="sr-only"> {spell(hint)}</span>}
            </p>
            {room([...Object.values(why), ui.clash, ui.tapHint])}
          </div>
          <span className="quilt-said sr-only" role="status">
            {news}
          </span>
          <div className="quilt-actions">
            <button
              className="quilt-button"
              type="button"
              aria-disabled={!past.length}
              data-early-tap="ignore"
              onClick={() => {
                setNews(ui.undo);
                solo.undo();
              }}
            >
              <IconArrowBackUp size={22} aria-hidden="true" />
              <span>{ui.undo}</span>
            </button>
            <button
              className="quilt-button is-main"
              type="button"
              onClick={() => {
                setNews('');
                solo.takeHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span className="quilt-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="quilt-notice" role="status">
        {notice}
      </p>
      <button className="quilt-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="quilt-choices" role="group" aria-label={ui.size} dir="ltr">
        {sizes.map((shape) => (
          <button
            key={shape.size}
            type="button"
            data-size-choice={shape.size}
            aria-pressed={isOwn && shape.size === size}
            onClick={() => solo.openKind(kindOf(shape.size, level))}
          >
            {format(shape.size)}×{/* Digits of some fonts are too wide for one line here. */}
            <wbr />
            {format(shape.size)}
            {shape.stars > 1 && (
              <span aria-label={`${ui.stars}: ${format(shape.stars)}`} role="img">
                {'★'.repeat(shape.stars)}
              </span>
            )}
          </button>
        ))}
      </div>
      <div className="quilt-choices" role="group" aria-label={ui.level}>
        {levels.map((choice) => (
          <button
            key={choice}
            type="button"
            data-level-choice={choice}
            aria-pressed={isOwn && choice === level}
            onClick={() => solo.openKind(kindOf(size, choice))}
          >
            {ui[choice]}
          </button>
        ))}
      </div>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </section>
  );
}
