import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TurnGame, type TurnEngine } from '../../lib/game/turn-game';
import type { AppProps } from '../../lib/model';
import { gameNumberFormatter } from '../../lib/i18n/format';
import { Board, holeName } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import { Marble } from './Marble';
import { Party } from './Party';
import {
  createGame,
  duelRules,
  legalMoves,
  playMove,
  readRule,
  recentTracks,
  replay,
  scoreOf,
  seatCounts,
  type Duel,
  type GameState,
  type Seat,
  type SeatCount,
  type Style,
} from './rules';
import { Scores } from './Scores';
import { defaultTable, DUEL_KEY, loadTable, saveTable, withSeats, type Table } from './settings';
import './game.css';

const startWorker = () =>
  new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' });

const engine: TurnEngine<Style, Duel> = {
  storageKey: DUEL_KEY,
  rules: duelRules,
  createGame,
  playMove,
  replay,
  winnerOf: (game) => game.winner!,
  chooseMove,
  startWorker,
  moveFragment,
  readMoves,
};

const describe = (game: Duel) => ({
  coordinateSystem:
    'holes are numbered row by row from the top, left to right; a move is from × 128 + to; side 1 starts at the bottom',
  scores: scoreOf(game),
  winner: game.winner,
  legalMoves: legalMoves(game),
});

export default function App({ lang, ui, next }: AppProps) {
  const [table, setTable] = useState<Table>(defaultTable);
  const hasChangedSeats = useRef(false);
  const { format } = gameNumberFormatter(lang);

  useEffect(() => {
    /** A friend's link is always a game for two. */
    const makeRoomForLink = () => {
      if (readMoves(window.location.hash)) setTable((current) => ({ ...current, seats: 2 }));
    };
    setTable(loadTable());
    makeRoomForLink();
    window.addEventListener('hashchange', makeRoomForLink);
    return () => window.removeEventListener('hashchange', makeRoomForLink);
  }, []);

  useEffect(() => {
    // The pressed button was replaced together with the rest of the table.
    if (!hasChangedSeats.current) return;
    hasChangedSeats.current = false;
    document.querySelector<HTMLElement>('.marble-count [aria-pressed="true"]')?.focus();
  }, [table.seats]);

  const changeTable = useCallback((changed: Table) => {
    setTable(changed);
    saveTable(changed);
  }, []);

  const colorName = useCallback(
    (seat: Seat) => [ui.red, ui.blue, ui.yellow, ui.green, ui.purple, ui.white][seat - 1],
    [ui],
  );
  const styleNames = useMemo(() => ({ standard: ui.standard, quick: ui.quick, leap: ui.leap }), [ui]);
  const hintFor = (style: Style) => (style === 'leap' ? ui.leapHint : ui.hopHint);

  /** The last moves in words, oldest first, and the marbles everyone has home. */
  function newsOf(
    game: GameState,
    count: number,
    nameOf: (seat: Seat) => string,
    formatNumber: (value: number) => string,
    isTurned = false,
  ): string {
    if (!game.moves.length || count < 1) return '';
    const { style } = readRule(game.rule);
    const nameHole = (hole: number) => holeName(style, hole, formatNumber, isTurned);
    const ways = recentTracks(game, count)
      .toReversed()
      .map(({ seat, path }) => `${nameOf(seat)}: ${nameHole(path[0])} → ${nameHole(path.at(-1)!)}.`);
    const scores = scoreOf(game).map(
      (home, index) => `${nameOf((index + 1) as Seat)} ${formatNumber(home)}`,
    );
    return `${ways.join(' ')} ${scores.join(', ')}.`;
  }

  function changeSeats(seats: SeatCount) {
    // Leaving for a larger table also leaves a friend's link.
    if (window.location.hash && readMoves(window.location.hash)) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    hasChangedSeats.current = true;
    changeTable(withSeats(table, seats));
  }

  const firstChoice = (isLocked: boolean) => (
    <fieldset className="marble-count" disabled={isLocked} data-early-tap="ignore">
      <legend>{ui.players}</legend>
      {seatCounts.map((count) => (
        <button
          key={count}
          type="button"
          aria-pressed={table.seats === count}
          onClick={() => table.seats !== count && changeSeats(count)}
        >
          {format(count)}
        </button>
      ))}
    </fieldset>
  );

  if (table.seats !== 2) {
    return (
      <Party
        // A new number of players is a new game.
        key={table.seats}
        lang={lang}
        ui={ui}
        next={next}
        table={table}
        onTable={changeTable}
        startWorker={startWorker}
        styleNames={styleNames}
        colorName={colorName}
        hintFor={hintFor}
        newsOf={newsOf}
        firstChoice={firstChoice}
      />
    );
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule="standard"
      ruleLabel={ui.rules}
      ruleNames={styleNames}
      prefix="marble"
      boardNews={({ game, nameOf, format, mySide }) =>
        newsOf(game, 1, (seat) => nameOf(seat === 1 ? 1 : 2), format, mySide === 2)
      }
      hint={(game) => hintFor(game.rule)}
      keepsHintSpace
      describe={describe}
      sideName={colorName}
      sideMark={(side, className) => (
        <span className={className}>
          <Marble seat={side} />
        </span>
      )}
      hasPlaceButton={false}
      firstChoice={firstChoice}
    >
      {({ game, canPlay, mySide, nameOf, format, onPlay }) => (
        <>
          <Scores
            game={game}
            nameOf={(seat) => nameOf(seat === 1 ? 1 : 2)}
            computerLabel={ui.computer}
            colorName={colorName}
            format={format}
          />
          <Board
            game={game}
            canPlay={canPlay}
            isTurned={mySide === 2}
            label={ui.boardLabel}
            format={format}
            colorName={colorName}
            onPlay={onPlay}
          />
        </>
      )}
    </TurnGame>
  );
}
