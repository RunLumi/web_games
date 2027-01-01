import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBackspace,
  IconBulb,
  IconCalendar,
  IconCheck,
  IconLockPassword,
  IconRefresh,
  IconShare3,
  IconX,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useSoloPuzzle } from '../../lib/game/use-solo-puzzle';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Entry } from './Entry';
import { colorNames } from './Piece';
import { codeBreaker, dailyNumber, madeFragment, packMarks } from './puzzle';
import { Pegs, Rows } from './Rows';
import {
  check,
  cluesOf,
  emptyDraft,
  isCode,
  kindOf,
  kinds,
  possibleCodes,
  put,
  type Answer,
  type Draft,
  type Level,
  type Marks,
  type Reason,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const levels: readonly Level[] = ['easy', 'medium', 'hard', 'digits'];
/** A shared result shows at most so many rows of dots. */
const MAX_SHARED_ROWS = 12;
const dotsOf = ({ placed, misplaced }: Answer) => '⚫'.repeat(placed) + '⚪'.repeat(misplaced) || '➖';

/** Invisible room for the longest of some texts, so that nothing moves when the text changes. */
const room = (texts: readonly string[]) =>
  texts.map((text) => <i key={text} data-text={text} aria-hidden="true" />);

export default function App({ lang, ui, next }: AppProps) {
  const solo = useSoloPuzzle(codeBreaker);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, hint, hints, isDone, day, rival } = game;
  const { kind } = puzzle;
  const { level, symbols } = kinds[kind];
  const [notice, setNotice] = useState('');
  /** What the last tap did, for players who cannot see it. */
  const [news, setNews] = useState('');
  /** The place a player has tapped. Otherwise the first empty one is filled. */
  const [chosen, setChosen] = useState<number | null>(null);
  /** The code that the player makes for a friend, or null during a game. */
  const [made, setMade] = useState<Draft | null>(null);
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
  const nameOf = (symbol: number) => (level === 'digits' ? format(symbol) : ui[colorNames[symbol]]);

  const { guesses } = marks;
  const clues = useMemo(() => cluesOf(puzzle, guesses), [puzzle, guesses]);
  const possible = useMemo(() => possibleCodes(kind, clues).length, [kind, clues]);
  /** A code that a hint shows stands in the row, so it can be checked or changed like any other. */
  const shownCode = hint?.reason === 'code' ? hint.code : null;
  const draft = made ?? shownCode ?? marks.draft;
  const firstEmpty = draft.indexOf(null);
  const active = chosen ?? (firstEmpty < 0 ? null : firstEmpty);
  const isFull = isCode(kind, draft);

  useEffect(() => {
    setNotice('');
    setNews('');
    setChosen(null);
    setMade(null);
  }, [puzzle]);

  function openMaking() {
    setNotice('');
    setNews(ui.makeHint);
    setChosen(null);
    setMade(emptyDraft(kind));
  }
  function closeMaking() {
    setNotice('');
    setNews('');
    setChosen(null);
    setMade(null);
  }
  // The button that was pressed goes away, so the focus moves to what comes instead.
  const isMaking = made !== null;
  const wasMaking = useRef(false);
  const section = fullScreen.ref;
  useEffect(() => {
    const isChanged = isMaking !== wasMaking.current;
    wasMaking.current = isMaking;
    if (!isChanged) return;
    const next = isMaking ? '[data-place="0"]' : '[data-make]';
    section.current?.querySelector<HTMLElement>(next)?.focus({ preventScroll: true });
  }, [isMaking, section]);

  // The keys go away at the end, so the focus moves on to the result.
  const wasDone = useRef(false);
  useEffect(() => {
    const isNew = isDone && !wasDone.current;
    wasDone.current = isDone;
    if (!isNew) return;
    // The press that finished the game still has to focus its button; the result comes after it.
    const timer = window.setTimeout(() => {
      result.current?.focus({ preventScroll: true });
      result.current?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isDone]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: !isReady ? 'starting' : made ? 'making' : isDone ? 'solved' : 'playing',
        kind,
        seed: puzzle.seed,
        marks: packMarks(marks),
        answers: clues.map(({ answer }) => answer),
        possible,
        active,
        hint: hint && { reason: hint.reason, row: hint.row, code: hint.code },
        hints,
        daily: day === null ? null : dailyNumber(day),
        streak,
        best,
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

  function change(place: number, symbol: number | null) {
    if (made) setMade(put(kind, made, place, symbol));
    else {
      const now = solo.readMarks();
      solo.mark({ ...now, draft: put(kind, shownCode ?? now.draft, place, symbol) });
    }
    setNews(`${format(place + 1)}: ${symbol === null ? '–' : nameOf(symbol)}`);
  }

  function write(symbol: number) {
    if (active === null) return;
    setChosen(null);
    change(active, symbol);
  }

  /** Empty the chosen place, or else the last one that is filled. */
  function erase() {
    const last = draft.findLastIndex((symbol) => symbol !== null);
    const place = chosen !== null && draft[chosen] !== null ? chosen : last;
    if (place < 0) return;
    setChosen(place);
    change(place, null);
  }

  /** Say what the game answered to the last guess. */
  function announce(after: Marks) {
    const { answer } = cluesOf(puzzle, after.guesses).at(-1)!;
    setNews(`${ui.placed}: ${format(answer.placed)}. ${ui.misplaced}: ${format(answer.misplaced)}.`);
  }

  function guess() {
    const now = solo.readMarks();
    const before = shownCode ? { ...now, draft: shownCode } : now;
    const after = check(kind, before);
    if (after === before) return;
    setChosen(null);
    solo.mark(after);
    announce(after);
  }

  function takeHint() {
    setChosen(null);
    if (hint && hint.reason !== 'clash') announce(hint.after);
    else setNews('');
    solo.takeHint();
  }

  async function sendCode() {
    if (!made || !isCode(kind, made)) return;
    const from = crypto.getRandomValues(new Uint32Array(1))[0];
    const lines = [ui.gameName, ui.crackMine];
    const words = { ...ui, resultShared: ui.linkReady };
    setNotice(await shareResultLines(lines, words, madeFragment(kind, made, from)));
  }

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${ui.guesses}: ${format(guesses.length)} · ${levelName(level)}`,
      ...(clues.length > MAX_SHARED_ROWS ? [] : clues.map(({ answer }) => dotsOf(answer))),
      ...(hints ? [`${ui.hints}: ${format(hints)}`] : []),
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  function press(event: KeyboardEvent<HTMLElement>) {
    if ((isDone && !made) || event.altKey || event.ctrlKey || event.metaKey) return;
    const isInRow = (event.target as HTMLElement).closest('.tin-draft') !== null;
    if (/^\d$/.test(event.key)) {
      // Colours are counted from 1, digits stand for themselves.
      const symbol = Number(event.key) - (level === 'digits' ? 0 : 1);
      if (symbol >= 0 && symbol < symbols) write(symbol);
    } else if (event.key === 'Backspace') erase();
    else if (event.key === 'Enter' && isInRow && isFull) {
      if (made) void sendCode();
      else guess();
    } else return;
    event.preventDefault();
  }

  const levelName = (one: Level) => (one === 'digits' ? `${format(0)}–${format(9)}` : ui[one]);
  const why: Record<Reason, string> = { clash: ui.whyClash, fits: ui.whyFits, code: ui.whyCode };
  const spell = hint
    ? [
        why[hint.reason],
        hint.row === null ? '' : format(hint.row + 1),
        hint.reason === 'code' ? hint.code!.map(nameOf).join(', ') : '',
      ].join(' ')
    : '';
  const possibleLine = (count: number) => `${ui.possible}: ${format(count)}`;
  const isOwn = day === null && !rival;
  const isMadeByFriend = rival?.turns === 0;
  const theirs = rival?.turns ?? 0;

  return (
    <section
      ref={fullScreen.ref}
      className={`tin-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
      onKeyDown={press}
    >
      <header className="tin-top">
        <button
          className="tin-daily"
          type="button"
          aria-pressed={isToday && !made}
          onClick={() => {
            if (made) closeMaking();
            solo.openDaily();
          }}
        >
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        {!made && (
          <span className="tin-time" role="timer" aria-label={ui.time}>
            {formatTime(time)}
          </span>
        )}
        <button
          className="tin-full"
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
      {rival && !made && (
        <p className="tin-rival">
          {isMadeByFriend
            ? ui.friendMade
            : `${ui.friend}: ${ui.guesses} ${format(theirs)} · ${ui.hints} ${format(rival.hints)}`}
        </p>
      )}

      {!made && (
        <div className="tin-tray">
          <p className="tin-legend">
            <span>
              <Pegs placed={1} misplaced={0} /> {ui.placed}
            </span>
            <span>
              <Pegs placed={0} misplaced={1} /> {ui.misplaced}
            </span>
          </p>
          <Rows
            kind={kind}
            clues={clues}
            marked={hint?.row ?? null}
            ui={ui}
            format={format}
            nameOf={nameOf}
          />
        </div>
      )}

      {isDone && !made && (
        <div className="tin-result" ref={result} tabIndex={-1}>
          <p className="tin-solved">
            {ui.solved} {ui.guesses}: {format(guesses.length)}
          </p>
          {game.isNewBest && <p className="tin-record">{ui.newBest}</p>}
          {rival && !isMadeByFriend && (
            <p dir="ltr">
              <span dir="auto">{ui.you}</span> {format(guesses.length)}{' '}
              <b>{guesses.length < theirs ? '<' : guesses.length > theirs ? '>' : '='}</b>{' '}
              {format(theirs)} <span dir="auto">{ui.friend}</span>
            </p>
          )}
          <p>
            {ui.hints}: {format(hints)}
            {isOwn && best !== null && ` · ${ui.best}: ${format(best)}`}
          </p>
          {day !== null && (
            <p>
              {ui.dayStreak}: <strong>{format(streak)}</strong>. {isToday && ui.nextDaily}
            </p>
          )}
          <button className="tin-button is-main" type="button" onClick={shareResult}>
            <IconShare3 size={20} aria-hidden="true" />
            <span>{ui.share}</span>
          </button>
        </div>
      )}

      {/* The bar stays at the lower edge of the screen while a long list of guesses is scrolled. */}
      {(!isDone || made) && (
        <div className="tin-bar">
          <div className="tin-room">
            <p className="tin-news">
              {made
                ? ui.makeHint
                : hint
                  ? why[hint.reason]
                  : clues.length
                    ? possibleLine(possible)
                    : ui.tapHint}
            </p>
            {room([...Object.values(why), ui.tapHint, ui.makeHint])}
          </div>
          <span className="tin-said sr-only" role="status">
            {hint && !made ? spell : news}
          </span>
          <Entry
            kind={kind}
            draft={draft}
            active={active}
            ui={ui}
            format={format}
            nameOf={nameOf}
            onChoose={setChosen}
            onPut={write}
          />
          <div className="tin-actions">
            <button
              className="tin-button"
              type="button"
              aria-disabled={draft.every((symbol) => symbol === null)}
              data-early-tap="ignore"
              onClick={erase}
            >
              <IconBackspace size={22} aria-hidden="true" />
              <span>{ui.erase}</span>
            </button>
            {made ? (
              <>
                <button className="tin-button" type="button" onClick={closeMaking}>
                  <IconX size={20} aria-hidden="true" />
                  <span>{ui.cancel}</span>
                </button>
                <button
                  className="tin-button is-main"
                  type="button"
                  aria-disabled={!isFull}
                  onClick={() => void sendCode()}
                >
                  <IconShare3 size={20} aria-hidden="true" />
                  <span>{ui.sendLink}</span>
                </button>
              </>
            ) : (
              <>
                <button className="tin-button is-hint" type="button" onClick={takeHint}>
                  <IconBulb size={20} aria-hidden="true" />
                  <span className="tin-room">
                    <span>{hint ? ui.fillIn : ui.hint}</span>
                    {room([ui.fillIn, ui.hint])}
                  </span>
                </button>
                <button
                  className="tin-button is-main"
                  type="button"
                  aria-disabled={!isFull}
                  data-early-tap="ignore"
                  onClick={guess}
                >
                  <IconCheck size={20} aria-hidden="true" />
                  <span>{ui.check}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <p className="tin-notice" role="status">
        {notice}
      </p>
      {!made && (
        <>
          <div className="tin-more">
            <button className="tin-button" type="button" onClick={solo.openNew}>
              <IconRefresh size={20} aria-hidden="true" />
              <span>{ui.newGame}</span>
            </button>
            <button className="tin-button" type="button" data-make onClick={openMaking}>
              <IconLockPassword size={20} aria-hidden="true" />
              <span>{ui.makeCode}</span>
            </button>
          </div>
          <div className="tin-choices" role="group" aria-label={ui.level}>
            {levels.map((choice) => (
              <button
                key={choice}
                type="button"
                data-level-choice={choice}
                aria-pressed={isOwn && choice === level}
                onClick={() => solo.openKind(kindOf(choice))}
              >
                {levelName(choice)}
              </button>
            ))}
          </div>
        </>
      )}
      {isDone && !made && (
        <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />
      )}
    </section>
  );
}
