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
import { Board, Tent } from './Board';
import { dailyNumber, packMarks, tentsAndTrees } from './puzzle';
import {
  applyHint,
  clashesOf,
  cycle,
  EMPTY,
  fill,
  GRASS,
  kindOf,
  kinds,
  ruledOut,
  TENT,
  tentsOf,
  type Hint,
  type Level,
  type Marks,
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
  const solo = useSoloPuzzle(tentsAndTrees);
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
        trees: puzzle.trees,
        counts: puzzle.counts,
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
  const nameOf = (mark: number) => (mark === TENT ? ui.tent : mark === GRASS ? ui.grass : ui.empty);

  /** What is in a cell, and whether it breaks a rule. */
  const tell = (after: Marks, cell: number) => {
    const isGrass = after[cell] === EMPTY && ruledOut(puzzle, after).has(cell);
    const isBroken = clashesOf(puzzle, after).has(cell);
    return `${nameOf(isGrass ? GRASS : after[cell])}.${isBroken ? ` ${ui.clash}` : ''}`;
  };

  function tap(cell: number) {
    const before = solo.readMarks();
    // What a hint shows is on the board to see already, so a tap takes it as it is.
    const changed = hint?.adds.includes(cell)
      ? applyHint(before, { ...hint, adds: [cell] })
      : cycle(puzzle, before, cell);
    if (changed === before) return;
    solo.mark(changed);
    setNews(`${place(cell)}. ${tell(changed, cell)}`);
  }

  function paint(cells: readonly number[], mark: number) {
    const changed = fill(puzzle, solo.readMarks(), cells, mark);
    solo.mark(changed);
    const what = cells.length === 1 ? tell(changed, cells[0]) : nameOf(mark);
    setNews(`${cells.map(place).join('; ')}. ${what}`);
  }

  function undo() {
    if (!past.length) return;
    const before = solo.readMarks();
    solo.undo();
    const after = solo.readMarks();
    const changed = [...after.keys()].filter((cell) => after[cell] !== before[cell]);
    // The same text twice in a row would not be read out again, so it says what is there now.
    setNews(`${ui.undo}. ${changed.map((cell) => `${place(cell)}. ${tell(after, cell)}`).join(' ')}`);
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
    tree: ui.whyTree,
    rest: ui.whyRest,
    taken: ui.whyTaken,
    corner: ui.whyCorner,
    must: ui.whyMust,
    room: ui.whyRoom,
    wrong: ui.whyWrong,
  };
  /** Where a hint is, for players who cannot see it. */
  const spell = ({ adds, cells, reason, isTent, line }: Hint) => {
    const what = reason === 'wrong' ? ui.empty : isTent ? ui.tent : ui.grass;
    const { size } = puzzle;
    const because =
      reason === 'wrong'
        ? ''
        : line === null
          ? `${ui.tree}: ${cells.map(place).join('; ')}. `
          : `${line < size ? ui.row : ui.column} ${format((line % size) + 1)}. `;
    return `${because}${adds.map(place).join('; ')}: ${what}.`;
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
      className={`camp-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="camp-top">
        <button className="camp-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="camp-count">
          <Tent />
          <span className="sr-only">{ui.tents}: </span>
          {format(tentsOf(marks).length)}/{format(puzzle.solution.length)}
        </span>
        <span className="camp-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="camp-full"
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
        <p className="camp-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="camp-stage">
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
        <div className="camp-result" ref={result} tabIndex={-1}>
          <p className="camp-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="camp-record">{ui.newBest}</p>}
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
          <button className="camp-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="camp-bar">
          <div className="camp-room">
            <p className="camp-news" role="status">
              {line}
              {hint && <span className="sr-only"> {spell(hint)}</span>}
            </p>
            {room([...Object.values(why), ui.clash, ui.tapHint])}
          </div>
          <span className="camp-said sr-only" role="status">
            {news}
          </span>
          <div className="camp-actions">
            <button
              className="camp-button"
              type="button"
              aria-disabled={!past.length}
              data-early-tap="ignore"
              onClick={undo}
            >
              <IconArrowBackUp size={22} aria-hidden="true" />
              <span>{ui.undo}</span>
            </button>
            <button
              className="camp-button is-main"
              type="button"
              onClick={() => {
                setNews('');
                solo.takeHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span className="camp-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="camp-notice" role="status">
        {notice}
      </p>
      <button className="camp-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="camp-choices" role="group" aria-label={ui.size} dir="ltr">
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
      <div className="camp-choices" role="group" aria-label={ui.level}>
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
