import { useEffect, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconRefresh,
  IconSend,
  IconShare3,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { buildShareMessage, shareResultLines } from '../../lib/game/share';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board, Mark } from './Board';
import type { Level } from './computer';
import { moveFragment, readMoves } from './link';
import { emptyRecord, levels, parseRecord, recordResult, storageKey, type GameRecord } from './record';
import {
  SIZE,
  createGame,
  lastSide,
  playMove,
  replay,
  sideToMove,
  type GameState,
  type Rule,
  type Side,
} from './rules';
import { useComputer } from './use-computer';
import './game.css';

const modes = ['computer', 'onePhone', 'byLink'] as const;
type Mode = (typeof modes)[number];

type Match = {
  mode: Mode;
  game: GameState;
  /** The side of the person holding this phone. Both people share it in `onePhone`. */
  mySide: Side;
  /** How many moves arrived in a friend's link. They cannot be undone. */
  received: number;
  seed: number;
};

/** From here on, walking away from the computer counts as a loss. */
const MOVES_THAT_COMMIT = 5;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function newMatch(mode: Mode, rule: Rule, mySide: Side = 1): Match {
  return { mode, game: createGame(rule), mySide, received: 0, seed: 0 };
}

function linkedMatch(game: GameState): Match {
  return {
    mode: 'byLink',
    game,
    mySide: sideToMove(game.moves.length),
    received: game.moves.length,
    seed: 0,
  };
}

export default function App({ lang, ui, next }: AppProps) {
  // Vietnamese players expect the blocked rule; elsewhere plain five in a row is the common one.
  const defaultRule: Rule = lang === 'vi' ? 'blocked' : 'free';
  const [record, setRecord] = useState<GameRecord>(() => emptyRecord(defaultRule));
  const [match, setMatch] = useState<Match>(() => newMatch('computer', defaultRule));
  const [aim, setAim] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  /** Shown only when the browser can neither share nor copy. */
  const [linkToCopy, setLinkToCopy] = useState('');
  const openedLink = useRef('');
  const fullScreen = useGameFullscreen();
  useEarlyTaps();

  const { mode, game, mySide, received, seed } = match;
  const { level } = record;
  const format = gameNumberFormatter(lang).format;
  const playing = game.status === 'playing';
  const turn = sideToMove(game.moves.length);
  const isMyTurn = playing && (mode === 'onePhone' || turn === mySide);
  const myMoves = game.moves.length - received;
  const isUnderway = playing && (mode === 'computer' ? game.moves.length > 1 : game.moves.length > 0);
  const mustSend = mode === 'byLink' && myMoves > 0;
  const streak = record.streaks[level];
  const ownMoves = Math.floor((game.moves.length + (mySide === 1 ? 1 : 0)) / 2);
  /** Take turns going first against the computer, but only after a finished game. */
  const nextSide: Side = mode !== 'computer' ? 1 : playing ? mySide : mySide === 1 ? 2 : 1;

  function saveRecord(changed: GameRecord) {
    setRecord(changed);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(changed));
    } catch {
      // The streak then lasts only as long as this page.
    }
  }

  function clearTurn() {
    setAim(null);
    setNotice('');
    setLinkToCopy('');
  }

  function start(changed: Match) {
    // Leaving a friend's game also leaves its link, so a reload does not bring it back.
    if (!changed.received && readMoves(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (!changed.received) openedLink.current = '';
    setMatch({ ...changed, seed: randomSeed() });
    clearTurn();
  }

  useEffect(() => {
    void platform.gameReady();
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem(storageKey);
    } catch {
      // Storage is optional.
    }
    const loaded = parseRecord(saved, defaultRule);
    setRecord(loaded);

    const openLink = () => {
      const { hash } = window.location;
      // Back past the skip link repeats the fragment and must not drop moves made since.
      if (hash && hash === openedLink.current) return true;
      const linked = readMoves(hash);
      if (linked) {
        start(linkedMatch(linked));
        openedLink.current = hash;
      }
      return Boolean(linked);
    };
    if (!openLink()) start(newMatch('computer', loaded.rule));
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      void platform.gameplayStop();
    };
  }, [defaultRule]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        coordinateSystem: 'cells are numbered from 0 at the top left, 15 to a row',
        mode: game.status,
        opponent: mode,
        level,
        rule: game.rule,
        turn: turn === 1 ? 'X' : 'O',
        mySide: mySide === 1 ? 'X' : 'O',
        moves: game.moves,
        line: game.line,
        aim,
        streak,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, mode, level, turn, mySide, aim, streak, fullScreen.active]);

  function play(cell: number) {
    const changed = playMove(game, cell);
    if (!game.moves.length) void platform.gameplayStart();
    setMatch({ ...match, game: changed });
    clearTurn();
    if (changed.status === 'playing') return;
    void platform.gameplayStop();
    if (mode !== 'computer') return;
    const outcome = changed.status === 'draw' ? 'draw' : lastSide(changed) === mySide ? 'won' : 'lost';
    saveRecord(recordResult(record, level, outcome));
  }

  useComputer({
    active: mode === 'computer' && playing && turn !== mySide && seed !== 0,
    game,
    level,
    seed,
    onMove: (askedFor, cell) => {
      if (askedFor === game) play(cell);
    },
  });

  function undo() {
    // Against the computer, take back its reply too, so it is the player's turn again.
    const steps = mode === 'computer' && turn === mySide ? 2 : 1;
    setMatch({ ...match, game: replay(game.rule, game.moves.slice(0, -steps)) });
    clearTurn();
  }

  const canUndo =
    playing &&
    (mode === 'computer'
      ? turn === mySide && game.moves.length >= 2 + (mySide === 2 ? 1 : 0)
      : myMoves > 0);

  function newGame() {
    if (mode === 'computer' && playing && ownMoves >= MOVES_THAT_COMMIT) {
      saveRecord(recordResult(record, level, 'lost'));
    }
    // A link game keeps the rule both players just used.
    start(newMatch(mode, game.rule, nextSide));
  }

  function changeRule(rule: Rule) {
    saveRecord({ ...record, rule });
    start(newMatch(mode, rule, nextSide));
  }

  function changeLevel(changed: Level) {
    saveRecord({ ...record, level: changed });
    start(newMatch(mode, record.rule, nextSide));
  }

  async function sendMove() {
    const fragment = moveFragment(game);
    const outcome = await shareResultLines([ui.gameName], ui, fragment);
    setNotice(outcome);
    if (outcome === ui.shareUnavailable) {
      setLinkToCopy(buildShareMessage([], window.location.href, fragment));
    }
  }

  async function shareResult() {
    const score = game.status === 'draw' ? '½–½' : lastSide(game) === 1 ? '1–0' : '0–1';
    const mine = game.status === 'draw' || mySide === 1 ? score : [...score].reverse().join('');
    const lines =
      mode === 'computer'
        ? [
            ui.gameName,
            `${ui.computer} (${ui[level]}): ${mine}`,
            ...(streak.now > 1 ? [`${ui.streak}: ${format(streak.now)}`] : []),
          ]
        : [ui.gameName, `X ${score} O`];
    setNotice(await shareResultLines(lines, ui));
  }

  function nameOf(side: Side) {
    if (mode === 'onePhone') return side === 1 ? 'X' : 'O';
    if (side === mySide) return ui.you;
    return mode === 'computer' ? ui.computer : ui.friend;
  }

  function statusText() {
    if (game.status === 'draw') return ui.draw;
    if (game.status === 'won') return `${ui.winner} ${nameOf(lastSide(game))}`;
    if (mustSend) return ui.waiting;
    return `${ui.turn}: ${nameOf(turn)}`;
  }

  const squareName = (cell: number) =>
    `${format(Math.floor(cell / SIZE) + 1)}, ${format((cell % SIZE) + 1)}`;

  /** What sighted players see on the board: the aimed square, the last move and the winning row. */
  function boardNews() {
    if (aim !== null) return `${ui.place}: ${squareName(aim)}`;
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const mark = lastSide(game) === 1 ? 'X' : 'O';
    const row = game.line.length
      ? ` (${squareName(game.line[0])} – ${squareName(game.line.at(-1)!)})`
      : '';
    return `${mark}: ${squareName(last)}${row}`;
  }

  return (
    <section
      ref={fullScreen.ref}
      className={`gomoku-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      <fieldset className="gomoku-choice" disabled={isUnderway} data-early-tap="ignore">
        <legend className="sr-only">{ui.opponent}</legend>
        {modes.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => mode !== id && start(newMatch(id, record.rule))}
          >
            {ui[id]}
          </button>
        ))}
      </fieldset>

      <p className="gomoku-status" role="status">
        <Mark side={playing ? turn : lastSide(game)} />
        <span>{statusText()}</span>
        <span className="sr-only">{boardNews()}</span>
      </p>

      <Board
        game={game}
        label={ui.boardLabel}
        canPlay={isMyTurn}
        aim={aim}
        format={format}
        onAim={setAim}
        onPlay={play}
      />

      <div className="gomoku-actions">
        <button
          className="gomoku-button gomoku-place"
          type="button"
          disabled={aim === null}
          onClick={() => aim !== null && play(aim)}
        >
          <IconCheck size={20} aria-hidden="true" />
          {ui.place}
        </button>
        {mustSend && (
          <button
            className="gomoku-button gomoku-main"
            type="button"
            data-early-tap="ignore"
            onClick={() => void sendMove()}
          >
            <IconSend size={20} className="rtl-flip" aria-hidden="true" />
            {ui.sendMove}
          </button>
        )}
        {!playing && mode !== 'byLink' && (
          <button
            className="gomoku-button gomoku-share"
            type="button"
            data-early-tap="ignore"
            onClick={() => void shareResult()}
          >
            <IconShare3 size={20} aria-hidden="true" />
            {ui.share}
          </button>
        )}
        <button
          className="gomoku-button"
          type="button"
          disabled={!canUndo}
          data-early-tap="ignore"
          onClick={undo}
        >
          <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
          {ui.undo}
        </button>
        <button
          className={`gomoku-button${playing ? '' : ' gomoku-main'}`}
          type="button"
          data-early-tap="ignore"
          onClick={newGame}
        >
          <IconRefresh size={20} aria-hidden="true" />
          {ui.newGame}
        </button>
        <button
          className="gomoku-button gomoku-fullscreen"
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
      {notice && (
        <p className="gomoku-notice" role="status">
          {notice}
        </p>
      )}
      {linkToCopy && (
        <input
          className="gomoku-link"
          type="text"
          readOnly
          dir="ltr"
          aria-label={ui.byLink}
          value={linkToCopy}
          onFocus={(event) => event.target.select()}
        />
      )}
      {!playing && <NextGames label={ui.relatedGames} games={next} />}

      {mode === 'computer' && (
        <>
          <fieldset className="gomoku-choice" disabled={isUnderway} data-early-tap="ignore">
            <legend className="sr-only">{ui.level}</legend>
            {levels.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={level === id}
                onClick={() => level !== id && changeLevel(id)}
              >
                {ui[id]}
              </button>
            ))}
          </fieldset>
          <p className="gomoku-streak">
            <span>
              {ui.streak}: <strong>{format(streak.now)}</strong>
            </span>
            <span>
              {ui.best}: <strong>{format(streak.best)}</strong>
            </span>
          </p>
        </>
      )}
      <label className="gomoku-rule">
        <input
          type="checkbox"
          checked={game.rule === 'blocked'}
          disabled={isUnderway}
          onChange={(event) => changeRule(event.target.checked ? 'blocked' : 'free')}
        />
        <span>{ui.blockedRule}</span>
      </label>
    </section>
  );
}
