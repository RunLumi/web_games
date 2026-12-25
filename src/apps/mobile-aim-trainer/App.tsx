import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBolt,
  IconCheck,
  IconClock,
  IconPlayerPlay,
  IconRefresh,
  IconShare3,
  IconTarget,
  IconX,
} from '@tabler/icons-react';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { useRoundClock } from '../../lib/game/use-round-clock';
import { formatNumber, gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import {
  accuracyOf,
  createRun,
  isFinished,
  tapTarget,
  TARGET_COUNT,
  type Point,
  type Run,
} from './rules';
import { emptySaved, parseSaved, saveBest, type Saved } from './best';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type Phase = 'ready' | 'running' | 'finished';
const STORAGE_KEY = 'lumi.webgames.mobile-aim-trainer.v1';
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

function readSaved(): Saved {
  try {
    return parseSaved(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return emptySaved;
  }
}

export default function App({ lang, ui, next }: AppProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [run, setRun] = useState<Run>(() => createRun(1));
  const [saved, setSaved] = useState<Saved>(emptySaved);
  const [now, setNow] = useState(0);
  const [reticle, setReticle] = useState<Point>({ x: 0.5, y: 0.5 });
  const [feedback, setFeedback] = useState<'miss' | 'hit' | null>(null);
  const [notice, setNotice] = useState('');
  const [newBest, setNewBest] = useState(false);
  const fullScreen = useGameFullscreen();
  const clock = useRoundClock();
  const runRef = useRef(run);
  const phaseRef = useRef(phase);
  const reticleRef = useRef(reticle);
  const gameRef = useRef<HTMLElement | null>(null);
  const fieldRef = useRef<HTMLDivElement | null>(null);
  const isPlaying = useRef(false);
  const savedRef = useRef<Saved>(emptySaved);
  const lastShotDown = useRef(false);
  useEarlyTaps();

  const number = useMemo(() => gameNumberFormatter(lang), [lang]);
  const formatMs = useCallback(
    (milliseconds: number) => {
      const seconds = new Intl.NumberFormat(number.resolvedOptions().locale, {
        numberingSystem: number.resolvedOptions().numberingSystem,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        useGrouping: false,
      });
      return `${seconds.format(milliseconds / 1000)}s`;
    },
    [number],
  );
  const setPlaying = useCallback((playing: boolean) => {
    if (isPlaying.current === playing) return;
    isPlaying.current = playing;
    void (playing ? platform.gameplayStart() : platform.gameplayStop());
  }, []);

  useEffect(() => {
    savedRef.current = readSaved();
    setSaved(savedRef.current);
    void platform.gameReady();
    return () => {
      setPlaying(false);
      clock.stop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [setPlaying]);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== 'running') return;
    requestAnimationFrame(() => fieldRef.current?.focus({ preventScroll: true }));
    let frame = 0;
    const update = () => {
      setNow(Math.floor((clock.read() * 10) / 100) * 100);
      frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, [clock.read, phase]);

  useEffect(() => {
    reticleRef.current = reticle;
  }, [reticle]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: phaseRef.current,
        targetIndex: runRef.current.targetIndex,
        hits: runRef.current.hits,
        misses: runRef.current.misses,
        elapsedMs: phaseRef.current === 'running' ? clock.read() * 10 : runRef.current.elapsedMs,
        accuracy: accuracyOf(runRef.current),
        fullScreen: fullScreen.active,
        bestMs: saved.bestMs,
        target: runRef.current.targets[runRef.current.targetIndex] ?? null,
      });
    window.advanceTime = (milliseconds) => {
      clock.skip(milliseconds);
      setNow(clock.read() * 10);
    };
  });

  function startRound() {
    const created = createRun(randomSeed());
    runRef.current = created;
    clock.start();
    setRun(created);
    setNow(0);
    setFeedback(null);
    setNotice('');
    setNewBest(false);
    phaseRef.current = 'running';
    setPhase('running');
    setPlaying(true);
  }

  const finishRound = useCallback(
    (finished: Run) => {
      clock.stop();
      phaseRef.current = 'finished';
      setPhase('finished');
      setNow(finished.elapsedMs);
      setPlaying(false);
      // Another tab may have saved a better time, and blocked storage must not lose this page's best.
      const latest = saveBest(savedRef.current, readSaved().bestMs ?? 0);
      const changed = saveBest(latest, finished.elapsedMs);
      savedRef.current = changed;
      setSaved(changed);
      setNewBest(changed !== latest);
      if (changed !== latest) {
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));
        } catch {
          // The result remains available for this page even when storage is blocked.
        }
      }
      requestAnimationFrame(() => gameRef.current?.querySelector<HTMLElement>('.aim-result')?.focus());
    },
    [clock.stop, setPlaying],
  );

  const shootAt = useCallback(
    (point: Point) => {
      if (phaseRef.current !== 'running') return;
      const current = runRef.current;
      const elapsed = Math.max(current.elapsedMs, clock.read() * 10);
      const fieldSize = fieldRef.current?.getBoundingClientRect().width ?? 320;
      const outcome = tapTarget(current, point, elapsed, fieldSize);
      runRef.current = outcome.run;
      setRun(outcome.run);
      setNow(outcome.run.elapsedMs);
      if (outcome.tap === 'miss') {
        setFeedback('miss');
        window.setTimeout(() => setFeedback((active) => (active === 'miss' ? null : active)), 240);
      } else {
        setFeedback('hit');
        window.setTimeout(() => setFeedback((active) => (active === 'hit' ? null : active)), 120);
      }
      if (isFinished(outcome.run)) finishRound(outcome.run);
    },
    [clock.read, finishRound],
  );

  function pointerPoint(event: ReactPointerEvent<HTMLDivElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
    const y = clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
    const point = { x, y };
    reticleRef.current = point;
    setReticle(point);
    return point;
  }

  function handleFieldPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (phaseRef.current !== 'running' || event.button > 0) return;
    const point = pointerPoint(event);
    shootAt(point);
    lastShotDown.current = isFinished(runRef.current);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (phaseRef.current !== 'running') return;
    const step = event.shiftKey ? 0.12 : 0.04;
    const delta: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const move = delta[event.key];
    if (move) {
      event.preventDefault();
      const next = {
        x: clamp(reticleRef.current.x + move.x, 0.1, 0.9),
        y: clamp(reticleRef.current.y + move.y, 0.1, 0.9),
      };
      reticleRef.current = next;
      setReticle(next);
    } else if (event.key === ' ' || event.key === 'Enter') {
      // On the target itself the key presses that button, which shoots at the target.
      if (event.target !== event.currentTarget && !event.repeat) return;
      event.preventDefault();
      if (event.repeat) return;
      shootAt(reticleRef.current);
    }
  }

  // A press on the target reaches the field, so a shot counts on the way down like any other.
  // Only a click without a press is left: a keyboard or a screen reader.
  function handleTargetClick(event: ReactMouseEvent<HTMLButtonElement>) {
    if (event.detail !== 0) return;
    shootAt(currentTarget);
    requestAnimationFrame(() => fieldRef.current?.focus({ preventScroll: true }));
  }

  async function share() {
    const lines = [
      ui.gameName,
      `${ui.yourTime}: ${formatMs(run.elapsedMs)}`,
      `${ui.accuracy}: ${formatNumber(lang, accuracyOf(run), { style: 'percent', maximumFractionDigits: 0 })}`,
      `${ui.misses}: ${number.format(run.misses)}`,
    ];
    const result = await shareResultLines(lines, ui);
    setNotice(result);
  }

  const currentTarget = run.targets[run.targetIndex];
  const resultAccuracy = formatNumber(lang, accuracyOf(run), {
    style: 'percent',
    maximumFractionDigits: 0,
  });
  const elapsed = phase === 'running' ? Math.max(now, clock.read() * 10) : run.elapsedMs;
  return (
    <section
      ref={(node) => {
        gameRef.current = node;
        fullScreen.ref.current = node;
      }}
      className={`aim-game${fullScreen.fallback ? ' aim-game-fullscreen' : ''}`}
      data-phase={phase}
      onPointerDownCapture={() => {
        lastShotDown.current = false;
      }}
      onClickCapture={(event) => {
        // The tap that hit the last target must not also press what the result shows in its place.
        if (!lastShotDown.current || event.detail === 0) return;
        lastShotDown.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <div className="aim-top">
        <div className="aim-brand">
          <span className="aim-brand-mark">
            <IconTarget aria-hidden="true" />
          </span>
          <h2>{ui.gameName}</h2>
        </div>
        <div className="aim-tools">
          {phase === 'finished' && (
            <button
              className="aim-tool"
              type="button"
              aria-label={ui.share}
              title={ui.share}
              onClick={() => void share()}
            >
              <IconShare3 aria-hidden="true" />
            </button>
          )}
          <button
            className="aim-tool"
            type="button"
            data-fullscreen-toggle
            aria-label={ui.fullscreen}
            title={ui.fullscreen}
            aria-pressed={fullScreen.active}
            onClick={() => void fullScreen.toggle()}
          >
            {fullScreen.active ? (
              <IconArrowsMinimize aria-hidden="true" />
            ) : (
              <IconArrowsMaximize aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {phase === 'ready' && (
        <div className="aim-ready">
          <div className="aim-ready-art" aria-hidden="true">
            <span className="aim-orbit orbit-one" />
            <span className="aim-orbit orbit-two" />
            <span className="aim-demo-target">
              <i />
            </span>
            <span className="aim-demo-spark spark-one">+</span>
            <span className="aim-demo-spark spark-two">✳</span>
          </div>
          <div className="aim-ready-copy">
            <span className="aim-eyebrow">
              <IconBolt aria-hidden="true" /> {number.format(TARGET_COUNT)}{' '}
              <span aria-hidden="true">·</span> {ui.hits}
            </span>
            <button className="aim-start" type="button" onClick={startRound}>
              <IconPlayerPlay aria-hidden="true" /> <span>{ui.start}</span>
            </button>
            {saved.bestMs !== null && (
              <p className="aim-best-line">
                <IconClock aria-hidden="true" />
                <span>{ui.best}</span>
                <strong>{formatMs(saved.bestMs)}</strong>
              </p>
            )}
          </div>
        </div>
      )}

      {phase === 'running' && currentTarget && (
        <div className="aim-play">
          <div className="aim-hud">
            <div
              className="aim-progress"
              role="progressbar"
              aria-label={ui.gameName}
              aria-valuemin={0}
              aria-valuemax={TARGET_COUNT}
              aria-valuenow={run.targetIndex}
            >
              {Array.from({ length: TARGET_COUNT }, (_, index) => (
                <i
                  key={index}
                  className={
                    index < run.targetIndex ? 'is-done' : index === run.targetIndex ? 'is-current' : ''
                  }
                />
              ))}
            </div>
            <span className="aim-clock" aria-label={`${ui.yourTime}: ${formatMs(elapsed)}`}>
              <IconClock aria-hidden="true" /> {formatMs(elapsed)}
            </span>
          </div>
          <div
            className={`aim-field${feedback ? ` is-${feedback}` : ''}`}
            ref={fieldRef}
            data-aim-field
            role="group"
            tabIndex={0}
            aria-label={ui.boardLabel}
            aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Space Enter"
            onPointerDown={handleFieldPointerDown}
            onKeyDown={handleKeyDown}
            onPointerMove={(event) => {
              if (event.pointerType === 'mouse') pointerPoint(event);
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <div className="aim-field-grid" aria-hidden="true" />
            <div className="aim-field-glow" aria-hidden="true" />
            <button
              className="aim-target"
              type="button"
              data-target
              data-target-index={run.targetIndex}
              aria-label={`${ui.gameName} ${number.format(run.targetIndex + 1)} / ${number.format(TARGET_COUNT)}`}
              style={{ left: `${currentTarget.x * 100}%`, top: `${currentTarget.y * 100}%` }}
              onClick={handleTargetClick}
            >
              <span className="aim-target-halo" />
              <span className="aim-target-ring" />
              <span className="aim-target-core" />
            </button>
            <span
              className="aim-reticle"
              aria-hidden="true"
              style={{ left: `${reticle.x * 100}%`, top: `${reticle.y * 100}%` }}
            >
              <i />
            </span>
            <div className="aim-key-hint" aria-hidden="true">
              <span>↑</span>
              <span className="key-row">
                <i>←</i>
                <i>↓</i>
                <i>→</i>
              </span>
              <b>↵</b>
            </div>
          </div>
          <div className="aim-foot-hud">
            <span aria-label={`${ui.hits}: ${number.format(run.hits)}`}>
              <IconCheck aria-hidden="true" /> {number.format(run.hits)}
            </span>
            <span className="aim-hit-marker" aria-hidden="true">
              <i />
            </span>
            <span aria-label={`${ui.misses}: ${number.format(run.misses)}`}>
              <IconX aria-hidden="true" /> {number.format(run.misses)}
            </span>
          </div>
        </div>
      )}

      {phase === 'finished' && (
        <div className="aim-result" tabIndex={-1}>
          <div className="aim-result-burst" aria-hidden="true">
            <IconTarget />
          </div>
          <span className="aim-eyebrow">{newBest ? ui.newBest : ui.yourTime}</span>
          <strong className="aim-result-time">{formatMs(run.elapsedMs)}</strong>
          <div className="aim-result-stats">
            <div>
              <IconCheck aria-hidden="true" />
              <strong>{resultAccuracy}</strong>
              <span>{ui.accuracy}</span>
            </div>
            <div>
              <IconX aria-hidden="true" />
              <strong>{number.format(run.misses)}</strong>
              <span>{ui.misses}</span>
            </div>
            <div>
              <IconClock aria-hidden="true" />
              <strong>{formatMs(run.elapsedMs / TARGET_COUNT)}</strong>
              <span>{ui.perTarget}</span>
            </div>
          </div>
          <button className="aim-start aim-retry" type="button" onClick={startRound}>
            <IconRefresh aria-hidden="true" />
            <span>{ui.newGame}</span>
          </button>
          {notice && (
            <p className="aim-notice" role="status">
              {notice}
            </p>
          )}
        </div>
      )}

      {phase === 'running' && (
        <span className="aim-live" role="status" aria-live="polite">
          {feedback === 'miss' ? ui.miss : ''}
        </span>
      )}
      {phase === 'finished' && saved.bestMs !== null && !newBest && (
        <p className="aim-saved-best">
          <IconClock aria-hidden="true" /> {ui.best} · {formatMs(saved.bestMs)}
        </p>
      )}
      {phase === 'finished' && <NextGames label={ui.relatedGames} games={next} />}
    </section>
  );
}
