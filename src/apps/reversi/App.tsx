import { useCallback } from 'react';
import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, type Side } from '../../lib/game/turns';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import {
  createGame,
  legalMoves,
  playMove,
  replay,
  rules,
  scoreOf,
  sizes,
  winnerOf,
  type GameState,
  type Rule,
} from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey: 'lumi.webgames.reversi.v1',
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
  coordinateSystem: 'moves are squares: row × size + column, both from 0 at the top left',
  size: sizes[game.rule],
  scores: scoreOf(game),
  legalMoves: legalMoves(game),
  flipped: game.flipped,
  passed: game.passed,
});

export default function App({ lang, ui, next }: AppProps) {
  const sideName = useCallback((side: Side) => (side === 1 ? ui.dark : ui.light), [ui]);

  function boardNews({ game, format, nameOf }: BoardView<GameState>) {
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const size = sizes[game.rule];
    const square = `${format(Math.floor(last / size) + 1)}, ${format((last % size) + 1)}`;
    const [dark, light] = scoreOf(game).map(format);
    const missed = game.passed ? ` ${nameOf(game.passed)}: ${ui.pass}.` : '';
    return `${nameOf(lastSide(game))}: ${square}. ${nameOf(1)} ${dark}, ${nameOf(2)} ${light}.${missed}`;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule="standard"
      ruleLabel={ui.smallBoard}
      prefix="reversi"
      boardNews={boardNews}
      describe={describe}
      sideName={sideName}
      sideMark={(side, className) => (
        <span className={`${className} reversi-disc side-${side}`} aria-hidden="true" />
      )}
      hasPlaceButton={false}
    >
      {(view) => <Board {...view} label={ui.boardLabel} passLabel={ui.pass} sideName={sideName} />}
    </TurnGame>
  );
}
