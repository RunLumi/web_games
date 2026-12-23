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
  edgeOf,
  latestTurn,
  playMove,
  replay,
  rules,
  scoreOf,
  winnerOf,
  type DotsGame,
  type Rule,
} from './match';
import './game.css';

const engine: TurnEngine<Rule, DotsGame> = {
  storageKey: 'lumi.webgames.dots-and-boxes.v1',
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

const describe = ({ board }: DotsGame) => ({
  coordinateSystem:
    'moves are lines from 0: horizontal ones row by row from the top left, then vertical ones; boxes hold the side that closed them, 0 or 1, or -1',
  size: { rows: board.rows, cols: board.cols },
  scores: board.scores,
  boxes: board.boxes,
});

export default function App({ lang, ui, next }: AppProps) {
  const { format } = gameNumberFormatter(lang);
  const lineLabels = { horizontal: ui.drawHorizontal, vertical: ui.drawVertical };
  const sideName = useCallback(
    (side: Side) => `${ui.player} ${gameNumberFormatter(lang).format(side)}`,
    [ui.player, lang],
  );

  function boardNews({ game, nameOf }: BoardView<DotsGame>) {
    if (!game.moves.length) return '';
    const lines = latestTurn(game).map((line) => {
      const { orientation, row, col } = edgeOf(game.rule, line);
      return `${lineLabels[orientation]} ${format(row + 1)}, ${format(col + 1)}`;
    });
    const [first, second] = scoreOf(game).map(format);
    return `${nameOf(lastSide(game))}: ${lines.join('; ')}. ${nameOf(1)} ${first}, ${nameOf(2)} ${second}`;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule="standard"
      ruleLabel={ui.largeBoard}
      prefix="dots"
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
      {(view) => <Board {...view} label={ui.boardLabel} movesLabel={ui.moves} lineLabels={lineLabels} />}
    </TurnGame>
  );
}
