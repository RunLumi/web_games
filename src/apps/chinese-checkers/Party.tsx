import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  IconArrowBackUp,
  IconArrowsMaximize,
  IconArrowsMinimize,
  IconRefresh,
  IconShare3,
} from '@tabler/icons-react';
import { useEarlyTaps } from '../../lib/game/early-taps';
import { NextGames } from '../../lib/game/next-games';
import { platform } from '../../lib/game/platform';
import { shareResultLines } from '../../lib/game/share';
import { levels, type Level, type Turns } from '../../lib/game/turns';
import { useComputer } from '../../lib/game/use-computer';
import { useGameFullscreen } from '../../lib/game/use-game-fullscreen';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { Marble } from './Marble';
import {
  createGame,
  legalMoves,
  playMove,
  replay,
  ruleFor,
  scoreOf,
  styles,
  type GameState,
  type Rule,
  type Seat,
  type Style,
} from './rules';
import { Scores } from './Scores';
import type { Table } from './settings';

type PartyProps = Pick<AppProps, 'lang' | 'ui' | 'next'> & {
  table: Table;
  onTable: (table: Table) => void;
  startWorker: () => Worker;
  styleNames: Readonly<Record<Style, string>>;
  colorName: (seat: Seat) => string;
  hintFor: (style: Style) => string;
  newsOf: (
    game: GameState,
    count: number,
    nameOf: (seat: Seat) => string,
    format: (value: number) => string,
  ) => string;
  /** The number of players, chosen above everything else. */
  firstChoice: (isLocked: boolean) => ReactNode;
};

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const chooseForTable = (turns: Turns<Rule>, level: Level, seed: number) =>
  chooseMove(replay(turns.rule, turns.moves), level, seed);

/** Three, four or six players around one phone. Seats without a person are played by the computer. */
export function Party({
  lang,
  ui,
  next,
  table,
  onTable,
  startWorker,
  styleNames,
  colorName,
  hintFor,
  newsOf,
  firstChoice,
}: PartyProps) {
  const { seats, people, style, level } = table;
  const [game, setGame] = useState<GameState>(() => createGame(ruleFor(style, seats)));
  const [seed, setSeed] = useState(0);
  const [notice, setNotice] = useState('');
  const fullScreen = useGameFullscreen();
  useEarlyTaps();

  const format = gameNumberFormatter(lang).format;
  const playing = game.status === 'playing';
  const isPerson = (seat: Seat) => seat <= people;
  const isUnderway = playing && game.moves.length > 0;
  const lastOwn = game.movers.findLastIndex(isPerson);
  const canUndo = playing && isPerson(game.turn) && lastOwn >= 0;
  const nameOf = (seat: Seat) => (people === 1 && seat === 1 ? ui.you : colorName(seat));

  useEffect(() => {
    void platform.gameReady();
    setSeed(randomSeed());
    return () => void platform.gameplayStop();
  }, []);

  useEffect(() => {
    window.render_game_to_text = () =>
      JSON.stringify({
        mode: game.status,
        players: seats,
        people,
        level,
        rule: game.rule,
        turn: game.turn,
        moves: game.moves,
        scores: scoreOf(game),
        winner: game.winner,
        legalMoves: legalMoves(game),
        fullScreen: fullScreen.active,
      });
    window.advanceTime = () => undefined;
    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, [game, seats, people, level, fullScreen.active]);

  function start(changed: Table) {
    onTable(changed);
    setGame(createGame(ruleFor(changed.style, changed.seats)));
    setSeed(randomSeed());
    setNotice('');
  }

  function play(move: number) {
    if (!game.moves.length) void platform.gameplayStart();
    const changed = playMove(game, move);
    if (changed.status !== 'playing') void platform.gameplayStop();
    setGame(changed);
    setNotice('');
  }

  // The shared computer code knows two sides; all it needs here is the list of moves.
  const turns = useMemo<Turns<Rule>>(
    () => ({ rule: game.rule, moves: game.moves, status: game.status }),
    [game],
  );
  useComputer({
    active: playing && !isPerson(game.turn) && seed !== 0,
    game: turns,
    level,
    seed,
    startWorker,
    chooseMove: chooseForTable,
    onMove: (askedFor, move) => {
      if (askedFor === turns) play(move);
    },
  });

  async function shareResult() {
    const places = scoreOf(game)
      .map((home, index) => ({ seat: (index + 1) as Seat, home }))
      .sort(
        (a, b) => Number(b.seat === game.winner) - Number(a.seat === game.winner) || b.home - a.home,
      );
    const lines = places.map(({ seat, home }) => `${colorName(seat)}: ${format(home)}`);
    setNotice(await shareResultLines([ui.gameName, lines.join(' · ')], ui));
  }

  // While computers move, only the turn is announced; then all of their moves come in one piece.
  const isQuiet = playing && !isPerson(game.turn);
  const sinceOwn = game.moves.length - 1 - lastOwn;
  const news = isQuiet ? '' : newsOf(game, Math.max(1, sinceOwn), nameOf, format);

  const statusSeat = game.winner ?? game.turn;
  const statusText =
    game.status === 'draw'
      ? ui.draw
      : game.winner
        ? `${ui.winner} ${nameOf(game.winner)}`
        : `${ui.turn}: ${nameOf(game.turn)}`;

  return (
    <section
      ref={fullScreen.ref}
      className={`marble-game${fullScreen.fallback ? ' game-fullscreen-fallback' : ''}`}
      aria-label={ui.boardLabel}
    >
      {firstChoice(isUnderway)}
      <p className="marble-status" role="status">
        {game.status !== 'draw' && (
          <span className="marble-mark">
            <Marble seat={statusSeat} />
          </span>
        )}
        <span>{statusText}</span>
        <span
          className="marble-hint"
          style={playing && isPerson(game.turn) ? undefined : { visibility: 'hidden' }}
        >
          {hintFor(style)}
        </span>
        <span className="sr-only">{news}</span>
      </p>

      <Scores
        game={game}
        nameOf={nameOf}
        isComputer={(seat) => !isPerson(seat)}
        computerLabel={ui.computer}
        colorName={colorName}
        format={format}
      />
      <Board
        game={game}
        canPlay={playing && isPerson(game.turn)}
        label={ui.boardLabel}
        format={format}
        colorName={colorName}
        onPlay={play}
      />

      <div className="marble-actions">
        {!playing && (
          <button
            className="marble-button"
            type="button"
            data-early-tap="ignore"
            onClick={() => void shareResult()}
          >
            <IconShare3 size={20} aria-hidden="true" />
            {ui.share}
          </button>
        )}
        <button
          className="marble-button"
          type="button"
          disabled={!canUndo}
          data-early-tap="ignore"
          onClick={() => setGame(replay(game.rule, game.moves.slice(0, lastOwn)))}
        >
          <IconArrowBackUp size={20} className="rtl-flip" aria-hidden="true" />
          {ui.undo}
        </button>
        <button
          className={`marble-button${playing ? '' : ' marble-main'}`}
          type="button"
          data-early-tap="ignore"
          onClick={() => start(table)}
        >
          <IconRefresh size={20} aria-hidden="true" />
          {ui.newGame}
        </button>
        <button
          className="marble-button marble-fullscreen"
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
        <p className="marble-notice" role="status">
          {notice}
        </p>
      )}
      {!playing && <NextGames label={ui.relatedGames} games={next} />}

      <fieldset className="marble-count is-people" disabled={isUnderway} data-early-tap="ignore">
        <legend>{ui.people}</legend>
        {Array.from({ length: seats }, (_, index) => index + 1).map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={people === count}
            onClick={() => people !== count && start({ ...table, people: count })}
          >
            {format(count)}
          </button>
        ))}
      </fieldset>
      {people < seats && (
        <fieldset className="marble-choice" disabled={isUnderway} data-early-tap="ignore">
          <legend className="sr-only">{ui.level}</legend>
          {levels.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={level === id}
              onClick={() => level !== id && start({ ...table, level: id })}
            >
              {ui[id]}
            </button>
          ))}
        </fieldset>
      )}
      <label className="marble-rule">
        <span>{ui.rules}</span>
        <select
          value={style}
          disabled={isUnderway}
          onChange={(event) => start({ ...table, style: event.target.value as Style })}
        >
          {styles.map((id) => (
            <option key={id} value={id}>
              {styleNames[id]}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
