import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, markOf } from '../../lib/game/turns';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import {
  boardAfter,
  boardOf,
  createGame,
  placeOf,
  playMove,
  replay,
  type GameState,
  type Rule,
} from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey: 'lumi.webgames.ultimate-tic-tac-toe.v1',
  rules: ['classic', 'majority'],
  createGame,
  playMove,
  replay,
  winnerOf: (game) => game.winner || lastSide(game),
  chooseMove,
  startWorker: () => new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' }),
  moveFragment,
  readMoves,
};

const describe = ({ boards, nextBoard, winner, line }: GameState) => ({
  coordinateSystem: 'cell = small board × 9 + square, both from 0 at the top left, row by row',
  boards,
  nextBoard,
  winner,
  line,
});

export default function App({ lang, ui, next }: AppProps) {
  function boardNews({ game, aim, format }: BoardView<GameState>) {
    const squareName = (cell: number) => `${format(boardOf(cell) + 1)}, ${format(placeOf(cell) + 1)}`;
    const sentTo = (board: number | null | undefined) => {
      if (board === undefined) return '';
      return board === null ? `. ${ui.nextAny}` : `. ${ui.nextBoard}: ${format(board + 1)}`;
    };
    if (aim !== null) return `${ui.place}: ${squareName(aim)}${sentTo(boardAfter(game, aim))}`;
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const move = `${markOf(lastSide(game))}: ${squareName(last)}`;
    if (game.status === 'playing') return `${move}${sentTo(game.nextBoard)}`;
    const line = game.line.map((board) => format(board + 1)).join(', ');
    return line ? `${move} (${line})` : move;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule="classic"
      ruleLabel={ui.tieRule}
      prefix="uttt"
      boardNews={boardNews}
      hint={({ nextBoard }) => (nextBoard === null ? ui.anyBoard : ui.litBoard)}
      describe={describe}
    >
      {(view) => (
        <Board {...view} label={ui.boardLabel} nextBoardLabel={ui.nextBoard} nextAnyLabel={ui.nextAny} />
      )}
    </TurnGame>
  );
}
