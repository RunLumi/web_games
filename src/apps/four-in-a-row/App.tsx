import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, markOf } from '../../lib/game/turns';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import { createGame, playMove, replay, sizes, type GameState, type Rule } from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey: 'lumi.webgames.four-in-a-row.v1',
  rules: ['standard', 'large'],
  createGame,
  playMove,
  replay,
  winnerOf: lastSide,
  chooseMove,
  startWorker: () => new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' }),
  moveFragment,
  readMoves,
};

const describe = ({ rule, line }: GameState) => ({
  coordinateSystem:
    'moves are columns from 0 at the left; line spaces are row × columns + column, from 0 at the top left',
  ...sizes[rule],
  line,
});

export default function App({ lang, ui, next }: AppProps) {
  function boardNews({ game, format }: BoardView<GameState>) {
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const move = `${markOf(lastSide(game))}: ${ui.column} ${format(last + 1)}`;
    const columns = new Set(game.line.map((space) => space % sizes[game.rule].columns));
    const winning = [...columns].sort((a, b) => a - b).map((column) => format(column + 1));
    return winning.length ? `${move} (${winning.join(', ')})` : move;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule="standard"
      ruleLabel={ui.largeBoard}
      prefix="fourrow"
      boardNews={boardNews}
      describe={describe}
      hasPlaceButton={false}
    >
      {(view) => <Board {...view} label={ui.boardLabel} columnLabel={ui.column} />}
    </TurnGame>
  );
}
