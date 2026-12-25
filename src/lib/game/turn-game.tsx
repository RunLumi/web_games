import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconCheck,
  IconRefresh,
  IconSend,
  IconShare3,
} from '@tabler/icons-react';
import type { AppProps } from '../model';
import { gameNumberFormatter } from '../i18n/format';
import { useEarlyTaps } from './early-taps';
import { NextGames } from './next-games';
import { platform } from './platform';
import { buildShareMessage, shareResultLines } from './share';
import { emptyRecord, parseRecord, recordResult, type TurnRecord } from './turn-record';
import {
  lastMoveOf,
  lastSide,
  levels,
  markOf,
  moveCountOf,
  otherSide,
  turnOf,
  type Level,
  type Side,
  type Turns,
} from './turns';
import { useComputer } from './use-computer';
import { useGameFullscreen } from './use-game-fullscreen';
import { XoMark } from './xo-mark';

const modes = ['computer', 'onePhone', 'byLink'] as const;
type Mode = (typeof modes)[number];

/** The rules, links and computer opponent of one game. Keep it outside the component. */
export type TurnEngine<R extends string, G extends Turns<R>> = {
  storageKey: string;
  /** With two rules, the usual one first, then the one the checkbox turns on. */
  rules: readonly R[];
  createGame: (rule: R) => G;
  playMove: (game: G, cell: number) => G;
  replay: (rule: R, moves: readonly number[]) => G;
  /** Only asked for a won game. */
  winnerOf: (game: G) => Side;
  /** How many moves a side has made, where players count otherwise than the list of moves does. */
  countMoves?: (game: G, side: Side) => number;
  /** Points per side, for games won on points. */
  scoreOf?: (game: G) => readonly [number, number];
  chooseMove: (game: G, level: Level, seed: number) => number;
  startWorker: () => Worker;
  moveFragment: (game: G) => string;
  readMoves: (fragment: string) => G | null;
};

export type BoardView<G> = {
  game: G;
  /** False while someone else is to move or the game is over. */
  canPlay: boolean;
  /** The side of the person holding this phone; the first side when two people share it. */
  mySide: Side;
  /** A square picked by touch and not yet played. */
  aim: number | null;
  format: (value: number) => string;
  nameOf: (side: Side) => string;
  onAim: (cell: number) => void;
  onPlay: (cell: number) => void;
};

type TurnGameProps<R extends string, G extends Turns<R>> = Pick<AppProps, 'lang' | 'ui' | 'next'> & {
  engine: TurnEngine<R, G>;
  defaultRule: R;
  ruleLabel: string;
  /** Names for a list to choose from, for games with more than two rules. */
  ruleNames?: Readonly<Record<R, string>>;
  /** Starts every class name, so each game keeps its own look. */
  prefix: string;
  /** What sighted players see on the board: the aimed square, the last move and the winning row. */
  boardNews: (view: BoardView<G>) => string;
  /** One more visible sentence for the player who is to move. */
  hint?: (game: G) => ReactNode;
  /** Keep the hint's space while it is not shown, so the board stays put with any font. */
  keepsHintSpace?: boolean;
  /** Extra fields for `render_game_to_text`. */
  describe: (game: G) => Record<string, unknown>;
  /** What two people on one phone are called. X and O unless the game has other names. */
  sideName?: (side: Side, rule: R) => string;
  /** The small picture of a side beside the status. */
  sideMark?: (side: Side, className: string, rule: R) => ReactNode;
  /** False when a touch plays at once, so there is no aimed square to confirm. */
  hasPlaceButton?: boolean;
  /** A choice above all others, such as the number of players. It locks while a round is under way. */
  firstChoice?: (isLocked: boolean) => ReactNode;
  children: (view: BoardView<G>) => ReactNode;
};

type Match<G> = {
  mode: Mode;
  game: G;
  /** The side of the person holding this phone. Both people share it in `onePhone`. */
  mySide: Side;
  /** How many moves arrived in a friend's link. They cannot be undone. */
  received: number;
  seed: number;
};

/** From here on, walking away from the computer counts as a loss. */
const MOVES_THAT_COMMIT = 5;

const drawXoMark = (side: Side, className: string) => <XoMark side={side} className={className} />;

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

/**
 * A game of alternating moves against the computer, on one phone or by link. It owns the turns,
 * streaks, links, sharing and controls; the game supplies its rules and draws its board.
 */
export function TurnGame<R extends string, G extends Turns<R>>({
  lang,
  ui,
  next,
  engine,
  defaultRule,
  ruleLabel,
  ruleNames,
  prefix,
  boardNews,
  hint,
  keepsHintSpace = false,
  describe,
  sideName = markOf,
  sideMark = drawXoMark,
  hasPlaceButton = true,
  firstChoice,
  children,
}: TurnGameProps<R, G>) {
  const newMatch = (mode: Mode, rule: R, mySide: Side = 1): Match<G> => ({
    mode,
    game: engine.createGame(rule),
    mySide,
    received: 0,
    seed: 0,
  });
  const linkedMatch = (game: G): Match<G> => ({
    mode: 'byLink',
    game,
    mySide: game.status === 'playing' ? turnOf(game) : otherSide(lastSide(game)),
    received: game.moves.length,
    seed: 0,
  });

  const [record, setRecord] = useState<TurnRecord<R>>(() => emptyRecord(defaultRule));
  const [match, setMatch] = useState<Match<G>>(() => newMatch('computer', defaultRule));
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
  const turn = turnOf(game);
  const isMyTurn = playing && (mode === 'onePhone' || turn === mySide);
  const myMoves = game.moves.length - received;
  // The computer's opening, which can be several moves long, does not lock the player's choices.
  const isUnderway =
    playing &&
    game.moves.length > (mode === 'computer' ? 1 : 0) &&
    (mode !== 'computer' || moveCountOf(game, mySide) > 0);
  // A move that keeps the turn is not sent yet: the friend could not answer it.
  const mustSend = mode === 'byLink' && myMoves > 0 && !isMyTurn;
  const streak = record.streaks[level];
  /** Take turns going first against the computer, but only after a finished game. */
  const nextSide: Side = mode !== 'computer' ? 1 : playing ? mySide : mySide === 1 ? 2 : 1;

  function store(changed: TurnRecord<R>) {
    try {
      window.localStorage.setItem(engine.storageKey, JSON.stringify(changed));
    } catch {
      // The streak then lasts only as long as this page.
    }
  }

  function saveRecord(changed: TurnRecord<R>) {
    setRecord(changed);
    store(changed);
  }

  const isCommitted = (changed: G) =>
    mode === 'computer' &&
    changed.status === 'playing' &&
    (engine.countMoves ?? moveCountOf)(changed, mySide) >= MOVES_THAT_COMMIT;

  /** Store a committed game as lost until it ends, so closing or reloading the page also leaves it. */
  function storeWhilePlaying(changed: G) {
    if (mode !== 'computer') return;
    store(isCommitted(changed) ? recordResult(record, level, 'lost') : record);
  }

  function clearTurn() {
    setAim(null);
    setNotice('');
    setLinkToCopy('');
  }

  function start(changed: Match<G>) {
    // Leaving a friend's game also leaves its link, so a reload does not bring it back.
    if (!changed.received && engine.readMoves(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (!changed.received) openedLink.current = '';
    setMatch({ ...changed, seed: randomSeed() });
    clearTurn();
  }

  useEffect(() => {
    void platform.gameReady();
    const readRecord = () => {
      let saved: string | null = null;
      try {
        saved = window.localStorage.getItem(engine.storageKey);
      } catch {
        // Storage is optional.
      }
      const loaded = parseRecord(saved, engine.rules, defaultRule);
      setRecord(loaded);
      return loaded;
    };

    const openLink = () => {
      const { hash } = window.location;
      // Back past the skip link repeats the fragment and must not drop moves made since.
      if (hash && hash === openedLink.current) return true;
      const linked = engine.readMoves(hash);
      if (linked) {
        // Opening a link leaves the game on the page, which is stored as lost once it counts.
        readRecord();
        start(linkedMatch(linked));
        openedLink.current = hash;
      }
      return Boolean(linked);
    };
    if (!openLink()) start(newMatch('computer', readRecord().rule));
    window.addEventListener('hashchange', openLink);
    return () => {
      window.removeEventListener('hashchange', openLink);
      void platform.gameplayStop();
    };
  }, [engine, defaultRule]);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: game.status,
        opponent: mode,
        level,
        rule: game.rule,
        turn: sideName(turn, game.rule),
        mySide: sideName(mySide, game.rule),
        moves: game.moves,
        ...describe(game),
        aim,
        streak,
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, mode, level, turn, mySide, aim, streak, fullScreen.active, describe, sideName]);

  function play(cell: number) {
    const changed = engine.playMove(game, cell);
    if (!game.moves.length) void platform.gameplayStart();
    setMatch({ ...match, game: changed });
    clearTurn();
    if (changed.status === 'playing') {
      storeWhilePlaying(changed);
      return;
    }
    void platform.gameplayStop();
    if (mode !== 'computer') return;
    const outcome =
      changed.status === 'draw' ? 'draw' : engine.winnerOf(changed) === mySide ? 'won' : 'lost';
    saveRecord(recordResult(record, level, outcome));
  }

  useComputer({
    active: mode === 'computer' && playing && turn !== mySide && seed !== 0,
    game,
    level,
    seed,
    startWorker: engine.startWorker,
    chooseMove: engine.chooseMove,
    onMove: (askedFor, cell) => {
      if (askedFor === game) play(cell);
    },
  });

  function undo() {
    // Against the computer, take back its reply too, so it is the player's turn again.
    const kept = mode === 'computer' ? lastMoveOf(game, mySide) : game.moves.length - 1;
    const changed = engine.replay(game.rule, game.moves.slice(0, kept));
    setMatch({ ...match, game: changed });
    storeWhilePlaying(changed);
    clearTurn();
  }

  const canUndo =
    playing && (mode === 'computer' ? turn === mySide && lastMoveOf(game, mySide) >= 0 : myMoves > 0);

  function newGame() {
    if (isCommitted(game)) {
      saveRecord(recordResult(record, level, 'lost'));
    }
    // A link game keeps the rule both players just used.
    start(newMatch(mode, game.rule, nextSide));
  }

  function changeRule(rule: R) {
    saveRecord({ ...record, rule });
    start(newMatch(mode, rule, nextSide));
  }

  function changeLevel(changed: Level) {
    saveRecord({ ...record, level: changed });
    start(newMatch(mode, record.rule, nextSide));
  }

  async function sendMove() {
    const fragment = engine.moveFragment(game);
    const outcome = await shareResultLines([ui.gameName], ui, fragment);
    setNotice(outcome);
    if (outcome === ui.shareUnavailable) {
      setLinkToCopy(buildShareMessage([], window.location.href, fragment));
    }
  }

  async function shareResult() {
    const half = game.status === 'draw' ? '½' : null;
    const [first, second] = engine.scoreOf?.(game).map(format) ?? [
      half ?? (engine.winnerOf(game) === 1 ? '1' : '0'),
      half ?? (engine.winnerOf(game) === 2 ? '1' : '0'),
    ];
    const mine = mySide === 1 ? `${first}–${second}` : `${second}–${first}`;
    const lines =
      mode === 'computer'
        ? [
            ui.gameName,
            `${ui.computer} (${ui[level]}): ${mine}`,
            ...(streak.now > 1 ? [`${ui.streak}: ${format(streak.now)}`] : []),
          ]
        : [
            ui.gameName,
            engine.scoreOf
              ? `${sideName(1, game.rule)}: ${first} · ${sideName(2, game.rule)}: ${second}`
              : `${sideName(1, game.rule)} ${first}–${second} ${sideName(2, game.rule)}`,
          ];
    setNotice(await shareResultLines(lines, ui));
  }

  function nameOf(side: Side) {
    if (mode === 'onePhone') return sideName(side, game.rule);
    if (side === mySide) return ui.you;
    return mode === 'computer' ? ui.computer : ui.friend;
  }

  function statusText() {
    if (game.status === 'draw') return ui.draw;
    if (game.status === 'won') return `${ui.winner} ${nameOf(engine.winnerOf(game))}`;
    if (mustSend) return ui.waiting;
    return `${ui.turn}: ${nameOf(turn)}`;
  }

  const view: BoardView<G> = {
    game,
    canPlay: isMyTurn,
    mySide,
    aim,
    format,
    nameOf,
    onAim: setAim,
    onPlay: play,
  };
  const hintNow = (isMyTurn || keepsHintSpace) && hint?.(game);

  return (
    <section
      ref={fullScreen.ref}
      className={`${prefix}-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      {firstChoice?.(isUnderway)}
      <fieldset className={`${prefix}-choice`} disabled={isUnderway} data-early-tap="ignore">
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

      <p className={`${prefix}-status`} role="status">
        {game.status !== 'draw' &&
          sideMark(playing ? turn : engine.winnerOf(game), `${prefix}-mark`, game.rule)}
        <span>{statusText()}</span>
        {hintNow && (
          <span className={`${prefix}-hint`} style={isMyTurn ? undefined : { visibility: 'hidden' }}>
            {hintNow}
          </span>
        )}
        <span className="sr-only">{boardNews(view)}</span>
      </p>

      {children(view)}

      <div className={`${prefix}-actions`}>
        {hasPlaceButton && (
          <button
            className={`${prefix}-button ${prefix}-place`}
            type="button"
            disabled={aim === null}
            onClick={() => aim !== null && play(aim)}
          >
            <IconCheck size={20} aria-hidden="true" />
            {ui.place}
          </button>
        )}
        {mustSend && (
          <button
            className={`${prefix}-button ${prefix}-main`}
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
            className={`${prefix}-button ${prefix}-share`}
            type="button"
            data-early-tap="ignore"
            onClick={() => void shareResult()}
          >
            <IconShare3 size={20} aria-hidden="true" />
            {ui.share}
          </button>
        )}
        <button
          className={`${prefix}-button`}
          type="button"
          disabled={!canUndo}
          data-early-tap="ignore"
          onClick={undo}
        >
          <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
          {ui.undo}
        </button>
        <button
          className={`${prefix}-button${playing ? '' : ` ${prefix}-main`}`}
          type="button"
          data-early-tap="ignore"
          onClick={newGame}
        >
          <IconRefresh size={20} aria-hidden="true" />
          {ui.newGame}
        </button>
        <button
          className={`${prefix}-button ${prefix}-fullscreen`}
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
        <p className={`${prefix}-notice`} role="status">
          {notice}
        </p>
      )}
      {linkToCopy && (
        <input
          className={`${prefix}-link`}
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
          <fieldset className={`${prefix}-choice`} disabled={isUnderway} data-early-tap="ignore">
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
          <p className={`${prefix}-streak`}>
            <span>
              {ui.streak}: <strong>{format(streak.now)}</strong>
            </span>
            <span>
              {ui.best}: <strong>{format(streak.best)}</strong>
            </span>
          </p>
        </>
      )}
      {ruleNames ? (
        <label className={`${prefix}-rule`}>
          <span>{ruleLabel}</span>
          <select
            value={game.rule}
            disabled={isUnderway}
            onChange={(event) => changeRule(event.target.value as R)}
          >
            {engine.rules.map((rule) => (
              <option key={rule} value={rule}>
                {ruleNames[rule]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label className={`${prefix}-rule`}>
          <input
            type="checkbox"
            checked={game.rule === engine.rules[1]}
            disabled={isUnderway}
            onChange={(event) => changeRule(engine.rules[event.target.checked ? 1 : 0])}
          />
          <span>{ruleLabel}</span>
        </label>
      )}
    </section>
  );
}
