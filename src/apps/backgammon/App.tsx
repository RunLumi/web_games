import { Fragment, useEffect, useRef, useState } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconRefresh,
  IconShare3,
  IconTargetArrow,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { emptyRecord, parseRecord, recordResult, type TurnRecord } from '../../lib/game/turn-record';
import { levels, turnCountOf, type Level, type Side } from '../../lib/game/turns';
import { useComputer } from '../../lib/game/use-computer';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { Dice } from './Dice';
import { challengeFragment, readChallenge, type Challenge } from './link';
import {
  BAR,
  createGame,
  END_TURN,
  OFF,
  playMove,
  pointOf,
  rules,
  stepsLeft,
  stepsOf,
  type GameState,
  type Rule,
} from './rules';
import './game.css';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (milliseconds: number) => void;
  }
}

const modes = ['computer', 'onePhone'] as const;
type Mode = (typeof modes)[number];

type Match = {
  mode: Mode;
  game: GameState;
  /** The boards of this turn before each step, for Undo. */
  past: readonly GameState[];
  /** False for the board in the page itself, which is the same for everyone. */
  isReady: boolean;
};

const STORAGE_KEY = 'lumi.webgames.backgammon.v1';
/** From here on, walking away from the computer counts as a loss. */
const TURNS_THAT_COMMIT = 5;
const PAGE_SEED = 1;
/** Where "nardy" usually means the long game. */
const longGameLanguages = new Set('ru uk be kk uz az hy'.split(' '));

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const startWorker = () =>
  new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' });

const newMatch = (mode: Mode, rule: Rule, seed: number, isReady = true): Match => ({
  mode,
  game: createGame(rule, seed),
  past: [],
  isReady,
});

/** The steps of the last finished turn, or of the winning one. */
function lastTurn(game: GameState): { side: Side; codes: number[] } | null {
  const end = game.status === 'playing' ? game.moves.lastIndexOf(END_TURN) : game.moves.length;
  if (end < 0) return null;
  const start = game.moves.lastIndexOf(END_TURN, end - 1) + 1;
  return { side: game.movers[end] ?? game.turn, codes: game.moves.slice(start, end) };
}

export default function App({ lang, ui, next }: AppProps) {
  const defaultRule: Rule = longGameLanguages.has(lang) ? 'long' : 'classic';
  const [record, setRecord] = useState<TurnRecord<Rule>>(() => emptyRecord(defaultRule));
  const [match, setMatch] = useState<Match>(() => newMatch('computer', defaultRule, PAGE_SEED, false));
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  const openedLink = useRef('');
  useEarlyTaps();

  const { mode, game, past, isReady } = match;
  const { rule, turn, winner } = game;
  const level = challenge?.level ?? record.level;
  const streak = record.streaks[level];
  const { format } = gameNumberFormatter(lang);
  const isPlaying = game.status === 'playing';
  const isMyTurn = isReady && isPlaying && (mode === 'onePhone' || turn === 1);
  const canEnd = isMyTurn && !stepsOf(game).length;
  const isStuck = canEnd && game.left.length > 0;
  const myTurns = turnCountOf(game, winner ?? 1);
  // A challenge can be opened again with its dice known, so it never counts for the streak.
  const isCounted = mode === 'computer' && !challenge;
  const isCommitted = (changed: GameState) =>
    isCounted && changed.status === 'playing' && turnCountOf(changed, 1) >= TURNS_THAT_COMMIT;

  function store(changed: TurnRecord<Rule>) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(changed));
    } catch {
      // The streak then lasts only as long as this page.
    }
  }

  function saveRecord(changed: TurnRecord<Rule>) {
    setRecord(changed);
    store(changed);
  }

  useEffect(() => {
    void platform.gameReady();
    const openPage = () => {
      let saved: string | null = null;
      try {
        saved = window.localStorage.getItem(STORAGE_KEY);
      } catch {
        // Storage is optional.
      }
      const loaded = parseRecord(saved, rules, defaultRule);
      setRecord(loaded);
      const linked = readChallenge(window.location.hash);
      setChallenge(linked);
      openedLink.current = linked ? window.location.hash : '';
      setNotice('');
      setMatch(newMatch('computer', linked?.rule ?? loaded.rule, linked?.seed ?? randomSeed()));
    };
    const openLink = () => {
      const { hash } = window.location;
      // Back past the skip link repeats the fragment and must not end the game being played.
      if (hash !== openedLink.current && readChallenge(hash)) openPage();
    };
    openPage();
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      void platform.gameplayStop();
    };
  }, [defaultRule]);

  /** Every way to a fresh game goes through here, so none of them skips a loss that counts. */
  function start(changedMode: Mode, changedRule: Rule, settings: Partial<TurnRecord<Rule>> = {}) {
    const settled = isCommitted(game) ? recordResult(record, level, 'lost') : record;
    saveRecord({ ...settled, ...settings });
    setChallenge(null);
    openedLink.current = '';
    // A reload should not bring the challenge back.
    if (readChallenge(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    setMatch(newMatch(changedMode, changedRule, randomSeed()));
    setNotice('');
  }

  function play(codes: readonly number[]) {
    const boards = [...past];
    let changed = game;
    for (const code of codes) {
      boards.push(changed);
      changed = playMove(changed, code);
    }
    if (!game.moves.length) void platform.gameplayStart();
    setMatch({ ...match, game: changed, past: changed.turn === turn ? boards : [] });
    setNotice('');
    if (changed.status !== 'playing') void platform.gameplayStop();
    if (!isCounted) return;
    if (changed.status === 'playing') {
      // A committed game is stored as lost until it ends, so closing the page also leaves it.
      store(isCommitted(changed) ? recordResult(record, level, 'lost') : record);
      return;
    }
    const outcome = changed.winner === null ? 'draw' : changed.winner === 1 ? 'won' : 'lost';
    saveRecord(recordResult(record, level, outcome));
  }

  useComputer({
    active: mode === 'computer' && isReady && isPlaying && turn === 2,
    game,
    level,
    seed: game.seed,
    startWorker,
    chooseMove,
    onMove: (askedFor, code) => {
      if (askedFor === game) play([code]);
    },
  });

  const canUndo = isMyTurn && past.length > 0;
  function undo() {
    if (!canUndo) return;
    setMatch({ ...match, game: past.at(-1)!, past: past.slice(0, -1) });
  }

  function nameOf(side: Side) {
    if (mode === 'onePhone') return `${ui.player} ${format(side)}`;
    return side === 1 ? ui.you : ui.computer;
  }

  async function shareResult() {
    const counted = `${ui.turns}: ${format(myTurns)}`;
    if (mode === 'onePhone' || !winner) {
      const result = winner ? `${ui.winner} ${nameOf(winner)}` : ui.draw;
      setNotice(await shareResultLines([ui.gameName, result, ...(winner ? [counted] : [])], ui));
      return;
    }
    const opponent = `${ui.computer} (${ui[level]})`;
    if (winner === 2) {
      setNotice(await shareResultLines([ui.gameName, `${opponent}: 0–1`], ui));
      return;
    }
    const lines = [
      ui.gameName,
      `${opponent}: 1–0`,
      counted,
      ...(isCounted && streak.now > 1 ? [`${ui.streak}: ${format(streak.now)}`] : []),
    ];
    const fragment = challengeFragment({ rule, level, seed: game.seed, turns: myTurns });
    setNotice(await shareResultLines(lines, ui, fragment));
  }

  const placeName = (side: Side, place: number) =>
    place === BAR ? ui.bar : place === OFF ? ui.off : format(pointOf(rule, side, place));
  const previous = lastTurn(game);
  const previousSteps = previous
    ? previous.codes.map((code) => {
        const from = Math.floor(code / 10);
        const to = Math.max(OFF, from - (code % 10));
        return `${placeName(previous.side, from)} → ${placeName(previous.side, to)}`;
      })
    : [];

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: game.status,
        opponent: mode,
        level,
        rule,
        coordinateSystem:
          'steps are from × 10 + die, counted by the side to move: 24 is its furthest point, 1 to 6 its home, 25 the bar; the board lists the places 0 (off) to 25 (bar) of side 1, then of side 2, then the pinned side of each numbered point',
        ready: isReady,
        turn,
        dice: game.dice,
        left: game.left,
        steps: stepsOf(game).map(({ code }) => code),
        board: game.board,
        moves: game.moves,
        winner,
        turns: myTurns,
        toBeat: challenge?.turns ?? null,
        streak,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  });

  const statusText = isPlaying
    ? `${ui.turn}: ${nameOf(turn)}`
    : winner
      ? `${ui.winner} ${nameOf(winner)}`
      : ui.draw;

  return (
    <section
      ref={fullScreen.ref}
      className={`backgammon-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.gameName}
    >
      <fieldset className="backgammon-choice" data-early-tap="ignore">
        <legend className="sr-only">{ui.opponent}</legend>
        {modes.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={mode === id}
            onClick={() => mode !== id && start(id, record.rule)}
          >
            {ui[id]}
          </button>
        ))}
      </fieldset>
      <p className="backgammon-status" role="status">
        <span>
          {isPlaying && <i className={`backgammon-mark side-${turn}`} aria-hidden="true" />}
          {statusText}
          {isPlaying && (
            <span className="sr-only">. {`${ui.dice}: ${game.dice.map(format).join(', ')}`}</span>
          )}
        </span>
        <span className="backgammon-news">
          {isStuck
            ? ui.noMove
            : previous &&
              (!past.length || !isPlaying) && (
                <>
                  {nameOf(previous.side)}:{' '}
                  {previousSteps.length
                    ? previousSteps.map((step, index) => (
                        // The arrow points to where the checker went in every language.
                        <Fragment key={index}>
                          {index > 0 && ', '}
                          <bdi dir="ltr">{step}</bdi>
                        </Fragment>
                      ))
                    : ui.noMove}
                </>
              )}
        </span>
      </p>
      {challenge && (
        <p className="backgammon-dare">
          <IconTargetArrow size={20} aria-hidden="true" />
          <span>
            {ui.turnsToBeat}: <strong>{format(challenge.turns)}</strong>
          </span>
        </p>
      )}
      <div className="backgammon-table">
        <div className="backgammon-hand" data-early-tap="ignore">
          {isPlaying ? (
            <>
              <Dice game={game} label={ui.dice} format={format} />
              <button
                className="backgammon-button backgammon-icon"
                type="button"
                aria-label={ui.undo}
                title={ui.undo}
                aria-disabled={!canUndo}
                onClick={undo}
              >
                <IconArrowBackUp size={22} className="rtl-flip" aria-hidden="true" />
              </button>
              <button
                className={`backgammon-button${canEnd ? ' backgammon-main' : ''}`}
                type="button"
                aria-disabled={!canEnd}
                onClick={() => canEnd && play([END_TURN])}
              >
                <IconCheck size={20} aria-hidden="true" />
                {ui.endTurn}
              </button>
            </>
          ) : (
            <>
              <button
                className="backgammon-button backgammon-main"
                type="button"
                onClick={() => void shareResult()}
              >
                <IconShare3 size={20} aria-hidden="true" />
                {ui.share}
              </button>
              {winner && (mode === 'onePhone' || winner === 1) && (
                <p className="backgammon-turns">
                  {ui.turns}: <strong>{format(myTurns)}</strong>
                </p>
              )}
            </>
          )}
        </div>
        <Board game={game} canPlay={isMyTurn} ui={ui} format={format} nameOf={nameOf} onPlay={play} />
      </div>
      <p className="backgammon-race">
        <span>{ui.stepsLeft}</span>
        {([1, 2] as const).map((side) => (
          <span key={side}>
            <i className={`backgammon-mark side-${side}`} aria-hidden="true" />
            <span className="sr-only">{nameOf(side)}</span>{' '}
            <strong>{format(stepsLeft(game.board, side))}</strong>
          </span>
        ))}
      </p>
      {notice && (
        <p className="backgammon-notice" role="status">
          {notice}
        </p>
      )}
      <div className="backgammon-actions">
        <button
          className="backgammon-button"
          type="button"
          data-early-tap="ignore"
          onClick={() => start(mode, record.rule)}
        >
          <IconRefresh size={20} aria-hidden="true" />
          {ui.newGame}
        </button>
        <button
          className="backgammon-button backgammon-icon"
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
      {!isPlaying && <NextGames label={ui.relatedGames} games={next} />}
      {mode === 'computer' && (
        <>
          <fieldset className="backgammon-choice" data-early-tap="ignore">
            <legend className="sr-only">{ui.level}</legend>
            {levels.map((id: Level) => (
              <button
                key={id}
                type="button"
                aria-pressed={level === id}
                onClick={() => level !== id && start(mode, record.rule, { level: id })}
              >
                {ui[id]}
              </button>
            ))}
          </fieldset>
          {isCounted && (
            <p className="backgammon-streak">
              <span>
                {ui.streak}: <strong>{format(streak.now)}</strong>
              </span>
              <span>
                {ui.best}: <strong>{format(streak.best)}</strong>
              </span>
            </p>
          )}
        </>
      )}
      <label className="backgammon-rule">
        <span>{ui.rules}</span>
        <select
          value={rule}
          onChange={(event) => {
            const changed = event.target.value as Rule;
            start(mode, changed, { rule: changed });
          }}
        >
          {rules.map((id) => (
            <option key={id} value={id}>
              {ui[id]}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
