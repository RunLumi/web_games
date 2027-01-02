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
import { NextGames } from '../../lib/game/next-games';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useMakerViews } from '../../lib/game/use-maker-views';
import { useOwnPuzzle } from '../../lib/game/use-own-puzzle';
import { useSoloPuzzle } from '../../lib/game/use-solo-puzzle';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps, NextGame } from '../../lib/model';
import { emptyDraft, keepDraft, storedDraft, withRoom, type Draft } from './draft';
import { Maker } from './Maker';
import {
  dailyNumber,
  isDamagedLink,
  ownRules,
  readOwn,
  soloRules,
  type Focus,
  type Own,
} from './puzzle';
import { Round } from './Round';
import { packMarks, readWords, shapes, type Clued, type Marks, type Puzzle } from './rules';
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

/** What tests and agents read of a board, with its answers. */
const boardState = ({ width, height, entries }: Puzzle, marks: Marks) => ({
  width,
  height,
  words: entries.map(({ text, clue, number, isDown, cells, letters }) => ({
    text,
    clue,
    number,
    isDown,
    cells,
    letters,
  })),
  marks: packMarks(marks),
});

/** The ready puzzles with pictures: by level, the daily one, and one against a friend's time. */
function Solo({ words, ...shared }: Shared & { words: readonly Clued[] }) {
  const { lang, ui, next, format, formatTime, full, isFull, onMake, onLeave } = shared;
  const [focus] = useState<Focus>(() => ({ current: [] }));
  const [rules] = useState(() => soloRules(words, lang, focus));
  const solo = useSoloPuzzle(rules);
  const { game, time, isReady, isToday, best, streak } = solo;
  const { puzzle, marks, hints, isDone, day, rival } = game;
  const [notice, setNotice] = useState('');
  useEffect(() => setNotice(''), [puzzle]);
  const level = ui[shapes[puzzle.kind].level];
  /** A hint is a letter at once: the first call finds it, the second one writes it. */
  const giveLetter = () => {
    solo.takeHint();
    solo.takeHint();
  };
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
      ...boardState(puzzle, marks),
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
      level,
      `${ui.time}: ${formatTime(time)}`,
      `${ui.hints}: ${format(hints)}`,
    ];
    setNotice(await shareResultLines(lines, ui, solo.linkFragment()));
  }

  return (
    <>
      <header className="pool-top">
        <button className="pool-daily" type="button" aria-pressed={isToday} onClick={go(solo.openDaily)}>
          <IconCalendar size={20} aria-hidden="true" />
          <span>{ui.daily}</span>
        </button>
        <span className="pool-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        {full}
      </header>
      <div className="pool-actions">
        <button className="pool-button is-make" type="button" onClick={onMake}>
          <IconPencil size={20} aria-hidden="true" />
          <span>{ui.makeOwn}</span>
        </button>
      </div>
      {rival && (
        <p>
          {ui.friend}: <strong>{formatTime(rival.time)}</strong> · {ui.hints}: {format(rival.hints)}
        </p>
      )}
      <Round
        puzzle={puzzle}
        title={day === null ? level : `${ui.daily} #${format(dailyNumber(day))}`}
        marks={marks}
        focus={focus}
        isDone={isDone}
        isReady={isReady}
        lang={lang}
        ui={ui}
        format={format}
        readMarks={solo.readMarks}
        onMark={(after) => solo.mark(after)}
        onHint={giveLetter}
        result={
          <>
            <p className="pool-solved">
              <strong>{ui.solved}</strong> {formatTime(time)}
            </p>
            {game.isNewBest && <p className="pool-record">{ui.newBest}</p>}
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
            <button className="pool-button is-main" type="button" onClick={shareResult}>
              <IconShare3 size={20} aria-hidden="true" />
              <span>{ui.share}</span>
            </button>
          </>
        }
      />
      <p className="pool-notice" role="status">
        {notice}
      </p>
      <div className="pool-actions">
        <button className="pool-button" type="button" onClick={go(solo.openNew)}>
          <IconRefresh size={20} aria-hidden="true" />
          <span>{ui.newGame}</span>
        </button>
      </div>
      <div className="pool-choices" role="group" aria-label={ui.level}>
        {shapes.map((shape, kind) => (
          <button
            key={shape.level}
            type="button"
            data-level-choice={shape.level}
            aria-pressed={isOwn && kind === puzzle.kind}
            onClick={go(() => solo.openKind(kind))}
          >
            {ui[shape.level]}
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
  const [focus] = useState<Focus>(() => ({ current: [] }));
  const [rules] = useState(() => ownRules(focus));
  const round = useOwnPuzzle(rules, puzzle, link);
  const { marks, hints, isDone, time } = round;
  const [notice, setNotice] = useState('');

  useTextState(
    () => ({
      mode: isDone ? 'solved' : 'playing',
      own: true,
      title: own.title,
      ...boardState(puzzle, marks),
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
      <header className="pool-top">
        <button className="pool-daily" type="button" onClick={onPlay}>
          <IconPlayerPlay size={20} aria-hidden="true" />
          <span>{ui.playReady}</span>
        </button>
        <span className="pool-time" role="timer" aria-label={ui.time}>
          {formatTime(time)}
        </span>
        {full}
      </header>
      <Round
        puzzle={puzzle}
        title={title}
        marks={marks}
        focus={focus}
        isDone={isDone}
        isReady
        lang={own.lang}
        ui={ui}
        format={format}
        readMarks={round.readMarks}
        onMark={round.mark}
        onHint={() => {
          round.takeHint();
          round.takeHint();
        }}
        result={
          <>
            <p className="pool-solved">
              <strong>{ui.solved}</strong> {formatTime(time)}
            </p>
            <p>
              {ui.hints}: {format(hints)}
            </p>
            <button className="pool-button is-main" type="button" onClick={sendResult}>
              <IconShare3 size={20} aria-hidden="true" />
              <span>{ui.share}</span>
            </button>
          </>
        }
      />
      <div className="pool-actions">
        <button
          className="pool-button is-main"
          type="button"
          onClick={() => void send([title], ui.linkShared)}
        >
          <IconSend size={20} aria-hidden="true" />
          <span>{ui.sharePuzzle}</span>
        </button>
        {marks.some(Boolean) && (
          <button
            className="pool-button"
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
        <button className="pool-button" type="button" onClick={onEdit}>
          <IconPencil size={20} aria-hidden="true" />
          <span>{ui.editWords}</span>
        </button>
      </div>
      <p className="pool-notice" role="status">
        {notice}
      </p>
      <p className="pool-note">{ui.linkNote}</p>
      {isDone && <NextGames label={ui.relatedGames} games={next} lang={lang} />}
    </>
  );
}

export default function App({ lang, ui, next, words }: AppProps & { words: readonly string[] }) {
  const views = useMakerViews(readOwn, isDamagedLink);
  const { view, isDamaged, openSolo, openOwn } = views;
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  useEffect(() => setDraft(storedDraft()), []);
  const changeDraft = (changed: Draft) => {
    setDraft(changed);
    keepDraft(changed);
  };
  const clued = useMemo(() => readWords(words, lang), [words, lang]);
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

  const openMaker = (filled: Draft = draft) => {
    changeDraft(filled);
    views.openMaker();
  };

  const full = (
    <button
      className="pool-full"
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
    onLeave: views.forgetDamage,
  };

  return (
    <section
      ref={fullScreen.ref}
      className={`pool-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      {isDamaged && (
        <p className="pool-problem" role="alert">
          {ui.badLink}
        </p>
      )}
      {view.name === 'solo' && <Solo {...shared} words={clued} />}
      {view.name === 'maker' && (
        <>
          <header className="pool-top">
            <button className="pool-daily" type="button" onClick={openSolo}>
              <IconPlayerPlay size={20} aria-hidden="true" />
              <span>{ui.playReady}</span>
            </button>
            {full}
          </header>
          <Maker
            lang={lang}
            ui={ui}
            format={format}
            draft={draft}
            onDraft={changeDraft}
            onMade={openOwn}
          />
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
              rows: withRoom(view.own.puzzle.entries.map(({ text, clue }) => ({ word: text, clue }))),
            })
          }
        />
      )}
    </section>
  );
}
