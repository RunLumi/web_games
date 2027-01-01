import { useEffect, useRef, useState } from 'react';
import {
  IconArrowRight,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCalendar,
  IconCheck,
  IconCircleFilled,
  IconShare3,
  IconX,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import type { AppProps } from '../../lib/model';
import {
  createDailyGame,
  marksGrid,
  MAX_GUESSES,
  normalizeGuess,
  restoreDailyGame,
  serializeDailyGame,
  splitGraphemes,
  submitGuess,
  type WordBank,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const wordBankModules = import.meta.glob<WordBank>('./content/word-bank.json', {
  eager: true,
  import: 'default',
});
const wordBank = Object.values(wordBankModules)[0];
if (!wordBank) throw new Error('The local Vietnamese word bank did not load.');
const storageKey = 'runlumi:vietnamese-daily-word-guess:v1';

function utcDateKey() {
  return new Date().toISOString().slice(0, 10);
}

function loadDailyGame(dateKey: string) {
  try {
    return restoreDailyGame(dateKey, wordBank, window.localStorage.getItem(storageKey));
  } catch {
    return createDailyGame(dateKey, wordBank);
  }
}

export default function App({
  lang,
  ui,
  next,
}: AppProps<Record<string, string>, Record<string, string>>) {
  const fullScreen = useGameFullscreen();
  useEarlyTaps();
  const [game, setGame] = useState(() => createDailyGame(utcDateKey(), wordBank));
  const [ready, setReady] = useState(false);
  const [guess, setGuess] = useState('');
  const [notice, setNotice] = useState('');
  const stateRef = useRef(game);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dateLabel = ready ? game.dateKey : '';
  const inputLetters = splitGraphemes(guess);
  const answerLetters = game.status === 'playing' ? [] : splitGraphemes(game.answer);

  useEffect(() => {
    void platform.gameReady();
    return () => {
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  useEffect(() => {
    setGame(loadDailyGame(utcDateKey()));
    setReady(true);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, serializeDailyGame(game));
    } catch {
      // The round remains playable when browser storage is unavailable.
    }
  }, [game]);

  useEffect(() => {
    const checkUtcDay = () => {
      const today = utcDateKey();
      if (today === stateRef.current.dateKey) return;
      if (stateRef.current.status === 'playing' && stateRef.current.guesses.length > 0) {
        void platform.gameplayStop();
      }
      setGame(loadDailyGame(today));
      setGuess('');
      setNotice('');
    };
    const checkOnResume = () => {
      if (document.visibilityState !== 'hidden') checkUtcDay();
    };
    window.addEventListener('focus', checkUtcDay);
    document.addEventListener('visibilitychange', checkOnResume);
    const interval = window.setInterval(checkUtcDay, 60_000);
    return () => {
      window.removeEventListener('focus', checkUtcDay);
      document.removeEventListener('visibilitychange', checkOnResume);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    stateRef.current = game;
    window.render_game_to_text = () =>
      JSON.stringify(
        ready
          ? {
              mode: stateRef.current.status,
              dateKey: stateRef.current.dateKey,
              guesses: stateRef.current.guesses,
              guessesLeft: Math.max(0, MAX_GUESSES - stateRef.current.guesses.length),
              answer: stateRef.current.status === 'playing' ? undefined : stateRef.current.answer,
              fullScreen: fullScreen.active,
            }
          : { mode: 'loading', fullScreen: fullScreen.active },
      );
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, fullScreen.active, ready]);

  function submit(event: { preventDefault(): void }) {
    event.preventDefault();
    if (!ready) return;
    const next = submitGuess(game, guess, wordBank);
    if (typeof next === 'string') {
      const messages: Record<string, string> = {
        'invalid-word': ui.enterGuess,
        'word-not-listed': ui.tryAnother,
        'duplicate-guess': ui.tryAnother,
        'game-finished': ui.tryAnother,
      };
      setNotice(messages[next]);
      return;
    }
    if (game.guesses.length === 0) void platform.gameplayStart();
    setGame(next);
    setGuess('');
    setNotice('');
    if (next.status !== 'playing') void platform.gameplayStop();
  }

  async function shareResult() {
    const tries = game.status === 'won' ? game.guesses.length : 'X';
    const score = `${game.dateKey} ${tries}/${MAX_GUESSES}`;
    setNotice(await shareResultLines([ui.gameName, score, marksGrid(game.guesses)], ui));
  }

  const currentGuessRow = game.guesses.length;

  return (
    <section
      ref={fullScreen.ref}
      className={`daily-word-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      <header className="daily-word-topbar">
        <span className="daily-word-mark" aria-hidden="true">
          <IconCalendar size={21} stroke={1.8} />
        </span>
        <span className="daily-word-title">{ui.gameName}</span>
        <button
          className="daily-word-fullscreen"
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

      <div className="daily-word-date" aria-label={dateLabel}>
        <IconCalendar size={16} aria-hidden="true" />
        <span>{dateLabel}</span>
      </div>

      {game.status === 'playing' ? (
        <form className="daily-word-entry" onSubmit={submit}>
          <label className="sr-only" htmlFor="daily-vietnamese-guess">
            {ui.enterGuess}
          </label>
          <input
            id="daily-vietnamese-guess"
            ref={inputRef}
            type="text"
            lang="vi"
            dir="ltr"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={32}
            value={guess}
            onChange={(event) => setGuess(normalizeGuess(event.target.value))}
            aria-label={ui.enterGuess}
          />
          <button
            className="daily-word-submit"
            type="submit"
            disabled={!ready || inputLetters.length !== 6}
          >
            <IconArrowRight size={18} aria-hidden="true" />
            {ui.submitGuess}
          </button>
        </form>
      ) : (
        <div className={`daily-word-result is-${game.status}`} role="status">
          <strong>{game.status === 'won' ? ui.won : ui.lost}</strong>
          <span className="daily-word-answer" lang="vi" dir="ltr">
            {answerLetters.join('')}
          </span>
          <span className="daily-word-tomorrow">{ui.returnTomorrow}</span>
          <button className="daily-word-share" type="button" onClick={() => void shareResult()}>
            <IconShare3 size={18} aria-hidden="true" />
            {ui.share}
          </button>
        </div>
      )}

      <div
        className="daily-word-feedback"
        role={notice && game.status === 'playing' ? 'alert' : 'status'}
      >
        {notice || `${ui.guessesLeft}: ${MAX_GUESSES - game.guesses.length}`}
      </div>

      <div className="daily-word-board" role="group" aria-label={ui.gameName} dir="ltr">
        {Array.from({ length: MAX_GUESSES }, (_, rowIndex) => {
          const result = game.guesses[rowIndex];
          const active = rowIndex === currentGuessRow && game.status === 'playing';
          const letters = result ? splitGraphemes(result.word) : active ? inputLetters : [];
          return (
            <div className={`daily-word-row${active ? ' is-active' : ''}`} key={rowIndex}>
              {Array.from({ length: 6 }, (_, column) => {
                const mark = result?.marks[column];
                const label = mark ? ui[mark] : letters[column] ? ui.enterGuess : ui.gameName;
                return (
                  <span
                    className={`daily-word-tile${mark ? ` is-${mark}` : ''}`}
                    key={column}
                    aria-label={`${letters[column] ?? ''} ${label}`.trim()}
                  >
                    {letters[column] ?? ''}
                    {mark === 'correct' && <IconCheck size={12} aria-hidden="true" />}
                    {mark === 'present' && <IconCircleFilled size={8} aria-hidden="true" />}
                    {mark === 'absent' && <IconX size={11} aria-hidden="true" />}
                  </span>
                );
              })}
            </div>
          );
        })}
      </div>
      {game.status !== 'playing' && (
        <NextGames label={ui.relatedGames} games={next} lang={lang} isDaily />
      )}
    </section>
  );
}
