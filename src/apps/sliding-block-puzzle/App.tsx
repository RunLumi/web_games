import { useEffect, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBulb,
  IconCalendar,
  IconPlayerSkipBack,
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
import { dailyNumber, levels, packMarks, slidingBlockPuzzle } from './puzzle';
import { movesOf, RED, slide, startMarks, takeBack, type Hint, type Marks } from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

/** Invisible room for the longest of some texts, so that nothing moves when the text changes. */
const room = (texts: readonly string[]) =>
  texts.map((text) => <i key={text} data-text={text} aria-hidden="true" />);

export default function App({ lang, ui, next }: AppProps) {
  const solo = useSoloPuzzle(slidingBlockPuzzle);
  const { game, isReady, isToday, streak } = solo;
  const { puzzle, marks, hint, hints, isDone, day, rival } = game;
  const { boats, fewest } = puzzle;
  const moves = movesOf(marks);
  const level = levels[puzzle.kind];
  const [notice, setNotice] = useState('');
  /** What the last move did, for players who cannot see the board. */
  const [news, setNews] = useState('');
  const fullScreen = useGameFullscreen();
  const result = useRef<HTMLDivElement | null>(null);
  useEarlyTaps();
  const { format } = gameNumberFormatter(lang);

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
    // The press that freed the boat still has to focus it; the result comes after it.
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
        level,
        kind: puzzle.kind,
        seed: puzzle.seed,
        boats,
        places: marks.places,
        marks: packMarks(marks),
        moves,
        fewest,
        hint,
        hints,
        daily: day === null ? null : dailyNumber(day),
        streak,
        rival,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = solo.skipTime;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  /** The name of a boat and the cells where it lies, or would lie. */
  function nameOf(index: number, place = marks.places[index]) {
    const { isAcross, line, length } = boats[index];
    const name = index === RED ? ui.redBoat : `${ui.boat} ${format(index)}`;
    const cells = `${format(place + 1)}–${format(place + length)}`;
    return isAcross
      ? `${name}. ${ui.row} ${format(line + 1)}, ${ui.column} ${cells}`
      : `${name}. ${ui.row} ${cells}, ${ui.column} ${format(line + 1)}`;
  }

  function play(after: Marks, told: string) {
    if (after === solo.readMarks()) return;
    solo.mark(after);
    setNews(told);
  }

  function undo() {
    const before = solo.readMarks();
    const last = before.trail.at(-1);
    if (last) play(takeBack(before), nameOf(...last));
  }

  /** The first press explains a move, the second one makes it. */
  function help() {
    setNews(hint ? nameOf(hint.boat, hint.to) : '');
    solo.takeHint();
  }

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      ui[level],
      `${ui.moves}: ${format(moves)}`,
      `${ui.fewest}: ${format(fewest)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  const why: Record<Hint['reason'], string> = {
    out: ui.whyOut,
    way: ui.whyWay,
    room: ui.whyRoom,
    pass: ui.whyPass,
  };
  const isOwn = day === null && !rival;
  const theirs = rival?.turns ?? 0;

  return (
    <section
      ref={fullScreen.ref}
      className={`lock-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="lock-top">
        <button className="lock-daily" type="button" aria-pressed={isToday} onClick={solo.openDaily}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <button
          className="lock-full"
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
      <p className="lock-count">
        <span>
          {ui.moves}: <strong className="lock-moves">{format(moves)}</strong>
        </span>{' '}
        <span>
          {ui.fewest}: <strong>{format(fewest)}</strong>
        </span>
      </p>
      {rival && (
        <p className="lock-rival">
          {ui.friend}: {ui.moves} <strong>{format(theirs)}</strong> · {ui.hints} {format(rival.hints)}
        </p>
      )}

      <div className="lock-stage">
        <Board
          boats={boats}
          places={marks.places}
          hint={hint}
          isDone={isDone}
          label={ui.boardLabel}
          nameOf={(index) => nameOf(index)}
          onSlide={(boat, place) =>
            play(slide(boats, solo.readMarks(), boat, place), nameOf(boat, place))
          }
        />
      </div>

      {isDone && (
        <div className="lock-result" ref={result} tabIndex={-1}>
          <p className="lock-solved">
            <strong>{ui.solved}</strong> {ui.moves}: {format(moves)}
          </p>
          {moves === fewest && !hints && <p className="lock-perfect">{ui.perfect}</p>}
          {rival && (
            <p dir="ltr">
              <span dir="auto">{ui.you}</span> {format(moves)}{' '}
              <b>{moves < theirs ? '<' : moves > theirs ? '>' : '='}</b> {format(theirs)}{' '}
              <span dir="auto">{ui.friend}</span>
            </p>
          )}
          <p>
            {ui.hints}: {format(hints)}
          </p>
          {day !== null && (
            <p>
              {ui.dayStreak}: <strong>{format(streak)}</strong>. {isToday && ui.nextDaily}
            </p>
          )}
          <button className="lock-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a tall board is scrolled. */}
      {!isDone && (
        <div className="lock-bar">
          <div className="lock-room">
            <p className="lock-news" role="status">
              {hint ? why[hint.reason] : ui.tapHint}
              {hint && (
                <span className="sr-only">
                  {' '}
                  {nameOf(hint.boat)} → {nameOf(hint.boat, hint.to)}.{' '}
                  {hint.reason === 'room' && nameOf(hint.helps)}
                </span>
              )}
            </p>
            {room([...Object.values(why), ui.tapHint])}
          </div>
          <span className="lock-said sr-only" role="status">
            {news}
          </span>
          <div className="lock-tools">
            <button className="lock-button" type="button" disabled={!marks.trail.length} onClick={undo}>
              <IconArrowBackUp size={20} aria-hidden="true" />
              <span>{ui.undo}</span>
            </button>
            <button className="lock-button is-main" type="button" onClick={help}>
              <IconBulb size={20} aria-hidden="true" />
              <span className="lock-room">
                <span>{hint ? ui.fillIn : ui.hint}</span>
                {room([ui.fillIn, ui.hint])}
              </span>
            </button>
          </div>
        </div>
      )}
      <p className="lock-notice" role="status">
        {notice}
      </p>
      <div className="lock-more">
        {!isDone && (
          <button
            className="lock-button"
            type="button"
            disabled={!moves}
            onClick={() => play(startMarks(puzzle), '')}
          >
            <IconPlayerSkipBack size={20} aria-hidden="true" />
            <span>{ui.restart}</span>
          </button>
        )}
        <button className="lock-button" type="button" onClick={solo.openNew}>
          <IconRefresh size={20} aria-hidden="true" />
          <span>{ui.newGame}</span>
        </button>
      </div>
      <div className="lock-choices" role="group" aria-label={ui.level}>
        {levels.map((choice, kind) => (
          <button
            key={choice}
            type="button"
            data-level-choice={choice}
            aria-pressed={isOwn && kind === puzzle.kind}
            onClick={() => solo.openKind(kind)}
          >
            {ui[choice]}
          </button>
        ))}
      </div>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </section>
  );
}
