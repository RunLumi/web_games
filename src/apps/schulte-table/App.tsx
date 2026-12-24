import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconPlayerPlay,
  IconRefresh,
  IconShare3,
  IconX,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useRoundClock } from '../../lib/game/use-round-clock';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { bestRun, defaultSetup, emptySaved, parseSaved, saveRun, type Saved } from './best';
import { Grid } from './Grid';
import { challengeFragment, readChallenge, type Challenge } from './link';
import {
  createRound,
  createTable,
  foundBy,
  isFinished,
  labelOf,
  tapSquare,
  type Round,
  type Setup as SetupValue,
} from './rules';
import { Setup } from './Setup';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Phase = 'ready' | 'running' | 'finished';
type Rival = { isFriend: boolean; run: readonly number[] };

const STORAGE_KEY = 'lumi.webgames.schulte-table.v1';
const CLOCK_STEP_MS = 100;
const MISS_MARK_MS = 350;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const totalOf = (run: readonly number[]) => run.at(-1) ?? 0;

/** What is stored now, which another tab may have changed, or `known` when nothing can be read. */
function readSaved(known: Saved): Saved {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY);
    return text === null ? known : parseSaved(text);
  } catch {
    return known;
  }
}

function store(saved: Saved) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // The best times then last only as long as this page.
  }
}

export default function App({ lang, ui, next }: AppProps) {
  const [saved, setSaved] = useState<Saved>(emptySaved);
  const [setup, setSetup] = useState<SetupValue>(defaultSetup);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [round, setRound] = useState<Round>(() => createRound(createTable(defaultSetup, 1)));
  const [rival, setRival] = useState<Rival | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [time, setTime] = useState(0);
  const [missed, setMissed] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const clock = useRoundClock();
  const roundRef = useRef(round);
  const openedLink = useRef('');
  const gameRef = useRef<HTMLDivElement | null>(null);
  const moveFocusTo = useRef<'grid' | 'result' | null>(null);
  const isPlaying = useRef(false);
  useEarlyTaps();

  const { format } = useMemo(() => gameNumberFormatter(lang), [lang]);
  const formatTime = useMemo(() => {
    const { locale, numberingSystem } = gameNumberFormatter(lang).resolvedOptions();
    const seconds = new Intl.NumberFormat(locale, {
      numberingSystem,
      useGrouping: false,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return (hundredths: number) => seconds.format(hundredths / 100);
  }, [lang]);
  const colours = useMemo(() => ({ black: ui.black, red: ui.red }), [ui]);
  const found = round.splits.length;
  const count = setup.size ** 2;
  // Before the start this is the first number, which every table has.
  const target = phase === 'finished' ? null : labelOf(setup, phase === 'ready' ? 0 : found);

  /** Tell the host about each start and each stop once. */
  const setPlaying = useCallback((playing: boolean) => {
    if (isPlaying.current === playing) return;
    isPlaying.current = playing;
    void (playing ? platform.gameplayStart() : platform.gameplayStop());
  }, []);

  function prepare(changed: SetupValue, opened: Challenge | null, kept: Saved) {
    const best = bestRun(kept, changed);
    setSetup(changed);
    setChallenge(opened);
    setRival(opened ? { isFriend: true, run: opened.run } : best && { isFriend: false, run: best });
    setPhase('ready');
    setIsNewBest(false);
    setNotice('');
    setTime(0);
    clock.stop();
    setPlaying(false);
  }

  // Saved times come first, so a linked table opens on top of them.
  useEffect(() => {
    void platform.gameReady();
    const showSaved = () => {
      const kept = readSaved(emptySaved);
      setSaved(kept);
      prepare(kept.setup, null, kept);
    };
    showSaved();
    const openLink = () => {
      const { hash } = window.location;
      if (!hash && openedLink.current) {
        // The Back button has left the friend's table.
        openedLink.current = '';
        showSaved();
        return;
      }
      const linked = readChallenge(hash);
      // A skip link and the Back button can repeat the same fragment; keep the round.
      if (!linked || hash === openedLink.current) return;
      openedLink.current = hash;
      prepare({ size: linked.size, order: linked.order }, linked, emptySaved);
    };
    openLink();
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      setPlaying(false);
    };
    // The setters and the clock never change; this runs once.
  }, []);

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => setTime(clock.read()), CLOCK_STEP_MS);
    return () => window.clearInterval(timer);
  }, [phase, clock.read]);

  useEffect(() => {
    if (missed === null) return;
    const timer = window.setTimeout(() => setMissed(null), MISS_MARK_MS);
    return () => window.clearTimeout(timer);
  }, [missed, round.misses]);

  // The focused button goes away when the screen changes, so the focus moves on to what replaces it.
  // A finished round focuses the result, not a button: a repeated Enter must not start a new round.
  useEffect(() => {
    if (!moveFocusTo.current) return;
    const goal = moveFocusTo.current === 'grid' ? '[data-square="0"]' : '.schulte-result';
    gameRef.current?.querySelector<HTMLElement>(goal)?.focus({ preventScroll: true });
    moveFocusTo.current = null;
  }, [phase, round.table]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: phase,
        size: setup.size,
        order: setup.order,
        // Without the numbers before the start: they are hidden from the player too.
        steps: phase === 'ready' ? null : round.table.steps,
        found: phase === 'ready' ? 0 : found,
        misses: phase === 'ready' ? 0 : round.misses,
        time: totalOf(round.splits),
        rival: rival && { friend: rival.isFriend, time: totalOf(rival.run) },
        fullScreen: fullScreen.active,
      });
    window.advanceTime = (milliseconds) => {
      clock.skip(milliseconds);
      setTime(clock.read());
    };
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  function begin(seed: number) {
    const created = createRound(createTable(setup, seed));
    moveFocusTo.current = 'grid';
    roundRef.current = created;
    setRound(created);
    setMissed(null);
    setIsNewBest(false);
    setNotice('');
    setTime(0);
    setPhase('running');
    clock.start();
    setPlaying(true);
  }

  /** After this a reload does not bring the friend's table back. */
  function leaveChallenge() {
    if (!challenge) return;
    openedLink.current = '';
    setChallenge(null);
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }

  function keepSetup(changed: SetupValue): Saved {
    const kept = { ...readSaved(saved), setup: changed };
    setSaved(kept);
    store(kept);
    return kept;
  }

  function newGame() {
    leaveChallenge();
    const best = bestRun(keepSetup(setup), setup);
    setRival(best && { isFriend: false, run: best });
    begin(randomSeed());
  }

  function changeSetup(changed: SetupValue) {
    // A tap on the current choice must not throw away a result or a friend's table.
    if (changed.size === setup.size && changed.order === setup.order) return;
    leaveChallenge();
    prepare(changed, null, keepSetup(changed));
  }

  // Taps can come faster than the screen is drawn, so they are played on the ref.
  const tap = useCallback(
    (square: number) => {
      if (isFinished(roundRef.current)) return;
      const result = tapSquare(roundRef.current, square, clock.read());
      if (result.tap === 'ignored') return;
      roundRef.current = result.round;
      setRound(result.round);
      setMissed(result.tap === 'miss' ? square : null);
      if (!isFinished(result.round)) return;
      moveFocusTo.current = 'result';
      clock.stop();
      setTime(totalOf(result.round.splits));
      setPhase('finished');
      setPlaying(false);
      // A friend's table can be opened again with its places known, so it never counts as a best.
      if (challenge) return;
      const latest = readSaved(saved);
      const kept = saveRun(latest, setup, result.round.splits);
      if (kept === latest) return;
      setSaved(kept);
      store(kept);
      setIsNewBest(true);
    },
    [challenge, clock.read, clock.stop, saved, setPlaying, setup],
  );

  async function shareResult() {
    const { table, splits, misses } = round;
    const label = `${format(setup.size)} × ${format(setup.size)}`;
    const lines = [
      `${ui.gameName} ${label}`,
      `${ui.seconds}: ${formatTime(totalOf(splits))}`,
      `${ui.misses}: ${format(misses)}`,
    ];
    const fragment = challengeFragment({ ...setup, seed: table.seed, run: splits });
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  const rivalName = rival?.isFriend ? ui.friend : ui.best;
  const difference = rival ? totalOf(round.splits) - totalOf(rival.run) : 0;
  const sign = difference < 0 ? '<' : difference > 0 ? '>' : '=';
  const colourName = target && setup.order === 'redBlack' ? (target.red ? ui.red : ui.black) : '';

  // One line that is always there: screen readers often miss a live region that arrives with its text.
  const news = {
    ready: '',
    running: [
      round.misses ? `${ui.misses} ${format(round.misses)}.` : '',
      target ? `${ui.find} ${colourName} ${format(target.value)}` : '',
    ].join(' '),
    finished: `${ui.seconds} ${formatTime(time)}. ${isNewBest ? ui.newBest : ''}`,
  }[phase];

  return (
    <section
      ref={fullScreen.ref}
      className={`schulte-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <p className="schulte-news sr-only" role="status">
        {news.trim()}
      </p>
      <header className="schulte-top">
        <p className="schulte-find">
          {target ? (
            <>
              <span className="schulte-words">
                <span>{ui.find}</span> {colourName && <span>{colourName} </span>}
              </span>
              <strong className={target.red ? 'is-red' : undefined}>{format(target.value)}</strong>
            </>
          ) : (
            <strong dir="ltr">{`${format(setup.size)}×${format(setup.size)}`}</strong>
          )}
        </p>
        {phase === 'running' && (
          <p className="schulte-clock">
            <span className="schulte-time" role="timer" aria-label={ui.seconds}>
              {formatTime(time)}
            </span>
            <span className="schulte-misses" title={ui.misses}>
              <span className="sr-only">{ui.misses}</span>
              <IconX size={16} stroke={2.5} aria-hidden="true" /> <strong>{format(round.misses)}</strong>
            </span>
          </p>
        )}
        <button
          className="schulte-full"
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
        <div className="schulte-race">
          <Pace name={ui.you} done={phase === 'ready' ? 0 : found} count={count} />
          <Pace
            name={`${rivalName} ${formatTime(totalOf(rival.run))}`}
            done={phase === 'ready' ? 0 : foundBy(rival.run, time)}
            count={count}
            isRival
          />
        </div>
      )}

      <div className="schulte-stage" ref={gameRef} data-size={setup.size}>
        {phase === 'running' && (
          <Grid
            key={round.table.seed}
            table={round.table}
            found={found}
            missed={missed}
            label={ui.boardLabel}
            colours={colours}
            format={format}
            onTap={tap}
          />
        )}
        {phase === 'ready' && (
          <>
            <div className="schulte-grid" aria-hidden="true">
              {Array.from({ length: count }, (_, square) => (
                <span key={square} className="schulte-square is-blank" />
              ))}
            </div>
            <button
              className="schulte-primary schulte-start"
              type="button"
              onClick={() => begin(challenge?.seed ?? randomSeed())}
            >
              <IconPlayerPlay size={22} aria-hidden="true" />
              {ui.start}
            </button>
          </>
        )}
        {phase === 'finished' && (
          <div className="schulte-result" tabIndex={-1}>
            <p className="schulte-total">
              <strong>{formatTime(time)}</strong>
              <span>{ui.seconds}</span>
            </p>
            {isNewBest && <p className="schulte-record">{ui.newBest}</p>}
            {rival && (
              <p className={`schulte-versus${difference < 0 ? ' is-won' : ''}`} dir="ltr">
                {difference < 0 && '✓ '}
                <span dir="auto">{ui.you}</span> {formatTime(time)} <b>{sign}</b>{' '}
                {formatTime(totalOf(rival.run))} <span dir="auto">{rivalName}</span>
              </p>
            )}
            <p>
              {ui.misses}: {format(round.misses)}
            </p>
          </div>
        )}
      </div>

      {phase !== 'ready' && (
        <div className="schulte-actions">
          <button className="schulte-primary" type="button" onClick={newGame}>
            <IconRefresh size={20} aria-hidden="true" />
            {ui.newGame}
          </button>
          {phase === 'finished' && (
            <button className="schulte-secondary" type="button" onClick={shareResult}>
              <IconShare3 size={20} aria-hidden="true" />
              {ui.share}
            </button>
          )}
        </div>
      )}
      <p className="schulte-notice" role="status">
        {notice}
      </p>
      <Setup
        setup={setup}
        isLocked={phase === 'running'}
        ui={ui}
        format={format}
        onChange={changeSetup}
      />
      {phase === 'finished' && <NextGames label={ui.relatedGames} games={next} />}
    </section>
  );
}

type PaceProps = { name: string; done: number; count: number; isRival?: boolean };

/** How far a run has come. It never shows where a number is. */
function Pace({ name, done, count, isRival = false }: PaceProps) {
  return (
    <div className={`schulte-pace${isRival ? ' is-rival' : ''}`}>
      <span>{name}</span>
      <span className="schulte-track" aria-hidden="true">
        <span style={{ transform: `scaleX(${done / count})` }} />
      </span>
    </div>
  );
}
