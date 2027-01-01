import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCalendar,
  IconEraser,
  IconPencil,
  IconPlayerPlay,
  IconRefresh,
  IconSend,
  IconShare3,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { DAILY_HASH } from '../../lib/game/daily-status';
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useSoloPuzzle } from '../../lib/game/use-solo-puzzle';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps, NextGame } from '../../lib/model';
import { emptyDraft, Maker, type Draft } from './Maker';
import { dailyNumber, isDamagedLink, readOwn, soloRules, type Own } from './puzzle';
import { Round } from './Round';
import { kindOf, levelOf, packMarks, readPack, shapes, themeOf } from './rules';
import type { WordPack } from './rules';
import { useOwnPuzzle } from './use-own-puzzle';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Ui = Record<string, string>;
type Shared = {
  lang: AppProps['lang'];
  ui: Ui;
  next?: NextGame[];
  format: (value: number) => string;
  formatTime: (hundredths: number) => string;
  /** The button for full screen. */
  full: ReactNode;
  isFull: boolean;
  onMake: () => void;
  /** The player has gone on to another puzzle. */
  onLeave: () => void;
};

/** Let tests and agents read the game. */
function useTextState(state: () => object, skip: (milliseconds: number) => void) {
  useEffect(() => {
    window.render_game_to_text = () => JSON.stringify(state());
    window.advanceTime = skip;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });
}

/** The ready puzzles: by theme, the daily one, and one against a friend's time. */
function Solo({
  words,
  labels,
  ...shared
}: Shared & { words: ReturnType<typeof readPack>; labels: readonly string[] }) {
  const { lang, ui, next, format, formatTime, full, isFull, onMake, onLeave } = shared;
  const [rules] = useState(() => soloRules(words, lang));
  const solo = useSoloPuzzle(rules);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, hint, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  useEffect(() => setNotice(''), [puzzle]);
  const theme = themeOf(puzzle.kind);
  const level = levelOf(puzzle.kind);
  const isOwn = day === null && !rival;
  const go = (open: () => void) => () => {
    onLeave();
    open();
  };
  // Compared as they are shown, in whole seconds.
  const [mine, theirs] = [time, rival?.time ?? 0].map((spent) => Math.floor(spent / 100));

  useTextState(
    () => ({
      mode: !isReady ? 'starting' : isDone ? 'solved' : 'playing',
      kind: puzzle.kind,
      seed: puzzle.seed,
      size: puzzle.size,
      cells: puzzle.cells.join(' '),
      words: puzzle.entries.map(({ text, line }) => ({ text, line })),
      marks: packMarks(marks),
      hint,
      hints,
      daily: day === null ? null : dailyNumber(day),
      streak,
      time: solo.readTime(),
      rival,
      fullScreen: isFull,
    }),
    solo.skipTime,
  );

  async function shareResult() {
    const title = day === null ? '' : ` #${format(dailyNumber(day))}`;
    const lines = [
      `${ui.gameName}${title}`,
      `${labels[theme]} · ${ui[shapes[level].level]}`,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  return (
    <>
      <header className="seek-top">
        <button className="seek-daily" type="button" aria-pressed={isToday} onClick={go(solo.openDaily)}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="seek-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        {full}
      </header>
      {rival && (
        <p>
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}
      <Round
        puzzle={puzzle}
        title={labels[theme]}
        marks={marks}
        hint={hint}
        isDone={isDone}
        isReady={isReady}
        lang={lang}
        ui={ui}
        format={format}
        readMarks={solo.readMarks}
        onMark={(after) => solo.mark(after)}
        onHint={solo.takeHint}
        result={
          <>
            <p className="seek-solved">
              <strong>{ui.solved}</strong> {formatTime(time)}
            </p>
            {game.isNewBest && <p className="seek-record">{ui.newBest}</p>}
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
            <button className="seek-button is-main" type="button" onClick={shareResult}>
              <IconShare3 size={20} aria-hidden="true" />
              <span>{ui.share}</span>
            </button>
          </>
        }
      />
      <p className="seek-notice" role="status">
        {notice}
      </p>
      <div className="seek-actions">
        <button className="seek-button" type="button" onClick={go(solo.openNew)}>
          <IconRefresh size={20} aria-hidden="true" />
          <span>{ui.newGame}</span>
        </button>
        <button className="seek-button" type="button" onClick={onMake}>
          <IconPencil size={20} aria-hidden="true" />
          <span>{ui.makeOwn}</span>
        </button>
      </div>
      <div className="seek-choices" role="group" aria-label={ui.level}>
        {shapes.map((shape, index) => (
          <button
            key={shape.level}
            type="button"
            data-level-choice={shape.level}
            aria-pressed={isOwn && index === level}
            onClick={go(() => solo.openKind(kindOf(theme, index)))}
          >
            {ui[shape.level]}
          </button>
        ))}
      </div>
      <div className="seek-themes" role="group" aria-label={ui.theme}>
        {labels.map((label, index) => (
          <button
            key={label}
            type="button"
            data-theme-choice={index}
            aria-pressed={isOwn && index === theme}
            onClick={go(() => solo.openKind(kindOf(index, level)))}
          >
            {label}
          </button>
        ))}
      </div>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily={isToday} />}
    </>
  );
}

/** A puzzle with someone's own words, from the form or from a link. */
function OwnRound({
  own,
  link,
  onPlay,
  onEdit,
  ...shared
}: Shared & { own: Own; link: string; onPlay: () => void; onEdit: () => void }) {
  const { lang, ui, next, format, formatTime, full, isFull } = shared;
  const { puzzle } = own;
  const title = own.title || ui.gameName;
  const round = useOwnPuzzle(puzzle, link);
  const { marks, hint, hints, isDone, time } = round;
  const [notice, setNotice] = useState('');

  useTextState(
    () => ({
      mode: isDone ? 'solved' : 'playing',
      own: true,
      title: own.title,
      size: puzzle.size,
      cells: puzzle.cells.join(' '),
      words: puzzle.entries.map(({ text, line }) => ({ text, line })),
      marks: packMarks(marks),
      hint,
      hints,
      time: round.readTime(),
      fullScreen: isFull,
    }),
    round.skipTime,
  );

  const send = async (lines: string[], sent: string) =>
    setNotice(await shareResultLines(lines, { ...ui, resultShared: sent }, link));
  const sendResult = () =>
    send([title, `${ui.time}: ${formatTime(time)}`, `${ui.hints}: ${format(hints)}`], ui.resultShared);

  return (
    <>
      <header className="seek-top">
        <button className="seek-daily" type="button" onClick={onPlay}>
          <IconPlayerPlay size={20} aria-hidden="true" />
          <span>{ui.playReady}</span>
        </button>
        <span className="seek-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        {full}
      </header>
      <Round
        puzzle={puzzle}
        title={title}
        marks={marks}
        hint={hint}
        isDone={isDone}
        isReady
        lang={lang}
        ui={ui}
        format={format}
        readMarks={round.readMarks}
        onMark={round.mark}
        onHint={round.takeHint}
        result={
          <>
            <p className="seek-solved">
              <strong>{ui.solved}</strong> {formatTime(time)}
            </p>
            <p>
              {ui.hints}: {format(hints)}
            </p>
            <button className="seek-button is-main" type="button" onClick={sendResult}>
              <IconShare3 size={20} aria-hidden="true" />
              <span>{ui.share}</span>
            </button>
          </>
        }
      />
      <div className="seek-actions">
        <button
          className="seek-button is-main"
          type="button"
          onClick={() => void send([title], ui.linkShared)}
        >
          <IconSend size={20} aria-hidden="true" />
          <span>{ui.sharePuzzle}</span>
        </button>
        {marks.length > 0 && (
          <button
            className="seek-button"
            type="button"
            onClick={() => {
              setNotice('');
              round.restart();
            }}
          >
            <IconEraser size={20} aria-hidden="true" />
            <span>{ui.clear}</span>
          </button>
        )}
        <button className="seek-button" type="button" onClick={onEdit}>
          <IconPencil size={20} aria-hidden="true" />
          <span>{ui.editWords}</span>
        </button>
      </div>
      <p className="seek-notice" role="status">
        {notice}
      </p>
      <p className="seek-note">{ui.linkNote}</p>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} />}
    </>
  );
}

type View = { name: 'solo' } | { name: 'maker' } | { name: 'own'; own: Own; link: string };

/** Marks the form in the browser's history. */
const FORM = 'form';

export default function App({ lang, ui, next, pack }: AppProps & { pack: WordPack }) {
  const [view, setView] = useState<View>({ name: 'solo' });
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [isDamaged, setIsDamaged] = useState(false);
  const words = useMemo(() => readPack(pack, lang), [pack, lang]);
  const labels = useMemo(() => [...pack.themes.map(({ label }) => label), ui.mixed], [pack, ui]);
  const fullScreen = useGameFullscreen();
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
    /** A link can also be pasted into a page that is open already, and Back leaves it again. */
    const follow = () => {
      const { hash } = window.location;
      const own = readOwn(hash);
      setIsDamaged(isDamagedLink(hash));
      if (own) setView({ name: 'own', own, link: hash });
      else if (window.history.state === FORM) setView({ name: 'maker' });
      // A skip link changes the address too, and must not close the form or the puzzle.
      else if (!hash || hash === DAILY_HASH || hash.includes('=')) setView({ name: 'solo' });
    };
    if (window.location.hash.includes('=')) follow();
    // Going back to the form changes no fragment.
    window.addEventListener('popstate', follow);
    window.addEventListener('hashchange', follow);
    return () => {
      window.removeEventListener('popstate', follow);
      window.removeEventListener('hashchange', follow);
    };
  }, []);

  /** Each screen has its own place in the history, so that Back leads to the one before. */
  function show(next: View) {
    const address = next.name === 'own' ? next.link : window.location.pathname;
    window.history.pushState(next.name === 'maker' ? FORM : null, '', address);
    setIsDamaged(false);
    setView(next);
  }
  function openMaker(filled: Draft = draft) {
    setDraft(filled);
    show({ name: 'maker' });
  }
  function openOwn(link: string) {
    const own = readOwn(link);
    if (own) show({ name: 'own', own, link });
  }
  const openSolo = () => show({ name: 'solo' });

  const full = (
    <button
      className="seek-full"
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
  );
  const shared: Shared = {
    lang,
    ui,
    next,
    format,
    formatTime,
    full,
    isFull: fullScreen.active,
    onMake: () => openMaker(),
    onLeave: () => setIsDamaged(false),
  };

  return (
    <section
      ref={fullScreen.ref}
      className={`seek-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      {isDamaged && (
        <p className="seek-problem" role="alert">
          {ui.badLink}
        </p>
      )}
      {view.name === 'solo' && <Solo {...shared} words={words} labels={labels} />}
      {view.name === 'maker' && (
        <>
          <header className="seek-top">
            <button className="seek-daily" type="button" onClick={openSolo}>
              <IconPlayerPlay size={20} aria-hidden="true" />
              <span>{ui.playReady}</span>
            </button>
            {full}
          </header>
          <Maker words={words} lang={lang} ui={ui} draft={draft} onDraft={setDraft} onMade={openOwn} />
        </>
      )}
      {view.name === 'own' && (
        <OwnRound
          key={view.link}
          {...shared}
          own={view.own}
          link={view.link}
          onPlay={openSolo}
          onEdit={() =>
            openMaker({
              title: view.own.title,
              words: view.own.puzzle.entries.map(({ text }) => text).join('\n'),
              level: draft.level,
            })
          }
        />
      )}
    </section>
  );
}
