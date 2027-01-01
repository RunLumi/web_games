import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCalendar,
  IconCheck,
  IconGridDots,
  IconInfoCircle,
  IconLink,
  IconPencil,
  IconPlayerPlay,
  IconShare3,
  IconTrophy,
  IconX,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { DAILY_HASH } from '../../lib/game/daily-status';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { longestPart } from '../../lib/game/word-size';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import {
  currentStreak,
  dayNumber,
  emptyDailyRecord,
  parseDailyRecord,
  puzzleNumber,
  recordGuess,
  resultRows,
  resumeDaily,
  type DailyCopy,
  type DailyPack,
} from './daily';
import { decodePuzzleFragment, encodePuzzleFragment } from './link';
import { nextReadyPuzzle, type WordPack } from './ready';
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
/** What a page address showed when another link replaced it. */
type KeptView = {
  screen: Screen;
  game: GameState | null;
  puzzle: Puzzle | null;
  shareUrl: string;
  isReadyPuzzle: boolean;
  isDaily: boolean;
};

const wordPackLoaders = import.meta.glob<{ default: WordPack }>('./word-packs/*.json');
/** The languages with enough hand-made puzzles for a daily one. */
const dailyPackLoaders = import.meta.glob<{ default: DailyPack }>('./daily-packs/*.json') as Partial<
  Record<string, () => Promise<{ default: DailyPack }>>
>;
/** Each language has its own puzzles, so it also has its own guesses and streak. */
const dailyKey = (lang: string) => `lumi.webgames.word-group-maker.daily.v1.${lang}`;

function readDailyRecord(lang: string) {
  try {
    return parseDailyRecord(window.localStorage.getItem(dailyKey(lang)));
  } catch {
    // Storage is blocked. The streak then lasts only as long as this page.
    return null;
  }
}

function puzzleUrl(puzzle: Puzzle) {
  return `${window.location.origin}${window.location.pathname}#${encodePuzzleFragment(puzzle)}`;
}

function hasKeyboardFocus() {
  return (
    document.activeElement instanceof HTMLElement && document.activeElement.matches(':focus-visible')
  );
}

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
  dailyUi,
}: AppProps<Record<string, string>, Record<string, string>> & { dailyUi?: DailyCopy }) {
  const fullScreen = useGameFullscreen();
  useEarlyTaps();
  const [screen, setScreen] = useState<Screen>('maker');
  const [groups, setGroups] = useState<EditorGroup[]>(emptyGroups);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [shareUrl, setShareUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [isReadyPuzzle, setIsReadyPuzzle] = useState(false);
  const loadDailyPack = dailyUi && dailyPackLoaders[`./daily-packs/${lang}.json`];
  // The day on the board while the daily puzzle is open.
  const [dailyDay, setDailyDay] = useState<number | null>(null);
  const [dailySize, setDailySize] = useState(0);
  const [daily, setDaily] = useState(emptyDailyRecord);
  // Set in the browser only: the prerendered page does not know the player's date.
  const [today, setToday] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<'correct' | 'wrong' | null>(null);
  const number = gameNumberFormatter(lang);
  const stateRef = useRef({ screen, game, groups, shareUrl, dailyDay, fullScreen: fullScreen.active });
  const newPuzzleButton = useRef<HTMLButtonElement | null>(null);
  const playedPuzzles = useRef<readonly number[]>([]);
  const packRequest = useRef(0);
  const restoreMakerFocus = useRef(false);
  const restoreTileFocus = useRef(false);
  const restoreNewPuzzleFocus = useRef(false);
  const scrollToBoard = useRef(false);
  // The fragment that opened what is on the screen. Empty for a puzzle that no link opened.
  const openedLink = useRef('');
  // Back and Forward return to these. They last as long as the page.
  const keptViews = useRef(new Map<string, KeptView>());
  const followLink = useRef(openLink);

  useEffect(() => {
    followLink.current = openLink;
  });

  useEffect(() => {
    void platform.gameReady();
    followLink.current(window.location.hash);
    // A link pasted into the open page, and Back, change the fragment without loading the page.
    const follow = () => followLink.current(window.location.hash, true);
    window.addEventListener('hashchange', follow);
    return () => {
      window.removeEventListener('hashchange', follow);
      void platform.gameplayStop();
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  // A tab can stay open past midnight, and another tab can play the same day.
  useEffect(() => {
    if (!loadDailyPack) return;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      setToday(dayNumber(new Date()));
      setDaily((current) => readDailyRecord(lang) ?? current);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [loadDailyPack, lang]);

  useEffect(() => {
    stateRef.current = { screen, game, groups, shareUrl, dailyDay, fullScreen: fullScreen.active };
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
        dailyPuzzle: current.dailyDay === null ? null : puzzleNumber(current.dailyDay),
        fullScreen: current.fullScreen,
      });
    };
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [screen, game, groups, shareUrl, dailyDay, fullScreen.active]);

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
  }, [game?.puzzle, game?.status, game?.solvedGroups.length]);

  useEffect(() => {
    if (screen !== 'maker' || !restoreMakerFocus.current) return;
    document.querySelector<HTMLInputElement>('.word-group-input input')?.focus();
    restoreMakerFocus.current = false;
  }, [screen]);

  // On a phone the board is taller than the space left under the page heading.
  useEffect(() => {
    const section = fullScreen.ref.current;
    if (!puzzle || !section || (!isReadyPuzzle && !scrollToBoard.current)) return;
    scrollToBoard.current = false;
    const { top, bottom } = section.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) section.scrollIntoView({ block: 'start' });
  }, [isReadyPuzzle, puzzle, fullScreen.ref]);

  useEffect(() => {
    if (!feedback) return;
    const timeout = window.setTimeout(() => setFeedback(null), 360);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  function keepView() {
    const isDaily = dailyDay !== null;
    const view = { screen, game, puzzle, shareUrl, isReadyPuzzle, isDaily };
    keptViews.current.set(openedLink.current, view);
  }

  function openLink(link: string, isPageOpen = false) {
    if (link === openedLink.current) return setNotice('');
    if (link === DAILY_HASH) {
      if (!loadDailyPack) return;
      keepView();
      void playDailyPuzzle();
      return;
    }
    let linkedPuzzle: Puzzle | null = null;
    try {
      linkedPuzzle = decodePuzzleFragment(link);
    } catch {
      return setNotice(ui.invalidPuzzle);
    }
    // Any other fragment, such as the one of a skip link, leaves the game alone.
    if (link && !linkedPuzzle) return;

    keepView();
    const kept = keptViews.current.get(link);
    openedLink.current = link;
    if (kept?.isDaily) return void playDailyPuzzle();
    const nextGame = kept?.game ?? (linkedPuzzle && createGame(linkedPuzzle));
    if (kept?.screen === 'ready') {
      startOver();
      setPuzzle(kept.puzzle);
      setShareUrl(kept.shareUrl);
      setScreen('ready');
    } else if (nextGame) {
      packRequest.current++;
      scrollToBoard.current = isPageOpen;
      openPuzzle(nextGame, hasKeyboardFocus());
      setIsReadyPuzzle(kept?.isReadyPuzzle ?? false);
      setDailyDay(null);
    } else startOver();
  }

  function clearFragment() {
    keptViews.current.delete(openedLink.current);
    openedLink.current = '';
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function updateGroup(index: number, key: keyof EditorGroup, value: string) {
    setGroups((current) =>
      current.map((group, groupIndex) => (groupIndex === index ? { ...group, [key]: value } : group)),
    );
    setNotice('');
  }

  function makePuzzleLink() {
    packRequest.current++;
    try {
      const nextPuzzle = createPuzzle(
        createSeed(),
        groups.map((group) => ({ label: group.label, words: group.lines.split(/\r?\n/) })),
      );
      setShareUrl(puzzleUrl(nextPuzzle));
      setPuzzle(nextPuzzle);
      setScreen('ready');
      setNotice('');
    } catch {
      setNotice(ui.invalidPuzzle);
    }
  }

  async function playReadyPuzzle() {
    const request = ++packRequest.current;
    const keyboardFocus = hasKeyboardFocus();
    try {
      const pack = (await wordPackLoaders[`./word-packs/${lang}.json`]()).default;
      // The player may have done something else while the words were loading.
      if (request !== packRequest.current) return;
      const ready = nextReadyPuzzle(pack, createSeed(), playedPuzzles.current);
      playedPuzzles.current = ready.played;
      clearFragment();
      openPuzzle(createGame(ready.puzzle), keyboardFocus);
      setDailyDay(null);
    } catch {
      if (request === packRequest.current) setNotice(ui.packError);
    }
  }

  function openPuzzle(nextGame: GameState, keyboardFocus: boolean) {
    const playing = nextGame.status === 'playing';
    restoreTileFocus.current = keyboardFocus && playing;
    restoreNewPuzzleFocus.current = keyboardFocus && !playing;
    setPuzzle(nextGame.puzzle);
    setGame(nextGame);
    setIsReadyPuzzle(true);
    setShareUrl('');
    setNotice('');
    setFeedback(null);
    setScreen('play');
    if (playing) void platform.gameplayStart();
  }

  async function playDailyPuzzle() {
    if (!loadDailyPack) return;
    const request = ++packRequest.current;
    const keyboardFocus = hasKeyboardFocus();
    try {
      const pack = (await loadDailyPack()).default;
      if (request !== packRequest.current) return;
      const day = dayNumber(new Date());
      const record = readDailyRecord(lang) ?? daily;
      setToday(day);
      setDaily(record);
      setDailySize(pack.puzzles.length);
      // A page opened at today's puzzle comes back to it after a reload.
      if (window.location.hash === DAILY_HASH) openedLink.current = DAILY_HASH;
      else clearFragment();
      openPuzzle(resumeDaily(pack, day, record), keyboardFocus);
      setDailyDay(day);
    } catch {
      if (request === packRequest.current) setNotice(ui.packError);
    }
  }

  function saveDailyGuess(day: number, selected: readonly number[], after: GameState) {
    const record = recordGuess(readDailyRecord(lang) ?? daily, day, dailySize, selected, after);
    setDaily(record);
    try {
      window.localStorage.setItem(dailyKey(lang), JSON.stringify(record));
    } catch {
      // Storage is blocked or full. The streak then lasts only as long as this page.
    }
  }

  async function shareDailyResult() {
    if (!dailyUi || !game || dailyDay === null) return;
    const streak = currentStreak(daily, dailyDay);
    setNotice(
      await shareResultLines(
        [
          `${ui.gameName} #${number.format(puzzleNumber(dailyDay))}`,
          ...(daily.day === dailyDay ? resultRows(game, daily.guesses) : []),
          ...(streak > 1 ? [`${dailyUi.streak}: ${number.format(streak)}`] : []),
        ],
        { ...ui, resultShared: dailyUi.shared },
      ),
    );
  }

  async function shareChallenge(url: string) {
    if (!url) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: ui.gameName, text: ui.linkWarning, url });
        setNotice(ui.resultShared);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setNotice(ui.resultShared);
      } else {
        setNotice(ui.shareUnavailable);
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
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
    packRequest.current++;
    void platform.gameplayStop();
    clearFragment();
    restoreMakerFocus.current = hasKeyboardFocus();
    // A draft that never became a link is still there after a ready puzzle.
    if (screen === 'ready') setGroups(emptyGroups());
    setIsReadyPuzzle(false);
    setDailyDay(null);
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
      const keyboardFocus = hasKeyboardFocus();
      restoreTileFocus.current = keyboardFocus && result.correct && result.state.status === 'playing';
      restoreNewPuzzleFocus.current = keyboardFocus && result.state.status !== 'playing';
      if (dailyDay !== null) saveDailyGuess(dailyDay, game.selected, result.state);
      setGame(result.state);
      setFeedback(result.correct ? 'correct' : 'wrong');
      setNotice('');
    } catch {
      setNotice('');
    }
  }

  const playedToday = daily.finished && daily.day === today;
  const streakLine = dailyUi && today !== null && daily.best > 0 && (
    <p className="word-streak">
      <span>
        {dailyUi.streak}: <strong>{number.format(currentStreak(daily, today))}</strong>
      </span>
      <span>
        {dailyUi.best}: <strong>{number.format(daily.best)}</strong>
      </span>
    </p>
  );
  // On a finished daily puzzle, offer the next one only when its day has come.
  const newDailyWaits = dailyDay !== null && today !== null && today > dailyDay;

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
            {dailyUi && (
              <button
                className="word-primary word-play-daily"
                type="button"
                onClick={() => void playDailyPuzzle()}
              >
                <IconCalendar size={19} aria-hidden="true" />
                {playedToday ? dailyUi.result : dailyUi.name}
              </button>
            )}
            <button
              className={`${dailyUi ? 'word-secondary' : 'word-primary'} word-play-ready`}
              type="button"
              onClick={() => void playReadyPuzzle()}
            >
              <IconPlayerPlay size={19} aria-hidden="true" />
              {ui.playReady}
            </button>
            {streakLine}
            {notice === ui.packError && (
              <p className="word-notice" role="alert">
                {notice}
              </p>
            )}
          </div>
          <h2 className="word-maker-title">{ui.makeOwn}</h2>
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
          {dailyUi && <p className="word-daily-about">{dailyUi.about}</p>}
          {notice && notice !== ui.packError && (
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
          <button className="word-primary" type="button" onClick={() => void shareChallenge(shareUrl)}>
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
          {dailyUi && dailyDay !== null && (
            <h2 className="word-daily-title">
              {dailyUi.name} <span>#{number.format(puzzleNumber(dailyDay))}</span>
            </h2>
          )}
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
                      style={{ '--letters': longestPart(tile.text) } as CSSProperties}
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
              {isReadyPuzzle && (
                <button className="word-secondary word-make-own" type="button" onClick={startOver}>
                  <IconPencil size={18} aria-hidden="true" />
                  {ui.makeOwn}
                </button>
              )}
              {dailyUi && dailyDay !== null && <p className="word-daily-about">{dailyUi.about}</p>}
            </>
          ) : (
            <div className="word-finish">
              {game.status === 'won' ? (
                <IconTrophy size={32} aria-hidden="true" />
              ) : (
                <IconX size={32} aria-hidden="true" />
              )}
              <strong>{game.status === 'won' ? ui.solved : ui.mistakes}</strong>
              {dailyUi && dailyDay !== null && (
                <>
                  {streakLine}
                  <p className="word-daily-next">{dailyUi.next}</p>
                </>
              )}
              <div className="word-finish-actions">
                {!dailyUi || dailyDay === null ? null : newDailyWaits ? (
                  <button className="word-primary" type="button" onClick={() => void playDailyPuzzle()}>
                    <IconCalendar size={19} aria-hidden="true" />
                    {dailyUi.name}
                  </button>
                ) : (
                  <button
                    className="word-primary word-share-result"
                    type="button"
                    onClick={() => void shareDailyResult()}
                  >
                    <IconShare3 size={19} aria-hidden="true" />
                    {dailyUi.share}
                  </button>
                )}
                <button
                  ref={newPuzzleButton}
                  className={dailyDay === null ? 'word-primary' : 'word-secondary'}
                  type="button"
                  onClick={() => void playReadyPuzzle()}
                >
                  <IconPlayerPlay size={19} aria-hidden="true" />
                  {ui.newGame}
                </button>
                {dailyDay === null && (
                  <button
                    className="word-secondary"
                    type="button"
                    onClick={() => void shareChallenge(puzzleUrl(puzzle))}
                  >
                    <IconShare3 size={18} aria-hidden="true" />
                    {ui.shareLink}
                  </button>
                )}
                <button className="word-secondary" type="button" onClick={startOver}>
                  <IconPencil size={18} aria-hidden="true" />
                  {ui.makeOwn}
                </button>
              </div>
              {notice && (
                <p className="word-notice" role="status">
                  {notice}
                </p>
              )}
              {notice === ui.shareUnavailable && dailyDay === null && (
                <input
                  className="word-share-url"
                  type="url"
                  aria-label={ui.shareLink}
                  readOnly
                  value={puzzleUrl(puzzle)}
                  onFocus={(event) => event.currentTarget.select()}
                />
              )}
              <NextGames
                label={ui.relatedGames}
                games={next}
                lang={lang}
                isDaily={dailyDay !== null && dailyDay === today}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
