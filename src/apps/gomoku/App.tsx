import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, markOf } from '../../lib/game/turns';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import { storageKey } from './record';
import { SIZE, createGame, playMove, replay, type GameState, type Rule } from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey,
  rules: ['free', 'blocked'],
  createGame,
  playMove,
  replay,
  winnerOf: lastSide,
  chooseMove,
  startWorker: () => new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' }),
  moveFragment,
  readMoves,
};

const describe = ({ line }: GameState) => ({
  coordinateSystem: 'cells are numbered from 0 at the top left, 15 to a row',
  line,
});

export default function App({ lang, ui, next }: AppProps) {
  function boardNews({ game, aim, format }: BoardView<GameState>) {
    const squareName = (cell: number) =>
      `${format(Math.floor(cell / SIZE) + 1)}, ${format((cell % SIZE) + 1)}`;
    if (aim !== null) return `${ui.place}: ${squareName(aim)}`;
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const row = game.line.length
      ? ` (${squareName(game.line[0])} – ${squareName(game.line.at(-1)!)})`
      : '';
    return `${markOf(lastSide(game))}: ${squareName(last)}${row}`;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      // Vietnamese players expect the blocked rule; elsewhere plain five in a row is the common one.
      defaultRule={lang === 'vi' ? 'blocked' : 'free'}
      ruleLabel={ui.blockedRule}
      prefix="gomoku"
      boardNews={boardNews}
      describe={describe}
    >
      {(view) => <Board {...view} label={ui.boardLabel} />}
    </TurnGame>
  );
}
