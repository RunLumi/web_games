import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconBrain,
  IconCheck,
  IconClock,
  IconShare3,
  IconSparkles,
  IconTrophy,
  IconX,
} from '@tabler/icons-react';
import { platform } from '../../lib/game/platform';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { answerSprint, createSprint, startSprint, tickSprint, visibleQuestion } from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

function roundSeed() {
  const values = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(values);
  else values[0] = Date.now() >>> 0;
  return values[0];
}

export default function App({ lang, ui }: AppProps<Record<string, string>, Record<string, string>>) {
  const [game, setGame] = useState(() => createSprint(0x4c554d49));
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const stateRef = useRef(game);
  const startButton = useRef<HTMLButtonElement | null>(null);
  const answerButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const restoreAnswerFocus = useRef<number | null>(null);
  const restoreStartFocus = useRef(false);
  const fullScreen = useGameFullscreen();
  const number = gameNumberFormatter(lang);
  const question = game.question;
  const secondsLeft = Math.ceil(game.remainingMs / 1000);
  const timerWidth = `${(game.remainingMs / 60_000) * 100}%`;

  useEffect(() => {
    void platform.gameReady();
    return () => {
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  useEffect(() => {
    const interval =
      game.status === 'running'
        ? window.setInterval(() => {
            if (document.visibilityState === 'visible') {
              setGame((current) => tickSprint(current, 250));
            }
          }, 250)
        : undefined;
    return () => {
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [game.status]);

  useEffect(() => {
    if (game.status === 'finished') void platform.gameplayStop();
  }, [game.status]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 240);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  useEffect(() => {
    if (game.status === 'ready' && restoreStartFocus.current) {
      startButton.current?.focus();
      restoreStartFocus.current = false;
      return;
    }
    const choiceIndex = restoreAnswerFocus.current;
    if (game.status !== 'running' || choiceIndex === null) return;
    answerButtons.current[choiceIndex]?.focus();
    restoreAnswerFocus.current = null;
  }, [game.questionIndex, game.status]);

  useEffect(() => {
    stateRef.current = game;
    window.render_game_to_text = () => {
      const current = stateRef.current;
      return JSON.stringify({
        mode: current.status,
        timeLeftSeconds: Math.ceil(current.remainingMs / 1000),
        score: current.score,
        streak: current.streak,
        question: current.status === 'running' ? visibleQuestion(current.question) : null,
        fullScreen: fullScreen.active,
      });
    };
    window.advanceTime = (milliseconds) => {
      setGame((current) => tickSprint(current, milliseconds));
    };
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, fullScreen.active]);

  function startRound() {
    const activeElement = document.activeElement;
    restoreAnswerFocus.current =
      activeElement instanceof HTMLButtonElement &&
      activeElement === startButton.current &&
      activeElement.matches(':focus-visible')
        ? 0
        : null;
    restoreStartFocus.current = false;
    setGame(startSprint(createSprint(roundSeed())));
    setNotice('');
    setFeedback(null);
    void platform.gameplayStart();
  }

  function chooseAnswer(answer: number, choiceIndex: number) {
    const activeElement = document.activeElement;
    restoreAnswerFocus.current =
      activeElement instanceof HTMLElement &&
      activeElement.closest('.mental-answers') !== null &&
      activeElement.matches(':focus-visible')
        ? choiceIndex
        : null;
    try {
      const result = answerSprint(game, answer);
      setGame(result.state);
      setFeedback(result.correct ? 'correct' : 'wrong');
      setNotice('');
    } catch {
      // Ignore malformed or stale input; choices are native buttons.
    }
  }

  function newRound() {
    const activeElement = document.activeElement;
    restoreStartFocus.current =
      activeElement instanceof HTMLElement &&
      activeElement.closest('.mental-finish-actions') !== null &&
      activeElement.matches(':focus-visible');
    setGame(createSprint(roundSeed()));
    setNotice('');
    setFeedback(null);
    restoreAnswerFocus.current = null;
  }

  async function shareResult() {
    const text = `${ui.resultTitle}: ${number.format(game.score)}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
        setNotice(ui.resultShared);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setNotice(ui.resultShared);
      } else setNotice(ui.shareUnavailable);
    } catch {
      setNotice(ui.shareUnavailable);
    }
  }

  const equation: ReactNode[] = [
    <span key="a">{number.format(question.a)}</span>,
    <span key="operator" className="math-operator" aria-hidden="true">
      {question.operator}
    </span>,
    <span key="b">{number.format(question.b)}</span>,
    <span key="equals" className="math-equals" aria-hidden="true">
      =
    </span>,
    <span key="unknown" className="math-unknown" aria-hidden="true">
      ?
    </span>,
  ];

  return (
    <section
      ref={fullScreen.ref}
      className={`mental-game${game.status === 'ready' ? ' mental-game-ready' : ''}${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <header className="mental-topbar">
        <span className="mental-mark" aria-hidden="true">
          <IconBrain size={22} stroke={1.8} />
        </span>
        <span className="mental-game-code" aria-hidden="true">
          60
        </span>
        <div className="mental-header-actions">
          <button
            className="mental-icon-button"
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
        </div>
      </header>

      {game.status === 'ready' && (
        <div className="mental-ready">
          <div className="mental-ready-icon" aria-hidden="true">
            <IconSparkles size={38} stroke={1.7} />
          </div>
          <button ref={startButton} className="mental-primary" type="button" onClick={startRound}>
            {ui.start}
          </button>
        </div>
      )}

      {game.status === 'running' && (
        <div className="mental-round">
          <div className="mental-metrics">
            <div className="mental-timer" aria-label={`${ui.time}: ${number.format(secondsLeft)}`}>
              <IconClock className="mental-timer-icon" size={16} aria-hidden="true" />
              <strong>{number.format(secondsLeft)}</strong>
              <span>{ui.time}</span>
            </div>
            <div className="mental-score" aria-live="polite">
              <strong>{number.format(game.score)}</strong>
              <span>{ui.score}</span>
            </div>
          </div>
          <div className="mental-timer-track" aria-hidden="true">
            <span style={{ width: timerWidth }} />
          </div>
          <div
            className={`mental-question${feedback ? ` mental-feedback-${feedback}` : ''}`}
            role="img"
            aria-label={`${ui.question}: ${question.a} ${question.operator} ${question.b}${feedback === 'correct' ? ', ✓' : feedback === 'wrong' ? ', ×' : ''}`}
          >
            {equation}
            {feedback && (
              <span className="mental-feedback-mark" aria-hidden="true">
                {feedback === 'correct' ? (
                  <IconCheck size={26} stroke={2.5} />
                ) : (
                  <IconX size={26} stroke={2.5} />
                )}
              </span>
            )}
          </div>
          <div className="mental-answers" role="group" aria-label={ui.answers}>
            {question.choices.map((answer, index) => (
              <button
                key={`${question.index}-${answer}`}
                ref={(button) => {
                  answerButtons.current[index] = button;
                }}
                type="button"
                className={`mental-answer mental-answer-${index}`}
                onClick={() => chooseAnswer(answer, index)}
              >
                {number.format(answer)}
              </button>
            ))}
          </div>
        </div>
      )}

      {game.status === 'finished' && (
        <div className="mental-finished">
          <div className="mental-trophy" aria-hidden="true">
            <IconTrophy size={42} stroke={1.65} />
          </div>
          <p className="mental-overline">{ui.resultTitle}</p>
          <strong className="mental-final-score">{number.format(game.score)}</strong>
          <p className="mental-score-label">{ui.score}</p>
          <div className="mental-finish-actions">
            <button className="mental-primary" type="button" onClick={newRound}>
              {ui.newGame}
            </button>
            <button className="mental-secondary" type="button" onClick={shareResult}>
              <IconShare3 size={18} aria-hidden="true" />
              {ui.share}
            </button>
          </div>
          {notice && (
            <p className="mental-notice" role="status">
              {notice}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
