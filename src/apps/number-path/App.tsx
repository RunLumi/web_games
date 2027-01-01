import { useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconCalendar,
  IconRefresh,
  IconShare3,
  IconTrash,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useSoloPuzzle } from '../../lib/game/use-solo-puzzle';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { cellsOf, edgeBetween, viewOf, type Lines } from './grid';
import { dailyNumber, numberPath } from './puzzle';
import {
  clashesOf,
  draw,
  erase,
  kindOf,
  kinds,
  noLines,
  packLines,
  reached,
  type Hint,
  type Level,
  type Puzzle,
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
  const solo = useSoloPuzzle(numberPath);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks: lines, past, hint, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  /** What the last tap did, for players who cannot see it. */
  const [news, setNews] = useState('');
  /** It belongs to one puzzle, so that another one never starts with a cell it may not have. */
  const [choice, setChoice] = useState<{ puzzle: Puzzle; cell: number } | null>(null);
  const chosen = choice?.puzzle === puzzle ? choice.cell : null;
  /** The last try to draw a line failed. */
  const [isBlocked, setIsBlocked] = useState(false);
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
    setIsBlocked(false);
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
        lines: packLines(lines),
        reached: reached(puzzle, lines),
        chosen,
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
  const choose = (cell: number | null) => setChoice(cell === null ? null : { puzzle, cell });

  /** Put lines on the board and say what happened. Null means that no line can be there. */
  function change(after: Lines | null, to: number, isSameTurn = false): boolean {
    setIsBlocked(after === null);
    if (after === null) {
      setNews(ui.blocked);
      return false;
    }
    solo.mark(after, isSameTurn);
    const isClash = clashesOf(puzzle, after).size > 0;
    const count = `${ui.squares}: ${format(reached(puzzle, after))} / ${format(puzzle.numbers.length)}`;
    setNews(`${place(to)}. ${count}.${isClash ? ` ${ui.order}` : ''}`);
    return true;
  }

  // One drag is one turn, so Undo takes all of it back.
  const hasDrawn = useRef(false);
  function dragTo(from: number, to: number, drag: { start: number; isFirst: boolean }): number {
    if (drag.isFirst) hasDrawn.current = false;
    const now = solo.readMarks();
    const edge = edgeBetween(puzzle.size, from, to);
    if (edge !== null && now[edge]) {
      // Going back from the end of a line takes it away. Elsewhere the finger only follows it.
      const isEnd = viewOf(puzzle, now).degrees[from] === 1;
      // The way from 1 along a line that is there must not rub it out.
      const isStart = from === drag.start && puzzle.numbers[from] === 1;
      if (isEnd && !isStart) {
        change(erase(now, edge), to, hasDrawn.current);
        hasDrawn.current = true;
      }
    } else if (change(draw(puzzle, now, from, to), to, hasDrawn.current)) hasDrawn.current = true;
    else return from;
    choose(to);
    return to;
  }

  function toggle(from: number, to: number) {
    const now = solo.readMarks();
    const edge = edgeBetween(puzzle.size, from, to);
    const isThere = edge !== null && now[edge];
    change(isThere ? erase(now, edge) : draw(puzzle, now, from, to), to);
    choose(to);
  }

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${format(puzzle.size)} × ${format(puzzle.size)} · ${ui[kinds[puzzle.kind].level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  const why: Record<Hint['reason'], string> = {
    ways: ui.whyWays,
    early: ui.whyEarly,
    order: ui.whyOrder,
    trap: ui.whyTrap,
    wrong: ui.whyWrong,
  };
  /** Where a hint is, for players who cannot see it: the stuck squares first, as in the sentence. */
  const spell = ({ reason, cell, edges, because }: Hint) => {
    if (reason === 'wrong') return cellsOf(puzzle.size, edges[0])!.map(place).join(' – ');
    return [...because.map(place), `${ui.hint}: ${place(cell)}`].join('. ');
  };
  const isClash = useMemo(() => clashesOf(puzzle, lines).size > 0, [puzzle, lines]);
  const message = hint ? why[hint.reason] : isBlocked ? ui.blocked : isClash ? ui.order : ui.tapHint;
  const { level, size } = kinds[puzzle.kind];
  const isOwn = day === null && !rival;
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  return (
    <section
      ref={fullScreen.ref}
      className={`wire-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="wire-top">
        <button className="wire-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span
          className="wire-count"
          dir="ltr"
          role="img"
          aria-label={`${ui.squares}: ${format(reached(puzzle, lines))} / ${format(puzzle.numbers.length)}`}
        >
          {format(reached(puzzle, lines))}/{format(puzzle.numbers.length)}
        </span>
        <span className="wire-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="wire-full"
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
        <p className="wire-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="wire-stage">
        <Board
          puzzle={puzzle}
          lines={lines}
          hint={hint}
          isDone={isDone}
          chosen={chosen}
          ui={ui}
          format={format}
          readLines={solo.readMarks}
          onChoose={choose}
          onDrag={dragTo}
          onToggle={toggle}
        />
      </div>

      {isDone && (
        <div className="wire-result" ref={result} tabIndex={-1}>
          <p className="wire-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="wire-record">{ui.newBest}</p>}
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
          <button className="wire-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="wire-bar">
          <div className="wire-room">
            <p className="wire-news">{message}</p>
            {room([...Object.values(why), ui.blocked, ui.order, ui.tapHint])}
          </div>
          <span className="wire-said sr-only" role="status">
            {hint ? `${why[hint.reason]} ${spell(hint)}` : news}
          </span>
          <div className="wire-actions">
            <button
              className="wire-button"
              type="button"
              aria-disabled={!past.length}
              data-early-tap="ignore"
              onClick={() => {
                if (!past.length) return;
                // The same text twice in a row would not be read out again.
                setNews(news === ui.undo ? `${ui.undo}\u00a0` : ui.undo);
                setIsBlocked(false);
                hasDrawn.current = false;
                solo.undo();
              }}
            >
              <IconArrowBackUp size={22} aria-hidden="true" />
              <span>{ui.undo}</span>
            </button>
            <button
              className="wire-button"
              type="button"
              aria-disabled={!lines.includes(true)}
              data-early-tap="ignore"
              onClick={() => {
                if (!lines.includes(true)) return;
                setIsBlocked(false);
                setNews(ui.clear);
                hasDrawn.current = false;
                solo.mark(noLines(puzzle));
              }}
            >
              <IconTrash size={20} aria-hidden="true" />
              <span>{ui.clear}</span>
            </button>
            <button
              className="wire-button is-main"
              type="button"
              onClick={() => {
                setIsBlocked(false);
                setNews(hint ? spell(hint) : '');
                hasDrawn.current = false;
                solo.takeHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span className="wire-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="wire-notice" role="status">
        {notice}
      </p>
      <button className="wire-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="wire-choices" role="group" aria-label={ui.size} dir="ltr">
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
      <div className="wire-choices" role="group" aria-label={ui.level}>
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
