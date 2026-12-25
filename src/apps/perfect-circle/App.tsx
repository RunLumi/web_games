import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconCircleDashed,
  IconPlayerPlay,
  IconRefresh,
  IconShare3,
  IconSparkles,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { formatPercent } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { EMPTY_RECORD, parseRecord, recordRun, type CircleRecord } from './best';
import { assessCircle, averageScore, type Point } from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
  }
}

const STORAGE_KEY = 'lumi.webgames.perfect-circle.v1';
const ATTEMPTS = 5;
const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

type Phase = 'ready' | 'playing' | 'finished';
type InputMode = 'pointer' | 'keyboard' | null;

function readRecord(): CircleRecord {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value ? parseRecord(JSON.parse(value)) : EMPTY_RECORD;
  } catch {
    return EMPTY_RECORD;
  }
}

function pathData(points: readonly Point[]) {
  return points
    .map(
      (point, index) =>
        `${index === 0 ? 'M' : 'L'} ${(point.x * 1000).toFixed(1)} ${(point.y * 1000).toFixed(1)}`,
    )
    .join(' ');
}

export default function App({ lang, ui, next }: AppProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [record, setRecord] = useState<CircleRecord>(EMPTY_RECORD);
  const [scores, setScores] = useState<number[]>([]);
  const [stroke, setStroke] = useState<Point[]>([]);
  const [assessment, setAssessment] = useState<ReturnType<typeof assessCircle> | null>(null);
  const [notice, setNotice] = useState('');
  const [newBest, setNewBest] = useState(false);
  const [keyboardCursor, setKeyboardCursor] = useState<Point>({ x: 0.5, y: 0.22 });
  const [showCursor, setShowCursor] = useState(false);
  const fullScreen = useGameFullscreen();
  const padRef = useRef<SVGSVGElement | null>(null);
  const pointsRef = useRef<Point[]>([]);
  const inputModeRef = useRef<InputMode>(null);
  const pointerIdRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);
  useEarlyTaps();

  const percent = (score: number) => formatPercent(lang, score / 100);
  const finalScore = averageScore(scores);

  useEffect(() => {
    void platform.gameReady();
    setRecord(readRecord());
    return () => {
      if (isPlayingRef.current) void platform.gameplayStop();
    };
  }, []);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: phase,
        attempts: scores.length,
        scores,
        average: phase === 'finished' ? finalScore : null,
        best: record.best,
        fullScreen: fullScreen.active,
      });
    return () => {
      delete window.render_game_to_text;
    };
  }, [phase, scores, finalScore, record.best, fullScreen.active]);

  function startRun() {
    pointsRef.current = [];
    inputModeRef.current = null;
    pointerIdRef.current = null;
    setStroke([]);
    setScores([]);
    setAssessment(null);
    setNotice('');
    setKeyboardCursor({ x: 0.5, y: 0.22 });
    setPhase('playing');
    if (!isPlayingRef.current) {
      isPlayingRef.current = true;
      void platform.gameplayStart();
    }
    requestAnimationFrame(() => padRef.current?.focus({ preventScroll: true }));
  }

  function beginStroke(point: Point, mode: Exclude<InputMode, null>) {
    if (phase !== 'playing' || scores.length >= ATTEMPTS) return;
    inputModeRef.current = mode;
    pointsRef.current = [point];
    setStroke(pointsRef.current);
    setAssessment(null);
    setNotice('');
  }

  function appendPoint(point: Point) {
    const previous = pointsRef.current.at(-1);
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) >= 0.002) {
      if (pointsRef.current.length < 2048) {
        pointsRef.current = [...pointsRef.current, point];
        setStroke(pointsRef.current);
      }
    }
  }

  function cancelStroke() {
    inputModeRef.current = null;
    pointerIdRef.current = null;
    pointsRef.current = [];
    setStroke([]);
    setAssessment(null);
  }

  function finishStroke() {
    if (!inputModeRef.current) return;
    inputModeRef.current = null;
    pointerIdRef.current = null;
    const result = assessCircle(pointsRef.current);
    setAssessment(result);
    if (!result.accepted) {
      setNotice(
        result.reason === 'too-short' || result.reason === 'too-small' ? ui.drawBigger : ui.closeLoop,
      );
      return;
    }

    const nextScores = [...scores, result.score];
    setScores(nextScores);
    setNotice(`${percent(result.score)} · ${nextScores.length} / ${ATTEMPTS}`);
    if (nextScores.length < ATTEMPTS) return;

    const resultScore = averageScore(nextScores);
    // Another tab may have saved a better run, and blocked storage must not lose this page's best.
    const stored = readRecord();
    const known = {
      best: Math.max(stored.best, record.best),
      completedRuns: Math.max(stored.completedRuns, record.completedRuns),
    };
    const nextRecord = recordRun(known, resultScore);
    setNewBest(resultScore > known.best);
    setRecord(nextRecord);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecord));
    } catch {
      // The result stays usable if storage is blocked.
    }
    setNotice('');
    setPhase('finished');
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      void platform.gameplayStop();
    }
  }

  /** Where the pointer is in the drawing itself, whatever the size or shape of its box. */
  function pointFromPointer(event: { clientX: number; clientY: number }): Point {
    const matrix = padRef.current?.getScreenCTM();
    if (!matrix) return { x: 0.5, y: 0.5 };
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: clamp(x / 1000, 0, 1), y: clamp(y / 1000, 0, 1) };
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    if (event.button > 0 || phase !== 'playing' || scores.length >= ATTEMPTS) return;
    // A second finger or a resting palm must not start the line again.
    if (inputModeRef.current === 'pointer') return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerIdRef.current = event.pointerId;
    beginStroke(pointFromPointer(event), 'pointer');
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (inputModeRef.current !== 'pointer' || pointerIdRef.current !== event.pointerId) return;
    // A quick hand passes many places between two frames; the browser keeps them.
    const passed = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const place of passed.length > 0 ? passed : [event]) appendPoint(pointFromPointer(place));
  }

  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    if (inputModeRef.current !== 'pointer' || pointerIdRef.current !== event.pointerId) return;
    appendPoint(pointFromPointer(event));
    finishStroke();
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (phase !== 'playing' || scores.length >= ATTEMPTS) return;
    if (event.key === 'Escape') {
      if (inputModeRef.current === 'keyboard') {
        event.preventDefault();
        cancelStroke();
      }
      return;
    }
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -0.035, y: 0 },
      ArrowRight: { x: 0.035, y: 0 },
      ArrowUp: { x: 0, y: -0.035 },
      ArrowDown: { x: 0, y: 0.035 },
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      const point = {
        x: clamp(keyboardCursor.x + move.x, 0.02, 0.98),
        y: clamp(keyboardCursor.y + move.y, 0.02, 0.98),
      };
      setKeyboardCursor(point);
      setShowCursor(true);
      if (inputModeRef.current === 'keyboard') appendPoint(point);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (event.repeat) return;
      if (inputModeRef.current === 'keyboard') {
        finishStroke();
      } else if (inputModeRef.current === null) {
        beginStroke(keyboardCursor, 'keyboard');
        setShowCursor(true);
      }
    }
  }

  async function share() {
    const lines = [ui.gameName, `${ui.average}: ${percent(finalScore)}`];
    const result = await shareResultLines(lines, ui);
    setNotice(result);
  }

  const padPath = pathData(stroke);
  const attemptLabel = `${Math.min(scores.length + (assessment?.accepted ? 0 : 1), ATTEMPTS)} / ${ATTEMPTS}`;
  return (
    <section
      ref={fullScreen.ref}
      className={`circle-game${fullScreen.fallback ? ' circle-game-fullscreen' : ''}`}
      data-phase={phase}
    >
      <header className="circle-head">
        <div className="circle-wordmark">
          <span className="circle-logo" aria-hidden="true">
            <IconCircleDashed />
          </span>
          <h2>{ui.gameName}</h2>
        </div>
        <div className="circle-tools">
          {phase === 'finished' && (
            <button
              className="circle-icon-button"
              type="button"
              aria-label={ui.share}
              title={ui.share}
              onClick={() => void share()}
            >
              <IconShare3 aria-hidden="true" />
            </button>
          )}
          <button
            className="circle-icon-button"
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
      </header>

      <div className="circle-stage">
        <div className="circle-meter" aria-label={ui.gameName}>
          <div className="circle-meter-number">
            {phase === 'finished'
              ? percent(finalScore)
              : assessment?.accepted
                ? percent(assessment.score)
                : '—'}
          </div>
          <div className="circle-meter-track" aria-hidden="true">
            {Array.from({ length: ATTEMPTS }, (_, index) => (
              <i key={index} className={index < scores.length ? 'is-filled' : ''} />
            ))}
          </div>
          <span className="circle-attempt-count" aria-hidden="true">
            {phase === 'playing'
              ? attemptLabel
              : phase === 'finished'
                ? `${ATTEMPTS} / ${ATTEMPTS}`
                : `0 / ${ATTEMPTS}`}
          </span>
        </div>

        <svg
          ref={padRef}
          className={`circle-pad${phase === 'playing' ? ' is-live' : ''}`}
          viewBox="0 0 1000 1000"
          role="application"
          tabIndex={phase === 'playing' ? 0 : -1}
          aria-label={ui.boardLabel}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space Escape"
          onKeyDown={onKeyDown}
          onFocus={() => setShowCursor(true)}
          onBlur={() => setShowCursor(false)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={cancelStroke}
          onContextMenu={(event) => event.preventDefault()}
        >
          <circle className="circle-pad-disc" cx="500" cy="500" r="488" />
          <path className="circle-crosshair" d="M500 70v860M70 500h860" />
          <circle className="circle-center" cx="500" cy="500" r="11" />
          <circle className="circle-satellite satellite-a" cx="500" cy="76" r="9" />
          <circle className="circle-satellite satellite-b" cx="924" cy="500" r="6" />
          {stroke.length > 1 && <path className="circle-stroke" d={padPath} />}
          {stroke.length > 0 && (
            <circle
              className="circle-start-dot"
              cx={stroke[0].x * 1000}
              cy={stroke[0].y * 1000}
              r="17"
            />
          )}
          {showCursor && phase === 'playing' && (
            <g
              className="circle-cursor"
              transform={`translate(${keyboardCursor.x * 1000} ${keyboardCursor.y * 1000})`}
            >
              <circle r="25" />
              <path d="M-38 0h76M0-38v76" />
            </g>
          )}
          {phase !== 'playing' && stroke.length === 0 && (
            <g className="circle-demo" aria-hidden="true">
              <path d="M290 545c0-118 81-205 188-208 117-4 224 89 224 207 0 116-91 210-208 210-110 0-204-85-204-193" />
              <circle cx="290" cy="545" r="10" />
              <path d="M290 545l18 17" />
            </g>
          )}
        </svg>

        <div className="circle-feedback" aria-live="polite" aria-atomic="true">
          {phase === 'ready' ? (
            <span className="circle-hint">
              <IconSparkles aria-hidden="true" /> {ui.summary}
            </span>
          ) : phase === 'finished' ? (
            <span className="circle-hint">
              <IconCheck aria-hidden="true" /> {newBest ? ui.newBest : `${ui.average}:`}{' '}
              {percent(finalScore)}
            </span>
          ) : notice ? (
            <span className={`circle-hint${assessment?.accepted ? ' is-positive' : ' is-retry'}`}>
              {assessment?.accepted ? (
                <IconCheck aria-hidden="true" />
              ) : (
                <IconRefresh aria-hidden="true" />
              )}
              {notice}
            </span>
          ) : (
            <span className="circle-hint">
              <i className="circle-live-dot" /> {ui.summary}
            </span>
          )}
        </div>

        <div className="circle-actions">
          {phase === 'ready' && (
            <button className="circle-primary" type="button" onClick={startRun}>
              <IconPlayerPlay aria-hidden="true" /> <span>{ui.start}</span>
            </button>
          )}
          {phase === 'finished' && (
            <button className="circle-primary" type="button" onClick={startRun}>
              <IconRefresh aria-hidden="true" /> <span>{ui.newGame}</span>
            </button>
          )}
          {phase === 'playing' && (
            <span className="circle-key-hint" aria-hidden="true">
              <kbd>↑</kbd>
              <kbd>←</kbd>
              <kbd>↓</kbd>
              <kbd>→</kbd>
              <b>↵</b>
            </span>
          )}
        </div>
      </div>

      <footer className="circle-footer">
        <div className="circle-best">
          <span>{ui.best}</span>
          <strong>{record.best ? percent(record.best) : '—'}</strong>
        </div>
        {notice && phase === 'finished' && <span className="circle-notice">{notice}</span>}
        <span className="circle-local-note">{ui.processedLocally}</span>
      </footer>
      {phase === 'finished' && <NextGames label={ui.relatedGames} games={next} />}
    </section>
  );
}
