import { useCallback, useMemo } from 'react';
import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, turnCountOf, type Side } from '../../lib/game/turns';
import type { AppProps } from '../../lib/model';
import { Board } from './Board';
import { chooseMove } from './computer';
import { usualRule } from './defaults';
import { moveFragment, readMoves } from './link';
import { Piece } from './Piece';
import {
  createGame,
  isDark,
  legalMoves,
  mustCapture,
  playMove,
  readStep,
  replay,
  rules,
  ruleSets,
  scoreOf,
  winnerOf,
  type GameState,
  type Rule,
} from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey: 'lumi.webgames.checkers.v1',
  rules,
  createGame,
  playMove,
  replay,
  winnerOf,
  // Players see a capture of several jumps as one move.
  countMoves: turnCountOf,
  scoreOf,
  chooseMove,
  startWorker: () => new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' }),
  moveFragment,
  readMoves,
};

const describe = (game: GameState) => ({
  coordinateSystem:
    'squares are row × size + column, both from 0 at the top left; a move is from × size² + to, and each jump of a longer capture is its own move',
  size: ruleSets[game.rule].size,
  board: game.board,
  scores: scoreOf(game),
  legalMoves: legalMoves(game).map((step) => readStep(game.rule, step)),
  mustCapture: mustCapture(game),
  chain: game.chain,
});

export default function App({ lang, ui, next }: AppProps) {
  const sideName = useCallback(
    (side: Side, rule: Rule) => (isDark(side, rule) ? ui.dark : ui.light),
    [ui],
  );
  const ruleNames = useMemo(
    () => ({
      american: ui.american,
      international: ui.international,
      brazilian: ui.brazilian,
      russian: ui.russian,
      spanish: ui.spanish,
      turkish: ui.turkish,
    }),
    [ui],
  );

  function boardNews({ game, format, nameOf }: BoardView<GameState>) {
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const { size } = ruleSets[game.rule];
    const { from, to } = readStep(game.rule, last);
    const squareName = (cell: number) =>
      `${format(Math.floor(cell / size) + 1)}, ${format((cell % size) + 1)}`;
    const [first, second] = scoreOf(game).map(format);
    return `${nameOf(lastSide(game))}: ${squareName(from)} → ${squareName(to)}. ${nameOf(1)} ${first}, ${nameOf(2)} ${second}.`;
  }

  return (
    <TurnGame
      lang={lang}
      ui={ui}
      next={next}
      engine={engine}
      defaultRule={usualRule(lang)}
      ruleLabel={ui.rules}
      ruleNames={ruleNames}
      prefix="checkers"
      boardNews={boardNews}
      hint={(game) => mustCapture(game) && ui.mustCapture}
      describe={describe}
      sideName={sideName}
      sideMark={(side, className, rule) => (
        <span className={className} aria-hidden="true">
          <Piece isDark={isDark(side, rule)} />
        </span>
      )}
      hasPlaceButton={false}
    >
      {(view) => <Board {...view} label={ui.boardLabel} kingLabel={ui.king} sideName={sideName} />}
    </TurnGame>
  );
}
