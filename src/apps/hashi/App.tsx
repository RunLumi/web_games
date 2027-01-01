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
import { Board } from './Board';
import { dailyNumber, hashi, packBridges } from './puzzle';
import { cycle, isApart, kindOf, kinds, type Hint, type Level } from './rules';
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
  const solo = useSoloPuzzle(hashi);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks: bridges, past, hint, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  /** What the last tap did, when the board alone does not say it. */
  const [news, setNews] = useState<{ text: string; isSeen: boolean } | null>(null);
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
    setNews(null);
  }, [puzzle]);

  // The Hint button goes away at the end, so the focus moves on to the result.
  const wasDone = useRef(false);
  useEffect(() => {
    const isNew = isDone && !wasDone.current;
    wasDone.current = isDone;
    if (!isNew) return;
    // The press that finished the puzzle still has to focus its island; the result comes after it.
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
        islands: puzzle.islands,
        links: puzzle.links,
        bridges: packBridges(bridges),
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

  const place = (island: number) => {
    const { row, column } = puzzle.islands[island];
    return `${ui.row} ${format(row + 1)}, ${ui.column} ${format(column + 1)}`;
  };
  const span = (link: number) => `${place(puzzle.links[link].from)} – ${place(puzzle.links[link].to)}`;

  function build(link: number) {
    const changed = cycle(puzzle, solo.readMarks(), link);
    if (!changed) {
      setNews({ text: ui.blocked, isSeen: true });
      return;
    }
    solo.mark(changed);
    setNews({ text: `${span(link)}. ${ui.bridges}: ${format(changed[link])}`, isSeen: false });
  }

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(puzzle.width)} × ${format(puzzle.height)} · ${ui[kinds[puzzle.kind].level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  const why: Record<Hint['reason'], string> = {
    all: ui.whyAll,
    most: ui.whyMost,
    group: ui.whyGroup,
    wrong: ui.whyWrong,
  };
  /** Where a hint is, for players who cannot see it. */
  const spell = ({ adds }: Hint) =>
    adds
      .map(({ link, count }) => `${span(link)}. ${ui.bridges}: ${format(bridges[link] + count)}`)
      .join('; ');
  const line = hint
    ? why[hint.reason]
    : isApart(puzzle, bridges)
      ? ui.apart
      : news?.isSeen
        ? news.text
        : ui.tapHint;
  const { level, width } = kinds[puzzle.kind];
  const isOwn = day === null && !rival;
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  return (
    <section
      ref={fullScreen.ref}
      className={`lake-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="lake-top">
        <button className="lake-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="lake-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="lake-full"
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
        <p className="lake-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="lake-stage">
        <Board
          puzzle={puzzle}
          bridges={bridges}
          hint={hint}
          isDone={isDone}
          ui={ui}
          format={format}
          onBuild={build}
        />
      </div>

      {isDone && (
        <div className="lake-result" ref={result} tabIndex={-1}>
          <p className="lake-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="lake-record">{ui.newBest}</p>}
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
          <button className="lake-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="lake-bar">
          <div className="lake-room">
            <p className="lake-news" role="status">
              {line}
              {hint && <span className="sr-only"> {spell(hint)}</span>}
            </p>
            {room([...Object.values(why), ui.apart, ui.blocked, ui.tapHint])}
          </div>
          <span className="lake-said sr-only" role="status">
            {news?.isSeen === false && news.text}
          </span>
          <div className="lake-actions">
            <button
              className="lake-button"
              type="button"
              aria-disabled={!past.length}
              data-early-tap="ignore"
              onClick={() => {
                setNews({ text: ui.undo, isSeen: false });
                solo.undo();
              }}
            >
              <IconArrowBackUp size={22} aria-hidden="true" />
              <span>{ui.undo}</span>
            </button>
            <button
              className="lake-button is-main"
              type="button"
              onClick={() => {
                setNews(null);
                solo.takeHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span className="lake-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="lake-notice" role="status">
        {notice}
      </p>
      <button className="lake-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="lake-choices" role="group" aria-label={ui.size} dir="ltr">
        {sizes.map((shape) => (
          <button
            key={shape.width}
            type="button"
            data-size-choice={shape.width}
            aria-pressed={isOwn && shape.width === width}
            onClick={() => solo.openKind(kindOf(shape.width, level))}
          >
            {format(shape.width)}×{/* Digits of some fonts are too wide for one line here. */}
            <wbr />
            {format(shape.height)}
          </button>
        ))}
      </div>
      <div className="lake-choices" role="group" aria-label={ui.level}>
        {levels.map((choice) => (
          <button
            key={choice}
            type="button"
            data-level-choice={choice}
            aria-pressed={isOwn && choice === level}
            onClick={() => solo.openKind(kindOf(width, choice))}
          >
            {ui[choice]}
          </button>
        ))}
      </div>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </section>
  );
}
