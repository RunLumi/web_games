import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBackspace,
  IconBulb,
  IconCalendar,
  IconPencil,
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
import { dailyNumber, futoshiki, packMarks } from './puzzle';
import {
  clashesOf,
  kindOf,
  kinds,
  toggleNote,
  write,
  type Hint,
  type Level,
  type Marks,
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
  const solo = useSoloPuzzle(futoshiki);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, past, hint, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  /** What the last tap did, for players who cannot see it. */
  const [news, setNews] = useState('');
  /** It belongs to one puzzle, so that another one never starts with a cell it may not have. */
  const [choice, setChoice] = useState<{ puzzle: Puzzle; cell: number } | null>(null);
  const chosen = choice?.puzzle === puzzle ? choice.cell : null;
  const [isNoting, setIsNoting] = useState(false);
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
  useEffect(() => {
    if (hint) setChoice({ puzzle, cell: hint.cell });
  }, [hint, puzzle]);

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
        chosen,
        isNoting,
        hint: hint && { reason: hint.reason, cell: hint.cell, digit: hint.digit, cells: hint.cells },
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

  const { size, signs } = puzzle;
  const { level } = kinds[puzzle.kind];
  const keys = Array.from({ length: size }, (_, index) => index + 1);
  const clashes = useMemo(() => clashesOf(puzzle, marks), [puzzle, marks]);
  const isClash = clashes.cells.size + clashes.signs.size > 0;
  const place = (cell: number) =>
    `${ui.row} ${format(Math.floor(cell / size) + 1)}, ${ui.column} ${format((cell % size) + 1)}`;

  function put(digit: number, isNote: boolean) {
    if (chosen === null) return;
    const before: Marks = solo.readMarks();
    const isSmall = isNote && digit > 0;
    const after = isSmall ? toggleNote(before, chosen, digit) : write(puzzle, before, chosen, digit);
    if (packMarks(after) === packMarks(before)) return;
    solo.mark(after);
    const now = clashesOf(puzzle, after);
    const isBroken =
      now.cells.has(chosen) ||
      [...now.signs].some((sign) => signs[sign].low === chosen || signs[sign].high === chosen);
    const written = isSmall ? `${ui.notes}: ${format(digit)}` : format(after.digits[chosen]);
    setNews(`${place(chosen)}. ${written}.${isBroken && !isSmall ? ` ${ui.clash}` : ''}`);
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
    last: ui.whyLast,
    sign: ui.whySign,
    place: ui.whyPlace,
    pair: ui.whyPair,
    wrong: ui.whyWrong,
  };
  /** Where a hint is, for players who cannot see it. */
  const spell = ({ cell, digit }: Hint) => `${place(cell)}${digit ? `: ${format(digit)}` : ''}`;
  const isOwn = day === null && !rival;
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  return (
    <section
      ref={fullScreen.ref}
      className={`stone-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="stone-top">
        <button className="stone-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="stone-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        <button
          className="stone-full"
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
        <p className="stone-rival">
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}

      <div className="stone-stage">
        <Board
          puzzle={puzzle}
          marks={marks}
          hint={hint}
          isDone={isDone}
          chosen={chosen}
          ui={ui}
          format={format}
          clashes={clashes}
          place={place}
          onChoose={(cell) => setChoice({ puzzle, cell })}
          onWrite={(digit, isNote) => put(digit, isNote || isNoting)}
        />
      </div>

      {isDone && (
        <div className="stone-result" ref={result} tabIndex={-1}>
          <p className="stone-solved">
            <strong>{ui.solved}</strong> {formatTime(time)}
          </p>
          {game.isNewBest && <p className="stone-record">{ui.newBest}</p>}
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
          <button className="stone-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="stone-bar">
          <div className="stone-room">
            <p className="stone-news">{hint ? why[hint.reason] : isClash ? ui.clash : ui.tapHint}</p>
            {room([...Object.values(why), ui.clash, ui.tapHint])}
          </div>
          <span className="stone-said sr-only" role="status">
            {hint ? `${why[hint.reason]} ${spell(hint)}` : news}
          </span>
          <div
            className="stone-keys"
            dir="ltr"
            style={{ '--keys': size > 5 ? 4 : size + 1 } as CSSProperties}
          >
            {keys.map((digit) => (
              <button
                key={digit}
                type="button"
                data-key={digit}
                data-early-tap="ignore"
                onClick={() => put(digit, isNoting)}
              >
                {format(digit)}
              </button>
            ))}
            <button
              type="button"
              data-key="0"
              data-early-tap="ignore"
              aria-label={ui.erase}
              title={ui.erase}
              onClick={() => put(0, false)}
            >
              <IconBackspace size={24} aria-hidden="true" />
            </button>
          </div>
          <div className="stone-actions">
            <button
              className="stone-button"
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
              className="stone-button stone-pencil"
              type="button"
              aria-pressed={isNoting}
              onClick={() => setIsNoting(!isNoting)}
            >
              <IconPencil size={20} aria-hidden="true" />
              <span>{ui.notes}</span>
            </button>
            <button
              className="stone-button is-main"
              type="button"
              onClick={() => {
                setNews(hint ? spell(hint) : '');
                solo.takeHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span className="stone-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="stone-notice" role="status">
        {notice}
      </p>
      <button className="stone-button" type="button" onClick={solo.openNew}>
        <IconRefresh size={20} aria-hidden="true" />
        <span>{ui.newGame}</span>
      </button>
      <div className="stone-choices" role="group" aria-label={ui.size} dir="ltr">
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
      <div className="stone-choices" role="group" aria-label={ui.level}>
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
