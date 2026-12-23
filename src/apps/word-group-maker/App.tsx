import { useEffect, useRef, useState } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconGridDots,
  IconInfoCircle,
  IconLink,
  IconShare3,
  IconTrophy,
  IconX,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { decodePuzzleFragment, encodePuzzleFragment } from './link';
import {
  checkSelection,
  createGame,
  createPuzzle,
  MAX_MISTAKES,
  toggleWord,
  wordAt,
  type GameState,
  type Puzzle,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

type EditorGroup = { label: string; lines: string };
type Screen = 'maker' | 'ready' | 'play';

function emptyGroups(): EditorGroup[] {
  return Array.from({ length: 4 }, () => ({ label: '', lines: '' }));
}

function createSeed() {
  const values = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(values);
  else values[0] = Date.now() >>> 0;
  return values[0];
}

export default function App({
  lang,
  ui,
  next,
}: AppProps<Record<string, string>, Record<string, string>>) {
  const fullScreen = useGameFullscreen();
  useEarlyTaps();
  const [screen, setScreen] = useState<Screen>('maker');
  const [groups, setGroups] = useState<EditorGroup[]>(emptyGroups);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [shareUrl, setShareUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const number = gameNumberFormatter(lang);
  const stateRef = useRef({ screen, game, groups, shareUrl, fullScreen: fullScreen.active });
  const newPuzzleButton = useRef<HTMLButtonElement | null>(null);
  const restoreTileFocus = useRef(false);
  const restoreNewPuzzleFocus = useRef(false);

  useEffect(() => {
    void platform.gameReady();
    try {
      const linkedPuzzle = decodePuzzleFragment(window.location.hash);
      if (linkedPuzzle) {
        setPuzzle(linkedPuzzle);
        setGame(createGame(linkedPuzzle));
        setScreen('play');
        void platform.gameplayStart();
      }
    } catch {
      setNotice(ui.invalidPuzzle);
    }
    return () => {
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [ui.invalidPuzzle]);

  useEffect(() => {
    stateRef.current = { screen, game, groups, shareUrl, fullScreen: fullScreen.active };
    window.render_game_to_text = () => {
      const current = stateRef.current;
      const visibleWords =
        current.screen === 'play' && current.game
          ? current.game.wordOrder.flatMap((_, position) => {
              const tile = wordAt(current.game!, position);
              return tile.solved
                ? []
                : [
                    {
                      position,
                      text: tile.text,
                      selected: current.game!.selected.includes(position),
                    },
                  ];
            })
          : [];
      return JSON.stringify({
        mode: current.screen,
        status: current.game?.status ?? null,
        wordCount: visibleWords.length,
        words: visibleWords,
        selectedCount: current.game?.selected.length ?? 0,
        solvedGroups: current.game?.solvedGroups.length ?? 0,
        answers:
          current.game && current.game.status !== 'playing' ? current.game.puzzle.groups : undefined,
        draftWordCounts:
          current.screen === 'maker'
            ? current.groups.map(
                (group) => group.lines.split(/\r?\n/).filter((line) => line.trim()).length,
              )
            : undefined,
        shareUrlReady: current.screen === 'ready' && Boolean(current.shareUrl),
        mistakes: current.game?.mistakes ?? 0,
        fullScreen: current.fullScreen,
      });
    };
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [screen, game, groups, shareUrl, fullScreen.active]);

  useEffect(() => {
    if (game?.status === 'won' || game?.status === 'lost') void platform.gameplayStop();
  }, [game?.status]);

  useEffect(() => {
    if (game?.status === 'playing' && restoreTileFocus.current) {
      document.querySelector<HTMLButtonElement>('.word-tile:not(:disabled)')?.focus();
      restoreTileFocus.current = false;
    } else if ((game?.status === 'won' || game?.status === 'lost') && restoreNewPuzzleFocus.current) {
      newPuzzleButton.current?.focus();
      restoreNewPuzzleFocus.current = false;
    }
  }, [game?.status, game?.solvedGroups.length]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 360);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  function updateGroup(index: number, key: keyof EditorGroup, value: string) {
    setGroups((current) =>
      current.map((group, groupIndex) => (groupIndex === index ? { ...group, [key]: value } : group)),
    );
    setNotice('');
  }

  function makePuzzleLink() {
    try {
      const nextPuzzle = createPuzzle(
        createSeed(),
        groups.map((group) => ({ label: group.label, words: group.lines.split(/\r?\n/) })),
      );
      const fragment = encodePuzzleFragment(nextPuzzle);
      setPuzzle(nextPuzzle);
      setShareUrl(`${window.location.origin}${window.location.pathname}#${fragment}`);
      setScreen('ready');
      setNotice('');
    } catch {
      setNotice(ui.invalidPuzzle);
    }
  }

  async function shareChallenge() {
    if (!shareUrl) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: ui.gameName, text: ui.linkWarning, url: shareUrl });
        setNotice(ui.resultShared);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setNotice(ui.resultShared);
      } else {
        setNotice(ui.shareUnavailable);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(shareUrl);
          setNotice(ui.resultShared);
          return;
        } catch {
          // Fall through to the localized failure message.
        }
      }
      setNotice(ui.shareUnavailable);
    }
  }

  function startOver() {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setGroups(emptyGroups());
    setPuzzle(null);
    setGame(null);
    setShareUrl('');
    setNotice('');
    setFeedback(null);
    restoreTileFocus.current = false;
    restoreNewPuzzleFocus.current = false;
    setScreen('maker');
  }

  function selectWord(position: number) {
    setGame((current) => (current ? toggleWord(current, position) : current));
    setFeedback(null);
    setNotice('');
  }

  function checkGroups() {
    if (!game) return;
    try {
      const result = checkSelection(game);
      const keyboardFocus =
        document.activeElement instanceof HTMLElement &&
        document.activeElement.matches(':focus-visible');
      restoreTileFocus.current = keyboardFocus && result.correct && result.state.status === 'playing';
      restoreNewPuzzleFocus.current = keyboardFocus && result.state.status !== 'playing';
      setGame(result.state);
      setFeedback(result.correct ? 'correct' : 'wrong');
      setNotice('');
    } catch {
      setNotice('');
    }
  }

  const visibleGroups = game ? (game.status === 'playing' ? game.solvedGroups : [0, 1, 2, 3]) : [];

  return (
    <section
      ref={fullScreen.ref}
      className={`word-game${screen === 'maker' ? ' word-game-maker' : ''}${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      <header className="word-game-topbar">
        <span className="word-game-mark" aria-hidden="true">
          <IconGridDots size={22} stroke={1.8} />
        </span>
        <span className="word-game-code" aria-hidden="true">
          4 × 4
        </span>
        <button
          className="word-icon-button"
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

      {screen === 'maker' && (
        <div className="word-maker">
          <div className="word-maker-head">
            <span className="word-maker-icon" aria-hidden="true">
              <IconGridDots size={32} stroke={1.7} />
            </span>
            <p>{ui.summary}</p>
          </div>
          <div className="word-group-editor">
            {groups.map((group, index) => (
              <fieldset className={`word-group-input word-group-input-${index}`} key={index}>
                <legend>
                  <span>{number.format(index + 1)}</span>
                  {ui.groupLabel}
                </legend>
                <label>
                  <span className="sr-only">
                    {ui.groupLabel} {number.format(index + 1)}
                  </span>
                  <input
                    maxLength={40}
                    placeholder={ui.groupLabel}
                    value={group.label}
                    onChange={(event) => updateGroup(index, 'label', event.target.value)}
                  />
                </label>
                <label>
                  <span>
                    {ui.wordsLabel} {number.format(index + 1)}
                  </span>
                  <textarea
                    rows={4}
                    value={group.lines}
                    onChange={(event) => updateGroup(index, 'lines', event.target.value)}
                    aria-label={`${ui.wordsLabel} ${number.format(index + 1)}`}
                    placeholder={[1, 2, 3, 4].map((line) => number.format(line)).join('\n')}
                  />
                </label>
              </fieldset>
            ))}
          </div>
          <p className="word-link-warning">
            <IconInfoCircle size={18} aria-hidden="true" />
            {ui.linkWarning}
          </p>
          <button
            className="word-primary"
            type="button"
            data-early-tap="ignore"
            onClick={makePuzzleLink}
          >
            <IconLink size={19} aria-hidden="true" />
            {ui.createLink}
          </button>
          {notice && (
            <p className="word-notice" role="alert">
              {notice}
            </p>
          )}
        </div>
      )}

      {screen === 'ready' && (
        <div className="word-ready">
          <div className="word-ready-icon" aria-hidden="true">
            <IconLink size={34} stroke={1.8} />
          </div>
          <h2>{ui.resultShared}</h2>
          <p>{ui.linkWarning}</p>
          <input
            className="word-share-url"
            type="url"
            aria-label={ui.shareLink}
            readOnly
            value={shareUrl}
            onFocus={(event) => event.currentTarget.select()}
          />
          <button className="word-primary" type="button" onClick={() => void shareChallenge()}>
            <IconShare3 size={19} aria-hidden="true" />
            {ui.shareLink}
          </button>
          {notice && (
            <p className="word-notice" role="status">
              {notice}
            </p>
          )}
          <button className="word-secondary" type="button" onClick={startOver}>
            {ui.newGame}
          </button>
        </div>
      )}

      {screen === 'play' && game && puzzle && (
        <div className={`word-play${feedback ? ` word-feedback-${feedback}` : ''}`}>
          <div className="word-play-metrics" aria-live="polite">
            <div className="word-metric word-metric-mistakes">
              <span>{ui.mistakes}</span>
              <strong>
                {number.format(game.mistakes)} / {number.format(MAX_MISTAKES)}
              </strong>
            </div>
            <div className="word-metric word-metric-groups" aria-live="polite">
              <span>{ui.solved}</span>
              <strong>{number.format(game.solvedGroups.length)} / 4</strong>
            </div>
          </div>

          {visibleGroups.length > 0 && (
            <div className="word-solved-groups" aria-live="polite">
              {visibleGroups.map((groupIndex) => (
                <article className={`word-solved-card word-solved-card-${groupIndex}`} key={groupIndex}>
                  <IconCheck size={19} aria-hidden="true" />
                  <strong>{puzzle.groups[groupIndex].label}</strong>
                  <span>{puzzle.groups[groupIndex].words.join(' · ')}</span>
                </article>
              ))}
            </div>
          )}

          {game.status === 'playing' ? (
            <>
              <div className="word-tile-grid" role="group" aria-label={ui.gameName}>
                {game.wordOrder.map((_, position) => {
                  const tile = wordAt(game, position);
                  if (tile.solved) return null;
                  const selected = game.selected.includes(position);
                  return (
                    <button
                      key={`${position}-${tile.text}`}
                      className={`word-tile${selected ? ' selected' : ''}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectWord(position)}
                    >
                      {tile.text}
                    </button>
                  );
                })}
              </div>
              <div className="word-selection-bar" aria-live="polite">
                <span>{number.format(game.selected.length)} / 4</span>
                {feedback === 'wrong' && (
                  <IconX className="word-wrong-mark" size={20} aria-hidden="true" />
                )}
                <button
                  className="word-check"
                  type="button"
                  disabled={game.selected.length !== 4}
                  onClick={checkGroups}
                >
                  <IconCheck size={18} aria-hidden="true" />
                  {ui.checkGroups}
                </button>
              </div>
              {notice && (
                <p className="word-notice" role="status">
                  {feedback === 'wrong' && <IconX size={18} aria-hidden="true" />}
                  {notice}
                </p>
              )}
            </>
          ) : (
            <div className="word-finish">
              {game.status === 'won' ? (
                <IconTrophy size={32} aria-hidden="true" />
              ) : (
                <IconX size={32} aria-hidden="true" />
              )}
              <strong>{game.status === 'won' ? ui.solved : ui.mistakes}</strong>
              <button ref={newPuzzleButton} className="word-secondary" type="button" onClick={startOver}>
                {ui.newGame}
              </button>
              <NextGames label={ui.relatedGames} games={next} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
