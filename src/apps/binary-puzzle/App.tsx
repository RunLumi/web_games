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
import { binaryPuzzle, dailyNumber, packMarks } from './puzzle';
import { clashesOf, kindOf, kinds, write, type Hint, type Level } from './rules';
import type { Bit } from './solver';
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
  const solo = useSoloPuzzle(binaryPuzzle);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, past, hint, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  /** What the last tap did, for players who cannot see it. */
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
    // The press that finished the puzzle still has to focus its button; the result comes after it.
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

  const { size } = puzzle;
  const { level } = kinds[puzzle.kind];
  const clashes = useMemo(() => clashesOf(puzzle, marks), [puzzle, marks]);
  const place = (cell: number) =>
    `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`;

  function put(cell: number, bit: Bit) {
    if (isDone) return;
    const before = solo.readMarks();
    const after = write(puzzle, before, cell, bit);
    if (after === before) return;
    solo.mark(after);
    const isBroken = clashesOf(puzzle, after).has(cell);
    setNews(`${place(cell)}. ${bit < 0 ? ui.empty : bit}.${isBroken ? ` ${ui.clash}` : ''}`);
  }

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(size)} × ${format(size)} · ${ui[kinds[puzzle.kind].level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  const why: Record<Hint['reason'], string> = {
    pair: ui.whyPair,
    gap: ui.whyGap,
    full: ui.whyFull,
    line: ui.whyLine,
    twin: ui.whyTwin,
    wrong: ui.whyWrong,
  };
  /** Where a hint is, for players who cannot see it. */
  const spell = ({ cell, bit }: Hint) => `${place(cell)}: ${bit < 0 ? ui.empty : bit}`;
  /** The whole row or column that a reason is about, for players who cannot see it. */
  const spellLine = ({ reason, cells: [one, two] }: Hint) => {
    if (two === undefined || !['full', 'line', 'twin'].includes(reason)) return '';
    const isRow = Math.floor(one / size) === Math.floor(two / size);
    const at = isRow ? Math.floor(one / size) : one % size;
    return ` ${isRow ? ui.row : ui.column} ${format(at + 1)}.`;
  };
  const isOwn = day === null && !rival;
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  return (
    <section
      ref={fullScreen.ref}
      className={`punch-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="punch-top">
        <button className="punch-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="punch-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="punch-full"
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
        <p className="punch-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="punch-stage">
        <Board
          puzzle={puzzle}
          marks={marks}
          hint={hint}
          isDone={isDone}
          ui={ui}
          clashes={clashes}
          place={place}
          onWrite={put}
        />
      </div>

      {isDone && (
        <div className="punch-result" ref={result} tabIndex={-1}>
          <p className="punch-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="punch-record">{ui.newBest}</p>}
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
          <button className="punch-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="punch-bar">
          <div className="punch-room">
            <p className="punch-news">
              {hint ? why[hint.reason] : clashes.size ? ui.clash : ui.tapHint}
            </p>
            {room([...Object.values(why), ui.clash, ui.tapHint])}
          </div>
          <span className="punch-said sr-only" role="status">
            {hint ? `${why[hint.reason]}${spellLine(hint)} ${spell(hint)}` : news}
          </span>
          <div className="punch-actions">
            <button
              className="punch-button"
              type="button"
              aria-disabled={!past.length}
              data-early-tap="ignore"
              onClick={() => {
                if (!past.length) return;
                // The same text twice in a row would not be read out again.
                setNews(news === ui.undo ? `${ui.undo}\u00a0` : ui.undo);
                solo.undo();
              }}
            >
              <IconArrowBackUp size={22} aria-hidden="true" />
              <span>{ui.undo}</span>
            </button>
            <button
              className="punch-button is-main"
              type="button"
              onClick={() => {
                setNews(hint ? spell(hint) : '');
                solo.takeHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span className="punch-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="punch-notice" role="status">
        {notice}
      </p>
      <button className="punch-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="punch-choices" role="group" aria-label={ui.size} dir="ltr">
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
          </button>
        ))}
      </div>
      <div className="punch-choices" role="group" aria-label={ui.level}>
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
