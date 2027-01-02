import { useEffect, useMemo, useState } from 'react';
import { IconArrowsMaximize, IconArrowsMinimize, IconPencil } from '@tabler/icons-react';
import { DAILY_HASH } from '../../lib/game/daily-status';
import { dayNumber, currentStreak, solvedOn } from '../../lib/game/days';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { pictures } from '../crossword-maker/pictures';
import { readPuzzle, WORD_PREFIX, type Puzzle } from './link';
import { Maker } from './Maker';
import { Round } from './Round';
import { dailyWord, replay } from './rules';
import { emptySave, guessesAt, keepRound, readSave, storageKey, type Save } from './saves';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
  }
}

type View =
  { name: 'make' } | { name: 'daily'; day: number } | { name: 'link'; link: string; puzzle: Puzzle };

function stored(key: string): Save {
  try {
    return readSave(localStorage.getItem(key));
  } catch {
    return emptySave();
  }
}

export default function App({ lang, ui, next, words }: AppProps & { words: readonly string[] }) {
  const [view, setView] = useState<View>({ name: 'make' });
  const [save, setSave] = useState<Save>(emptySave);
  const [isReady, setIsReady] = useState(false);
  const [isDamaged, setIsDamaged] = useState(false);
  /** The link the visitor made, so that Back after playing it does not lose it. */
  const [made, setMade] = useState('');
  const fullScreen = useGameFullscreen();
  const key = storageKey(lang);
  useEarlyTaps();

  useEffect(() => {
    function read() {
      const { hash } = window.location;
      // An anchor such as "Skip to game" changes nothing.
      if (hash && hash !== DAILY_HASH && !hash.startsWith(WORD_PREFIX)) return;
      const puzzle = hash.startsWith(WORD_PREFIX) ? readPuzzle(hash) : null;
      setIsDamaged(hash.startsWith(WORD_PREFIX) && !puzzle);
      setSave(stored(key));
      if (puzzle) setView({ name: 'link', link: hash, puzzle });
      else if (hash === DAILY_HASH) setView({ name: 'daily', day: dayNumber(new Date()) });
      else setView({ name: 'make' });
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) setSave(readSave(event.newValue));
    };
    // A page left open overnight moves on to the new day's word.
    const onShow = () => {
      if (document.visibilityState === 'visible' && window.location.hash === DAILY_HASH) read();
    };
    read();
    setIsReady(true);
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    window.addEventListener('hashchange', read);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('hashchange', read);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, [key]);

  const format = useMemo(() => {
    const numbers = gameNumberFormatter(lang);
    return (value: number) => numbers.format(value);
  }, [lang]);

  const daily = useMemo(
    () => (view.name === 'daily' ? dailyWord(words, pictures, view.day, lang) : null),
    [view, words, lang],
  );

  function keep(changed: Save) {
    setSave(changed);
    try {
      localStorage.setItem(key, JSON.stringify(changed));
    } catch {
      // Storage can be refused. The round then lasts as long as the page.
    }
  }

  /** Leave a link or today's word for the form. */
  function makeOwn() {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    setIsDamaged(false);
    setView({ name: 'make' });
  }

  function open(hash: string) {
    window.location.hash = hash;
  }

  const isSavedWord =
    view.name === 'daily' && save.daily.day === view.day && save.daily.word === daily?.word;
  const dailyGuesses = isSavedWord ? save.daily.guesses : [];
  const guesses =
    view.name === 'daily' ? dailyGuesses : view.name === 'link' ? guessesAt(save, view.link) : [];
  const secret = view.name === 'link' ? view.puzzle : daily;
  const roundLang = view.name === 'link' ? view.puzzle.lang : lang;
  const status = secret ? replay(secret, guesses, roundLang).status : 'playing';
  const streak = view.name === 'daily' ? currentStreak(save.days, view.day) : 0;

  function guess(changed: string[]) {
    // Read again, so that another tab's rounds are not written over.
    const now = stored(key);
    if (view.name === 'link') return keep(keepRound(now, view.link, changed));
    if (view.name !== 'daily' || !daily) return;
    // An old tab must not write over a later day.
    if (now.daily.day > view.day) return;
    const isWon = replay(daily, changed, lang).status === 'won';
    keep({
      ...now,
      daily: { day: view.day, word: daily.word, guesses: changed },
      days: isWon ? solvedOn(now.days, view.day) : now.days,
    });
  }

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: isReady ? view.name : 'starting',
        daily: view.name === 'daily' ? view.day : null,
        letters: secret?.letters.length ?? 0,
        guesses,
        status,
        streak,
        fullScreen: fullScreen.active,
      });
    return () => void delete window.render_game_to_text;
  });

  return (
    <section
      ref={fullScreen.ref}
      className={`guess-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      {isDamaged && (
        <p className="guess-problem" role="alert">
          {ui.badLink}
        </p>
      )}
      <header className="guess-top">
        <p className="guess-count">
          {view.name === 'daily' && `${ui.todayWord} · ${ui.dayStreak}: ${format(streak)}`}
        </p>
        <button
          className="guess-full"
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

      {secret ? (
        <>
          <Round
            key={view.name === 'link' ? view.link : `day-${view.name === 'daily' ? view.day : 0}`}
            ui={ui}
            format={format}
            lang={roundLang}
            secret={secret}
            hint={view.name === 'link' ? view.puzzle.hint : (daily?.picture ?? '')}
            guesses={guesses}
            onGuess={guess}
            shareTitle={view.name === 'daily' ? ui.todayWord : ui.gameName}
            fragment={view.name === 'link' ? view.link : DAILY_HASH}
          />
          {view.name === 'daily' && status !== 'playing' && <p className="guess-note">{ui.nextDaily}</p>}
          <button className="guess-button" type="button" onClick={makeOwn}>
            <IconPencil size={20} aria-hidden="true" />
            <span>{ui.makeOwn}</span>
          </button>
          {status !== 'playing' && (
            <NextGames
              label={ui.relatedGames}
              games={next}
              lang={lang}
              isDaily={view.name === 'daily'}
            />
          )}
        </>
      ) : (
        <Maker
          lang={lang}
          ui={ui}
          format={format}
          link={made}
          onLink={setMade}
          onPlay={open}
          onDaily={() => open(DAILY_HASH)}
        />
      )}
    </section>
  );
}
