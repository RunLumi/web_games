import { useCallback } from 'react';
import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, type Side } from '../../lib/game/turns';
import { gameNumberFormatter } from '../../lib/i18n/format';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import {
  createGame,
  legalMoves,
  pitNumberOf,
  playMove,
  replay,
  rules,
  scoreOf,
  winnerOf,
  type GameState,
  type Rule,
} from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey: 'lumi.webgames.mancala.v1',
  rules,
  createGame,
  playMove,
  replay,
  winnerOf,
  scoreOf,
  chooseMove,
  startWorker: () => new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' }),
  moveFragment,
  readMoves,
};

const describe = (game: GameState) => ({
  coordinateSystem:
    'moves are pits in the direction of play: 0 to 5 for player 1, whose store is 6, and 7 to 12 for player 2, whose store is 13; board lists the stones in that order',
  board: game.board,
  scores: scoreOf(game),
  legalMoves: legalMoves(game),
  landed: game.landed,
  again: game.again,
});

export default function App({ lang, ui, next }: AppProps) {
  const { format } = gameNumberFormatter(lang);
  const sideName = useCallback(
    (side: Side) => `${ui.player} ${gameNumberFormatter(lang).format(side)}`,
    [ui.player, lang],
  );

  function boardNews({ game, nameOf }: BoardView<GameState>) {
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const mover = nameOf(lastSide(game));
    const [first, second] = scoreOf(game).map(format);
    const again = game.again ? ` ${mover}: ${ui.again}.` : '';
    return `${mover}: ${format(pitNumberOf(last))}. ${nameOf(1)} ${first}, ${nameOf(2)} ${second}.${again}`;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule="capture"
      ruleLabel={ui.avalanche}
      prefix="mancala"
      boardNews={boardNews}
      describe={describe}
      sideName={sideName}
      sideMark={(side, className) => (
        <span className={`${className} side-${side}`} aria-hidden="true">
          {format(side)}
        </span>
      )}
      hasPlaceButton={false}
    >
      {(view) => <Board {...view} label={ui.boardLabel} againLabel={ui.again} />}
    </TurnGame>
  );
}
