import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconEye,
  IconPlayerPlay,
  IconRefresh,
  IconShare3,
  IconVolume,
  IconVolumeOff,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useRoundClock } from '../../lib/game/use-round-clock';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { bestOf, defaultSaved, parseSaved, saveScore, type Saved } from './best';
import { challengeFragment, isChallengeLink, readChallenge, type Challenge } from './link';
import { Panes } from './Panes';
import { frameAt } from './playback';
import {
  scoreOf,
  startDuel,
  startRound,
  tapDuel,
  tapRound,
  type Duel,
  type Round,
  type Setup as SetupValue,
} from './rules';
import { Setup } from './Setup';
import { playTone, wakeTones } from './tones';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

/** `review` shows the sequence once more after the end. */
type Phase = 'ready' | 'watching' | 'input' | 'finished' | 'review';
type Game = { kind: 'solo'; round: Round } | { kind: 'duel'; duel: Duel };

const STORAGE_KEY = 'lumi.webgames.sequence-memory.v1';
const FRAME_MS = 30;
const TAP_LIGHT_MS = 240;
const TAP_GAP_MS = 60;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const stepsOf = (game: Game) => (game.kind === 'solo' ? game.round.steps : game.duel.steps);
const enteredOf = (game: Game) => (game.kind === 'solo' ? game.round.entered : game.duel.entered);
const missOf = (game: Game) => (game.kind === 'solo' ? game.round.miss : game.duel.miss);
/** The steps repeated without a mistake; in a duel, the length both players had reached. */
const reachedOf = (game: Game) => (game.kind === 'solo' ? scoreOf(game.round) : game.duel.steps.length);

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
    // The best scores then last only as long as this page.
  }
}

/** On a short screen the lowest panes can be out of sight, and a light there would be missed. */
function showWindow(root: HTMLElement | null) {
  const panes = root?.querySelector('.sequence-stage')?.getBoundingClientRect();
  if (!panes || (panes.top >= 0 && panes.bottom <= window.innerHeight)) return;
  root?.querySelector('.sequence-task')?.scrollIntoView({ block: 'start' });
}

export default function App({ lang, ui, next }: AppProps) {
  const [saved, setSaved] = useState<Saved>(defaultSaved);
  const [setup, setSetup] = useState<SetupValue>(defaultSaved.setup);
  const [players, setPlayers] = useState<1 | 2>(1);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [phase, setPhase] = useState<Phase>('ready');
  const [game, setGame] = useState<Game>(() => ({
    kind: 'solo',
    round: startRound(defaultSaved.setup, 1),
  }));
  /** The score to beat, fixed when a game starts. */
  const [rival, setRival] = useState(0);
  const [isNewBest, setIsNewBest] = useState(false);
  const [lit, setLit] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  /** Counts the games, so that a new one started during another still moves the focus. */
  const [gameNumber, setGameNumber] = useState(0);
  const [isReviewed, setIsReviewed] = useState(false);
  const fullScreen = useGameFullscreen();
  const clock = useRoundClock();
  const { read: readClock, start: startClock, stop: stopClock } = clock;
  const gameRef = useRef(game);
  const phaseRef = useRef(phase);
  const openedLink = useRef('');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const moveFocusTo = useRef<'panes' | 'result' | null>(null);
  const isPlaying = useRef(false);
  const tapLight = useRef<number | undefined>(undefined);
  const hasSound = useRef(saved.sound);
  hasSound.current = saved.sound;
  useEarlyTaps();

  const { format } = useMemo(() => gameNumberFormatter(lang), [lang]);
  const words = useMemo(() => ({ wrong: ui.wrong, right: ui.right }), [ui]);
  const isOver = phase === 'finished' || phase === 'review';
  const isRunning = phase === 'watching' || phase === 'input';
  const steps = stepsOf(game);
  const entered = enteredOf(game);

  const enter = useCallback((to: Phase) => {
    phaseRef.current = to;
    setPhase(to);
  }, []);

  /** Tell the host about each start and each stop once. */
  const setPlaying = useCallback((playing: boolean) => {
    if (isPlaying.current === playing) return;
    isPlaying.current = playing;
    void (playing ? platform.gameplayStart() : platform.gameplayStop());
  }, []);

  function prepare(changed: SetupValue, count: 1 | 2, opened: Challenge | null, kept: Saved) {
    window.clearTimeout(tapLight.current);
    clock.stop();
    setSetup(changed);
    setPlayers(count);
    setChallenge(opened);
    setRival(opened ? opened.score : bestOf(kept, changed));
    setIsNewBest(false);
    setNotice('');
    setLit(null);
    enter('ready');
    setPlaying(false);
  }

  // Saved settings come first, so a linked sequence opens on top of them.
  useEffect(() => {
    void platform.gameReady();
    const showSaved = () => {
      const kept = readSaved(defaultSaved);
      setSaved(kept);
      prepare(kept.setup, kept.players, null, kept);
    };
    showSaved();
    const openLink = () => {
      const { hash } = window.location;
      const linked = readChallenge(hash);
      if (openedLink.current && (!hash || (isChallengeLink(hash) && !linked))) {
        // The Back button has left the friend's sequence.
        openedLink.current = '';
        showSaved();
        return;
      }
      // A skip link and the Back button can repeat the same fragment; keep the round.
      if (!linked || hash === openedLink.current) return;
      openedLink.current = hash;
      prepare({ board: linked.board, order: linked.order }, 1, linked, defaultSaved);
    };
    openLink();
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      window.clearTimeout(tapLight.current);
      setPlaying(false);
    };
    // The setters and the clock never change; this runs once.
  }, []);

  // The playback. The clock stands still on a hidden page, and the sequence then starts again.
  useEffect(() => {
    if (phase !== 'watching' && phase !== 'review') return;
    let shown: number | null = null;
    const { board } = setup;
    const show = () => {
      const { step, done } = frameAt(steps.length, readClock() * 10);
      if (step !== shown) {
        shown = step;
        setLit(step === null ? null : steps[step]);
        if (step !== null && hasSound.current) playTone(board, steps[step]);
      }
      if (!done) return;
      stopClock();
      if (phase === 'review') setIsReviewed(true);
      enter(phase === 'review' ? 'finished' : 'input');
    };
    const timer = window.setInterval(show, FRAME_MS);
    const startAgain = () => {
      if (document.visibilityState === 'visible') startClock();
    };
    document.addEventListener('visibilitychange', startAgain);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', startAgain);
    };
    // Only what a playback needs: another render must not start its current note again.
  }, [phase, steps, setup, readClock, startClock, stopClock, enter]);

  // The focused button goes away when a game starts or ends, so the focus moves on.
  useEffect(() => {
    if (!moveFocusTo.current) return;
    if (moveFocusTo.current === 'panes') showWindow(rootRef.current);
    const goal = moveFocusTo.current === 'panes' ? '[data-pane][tabindex="0"]' : '.sequence-score';
    rootRef.current?.querySelector<HTMLElement>(goal)?.focus({ preventScroll: true });
    moveFocusTo.current = null;
  }, [phase, gameNumber]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: phase,
        players,
        board: setup.board,
        order: players === 1 ? setup.order : 'forward',
        // Not before the start: the sequence is hidden from the player too.
        steps: phase === 'ready' ? null : steps,
        entered: phase === 'ready' ? 0 : entered,
        score: phase === 'ready' ? 0 : reachedOf(game),
        turn: game.kind === 'duel' ? game.duel.turn + 1 : null,
        winner: game.kind === 'duel' && game.duel.winner !== null ? game.duel.winner + 1 : null,
        rival: players === 1 && rival ? { friend: Boolean(challenge), score: rival } : null,
        lit,
        sound: saved.sound,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = (milliseconds) => clock.skip(milliseconds);
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  function keep(changes: Partial<Saved>): Saved {
    const kept = { ...readSaved(saved), ...changes };
    setSaved(kept);
    store(kept);
    return kept;
  }

  function begin(seed: number) {
    const started: Game =
      players === 1
        ? { kind: 'solo', round: startRound(setup, seed) }
        : { kind: 'duel', duel: startDuel(setup.board) };
    window.clearTimeout(tapLight.current);
    if (saved.sound) wakeTones();
    moveFocusTo.current = 'panes';
    setGameNumber((number) => number + 1);
    setIsReviewed(false);
    // Another tab may have a better score by now.
    if (!challenge) setRival(bestOf(readSaved(saved), setup));
    gameRef.current = started;
    setGame(started);
    setIsNewBest(false);
    setNotice('');
    setLit(null);
    setPlaying(true);
    if (players === 1) clock.start();
    enter(players === 1 ? 'watching' : 'input');
  }

  /** After this a reload does not bring the friend's sequence back. */
  function leaveChallenge() {
    if (!challenge) return;
    openedLink.current = '';
    setChallenge(null);
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }

  function newGame() {
    leaveChallenge();
    setRival(bestOf(keep({ setup, players }), setup));
    begin(randomSeed());
  }

  function changeSetup(changed: SetupValue, count: 1 | 2) {
    // A tap on the current choice must not throw away a result or a friend's sequence.
    if (changed.board === setup.board && changed.order === setup.order && count === players) return;
    leaveChallenge();
    prepare(changed, count, null, keep({ setup: changed, players: count }));
  }

  function toggleSound() {
    const sound = !saved.sound;
    if (sound) wakeTones();
    keep({ sound });
  }

  function finish(ended: Game) {
    moveFocusTo.current = 'result';
    window.clearTimeout(tapLight.current);
    setLit(null);
    enter('finished');
    setPlaying(false);
    // A friend's sequence can be opened again and learnt, so it never counts as a best.
    if (ended.kind === 'duel' || challenge) return;
    const latest = readSaved(saved);
    const kept = saveScore(latest, setup, scoreOf(ended.round));
    if (kept === latest) return;
    setSaved(kept);
    store(kept);
    setIsNewBest(true);
  }

  /** Light a tapped pane. A second tap on it goes dark first, or two taps would look like one. */
  function lightTap(tile: number) {
    const shine = () => {
      setLit(tile);
      tapLight.current = window.setTimeout(() => setLit(null), TAP_LIGHT_MS);
    };
    window.clearTimeout(tapLight.current);
    if (lit !== tile) {
      shine();
      return;
    }
    setLit(null);
    tapLight.current = window.setTimeout(shine, TAP_GAP_MS);
  }

  // Taps can come faster than the screen is drawn, so they are played on the refs.
  function tap(tile: number) {
    if (phaseRef.current !== 'input') return;
    const before = gameRef.current;
    let after: Game;
    let isComplete = false;
    if (before.kind === 'solo') {
      const result = tapRound(before.round, tile);
      after = { kind: 'solo', round: result.round };
      isComplete = result.tap === 'complete';
    } else {
      after = { kind: 'duel', duel: tapDuel(before.duel, tile).duel };
    }
    gameRef.current = after;
    setGame(after);
    if (saved.sound) {
      wakeTones();
      playTone(setup.board, tile);
    }
    if (after.kind === 'solo' ? after.round.status !== 'playing' : after.duel.winner !== null) {
      finish(after);
      return;
    }
    lightTap(tile);
    if (!isComplete) return;
    clock.start();
    enter('watching');
  }
  const latestTap = useRef(tap);
  latestTap.current = tap;
  const onTap = useCallback((tile: number) => latestTap.current(tile), []);

  function review() {
    if (phase === 'review') return;
    setNotice('');
    clock.start();
    enter('review');
  }

  async function shareResult() {
    if (game.kind !== 'solo') return;
    const score = scoreOf(game.round);
    const side = format(Math.sqrt(setup.board));
    const lines = [
      `${ui.gameName} ${side} × ${side}`,
      ...(setup.order === 'backward' ? [ui.backward] : []),
      `${ui.steps}: ${format(score)}`,
    ];
    const fragment = challengeFragment({ ...setup, seed: game.round.seed, score });
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  const reached = reachedOf(game);
  const rivalName = challenge ? ui.friend : ui.best;
  const hasRival = players === 1 && rival > 0;
  const sign = reached > rival ? '>' : reached < rival ? '<' : '=';
  const task =
    game.kind === 'duel'
      ? `${ui.player} ${format(game.duel.turn + 1)}: ${entered < steps.length ? ui.repeat : ui.addOne}`
      : setup.order === 'forward'
        ? ui.repeat
        : ui.repeatBack;
  const outcome =
    game.kind === 'duel'
      ? `${ui.winner} ${ui.player} ${format((game.duel.winner ?? 0) + 1)}`
      : isNewBest
        ? ui.newRecord
        : '';
  const message = {
    ready: '',
    watching: ui.watch,
    input: task,
    finished: outcome,
    review: ui.watch,
  }[phase];
  // The lights say nothing to a screen reader, so the sequence is read out when it has been shown.
  const list = steps.map((tile) => format(tile + 1)).join(', ');
  const miss = missOf(game);
  const versus = hasRival && !isNewBest ? `${rivalName}: ${format(rival)}.` : '';
  const spoken = {
    ready: '',
    watching: ui.watch,
    input: game.kind === 'solo' ? `${list}. ${task}` : task,
    finished: [
      miss && `${ui.wrong}: ${format(miss.tapped + 1)}. ${ui.right}: ${format(miss.right + 1)}.`,
      `${ui.steps}: ${format(reached)}.`,
      versus,
      outcome,
      isReviewed && `${list}.`,
    ]
      .filter(Boolean)
      .join(' '),
    review: ui.watch,
  }[phase];
  const shownScore = isOver ? reached : steps.length;

  return (
    <section
      ref={fullScreen.ref}
      className={`sequence-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <p className="sr-only" role="status">
        {spoken}
      </p>
      <div className="sequence-frame" ref={rootRef}>
        <header className="sequence-top">
          <p className="sequence-score" tabIndex={-1}>
            <strong>{phase === 'ready' ? '–' : format(shownScore)}</strong>
            <span>{ui.steps}</span>
          </p>
          {hasRival && (
            <p className="sequence-rival">
              <strong>{format(rival)}</strong>
              <span>{rivalName}</span>
            </p>
          )}
          <span className="sequence-tools">
            <button
              className="sequence-tool"
              type="button"
              aria-label={ui.sound}
              title={ui.sound}
              aria-pressed={saved.sound}
              onClick={toggleSound}
            >
              {saved.sound ? (
                <IconVolume size={20} aria-hidden="true" />
              ) : (
                <IconVolumeOff size={20} aria-hidden="true" />
              )}
            </button>
            <button
              className="sequence-tool"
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
          </span>
        </header>

        {phase !== 'ready' && (
          <div className={`sequence-task${phase === 'input' ? ' is-open' : ''}`} aria-hidden="true">
            <p>
              {message}
              {isOver && hasRival && !isNewBest && (
                <span dir="ltr">
                  <span dir="auto">{ui.you}</span> {format(reached)} <b>{sign}</b> {format(rival)}{' '}
                  <span dir="auto">{rivalName}</span>
                </span>
              )}
            </p>
            <span className="sequence-track">
              <span
                style={{
                  transform: `scaleX(${phase === 'input' && steps.length ? entered / steps.length : 0})`,
                }}
              />
            </span>
          </div>
        )}

        <div className="sequence-stage" data-board={setup.board}>
          <Panes
            key={setup.board}
            board={setup.board}
            lit={lit}
            miss={phase === 'finished' ? miss : null}
            words={words}
            isOpen={phase === 'input'}
            label={ui.boardLabel}
            format={format}
            onTap={onTap}
          />
          {phase === 'ready' && (
            <button
              className="sequence-primary sequence-start"
              type="button"
              onClick={() => begin(challenge?.seed ?? randomSeed())}
            >
              <IconPlayerPlay size={22} aria-hidden="true" />
              {ui.start}
            </button>
          )}
        </div>

        {phase !== 'ready' && (
          <div className="sequence-actions">
            <button className="sequence-primary" type="button" onClick={newGame}>
              <IconRefresh size={20} aria-hidden="true" />
              {ui.newGame}
            </button>
            {isOver && game.kind === 'solo' && reached > 0 && (
              <button className="sequence-secondary" type="button" onClick={shareResult}>
                <IconShare3 size={20} aria-hidden="true" />
                {ui.share}
              </button>
            )}
            {isOver && steps.length > 0 && (
              <button
                className="sequence-secondary"
                type="button"
                aria-disabled={phase === 'review'}
                onClick={review}
              >
                <IconEye size={20} aria-hidden="true" />
                {ui.watchAgain}
              </button>
            )}
          </div>
        )}
        <p className="sequence-notice" role="status">
          {notice}
        </p>
        <Setup
          setup={setup}
          players={players}
          isLocked={isRunning}
          ui={ui}
          format={format}
          onChange={changeSetup}
        />
        {isOver && <NextGames label={ui.relatedGames} games={next} />}
      </div>
    </section>
  );
}
