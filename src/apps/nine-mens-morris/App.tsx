import { useCallback, useMemo } from 'react';
import { TurnGame, type BoardView, type TurnEngine } from '../../lib/game/turn-game';
import { lastSide, otherSide, turnCountOf, type Side } from '../../lib/game/turns';
import type { AppProps } from '../../lib/model';
import { Board, placeName } from './Board';
import { chooseMove } from './computer';
import { moveFragment, readMoves } from './link';
import { Piece } from './Piece';
import {
  createGame,
  layouts,
  legalMoves,
  phaseOf,
  playMove,
  readStep,
  replay,
  rules,
  scoreOf,
  winnerOf,
  type GameState,
  type Rule,
  type Step,
} from './rules';
import './game.css';

const engine: TurnEngine<Rule, GameState> = {
  storageKey: 'lumi.webgames.nine-mens-morris.v1',
  rules,
  createGame,
  playMove,
  replay,
  winnerOf,
  // A mill and the piece it takes are one move to a player.
  countMoves: turnCountOf,
  // No `scoreOf`: a blocked side can lose with more pieces, so a shared result says 1–0, not 7–8.
  chooseMove,
  startWorker: () => new Worker(new URL('./computer.worker.ts', import.meta.url), { type: 'module' }),
  moveFragment,
  readMoves,
};

/** In Zulu the game people know is Morabaraba, which has twelve pieces and diagonal lines. */
const usualRule = (lang: string): Rule => (lang === 'zu' ? 'twelve' : 'nine');

const describe = (game: GameState) => ({
  coordinateSystem:
    'points are numbered ring by ring from the outside, clockwise from the top left; from null places a piece, to null takes one',
  points: layouts[game.rule].points,
  phase: phaseOf(game),
  pieces: scoreOf(game),
  inHand: [game.hand[1], game.hand[2]],
  legalMoves: legalMoves(game).map(readStep),
});

export default function App({ lang, ui, next }: AppProps) {
  const sideName = useCallback((side: Side) => (side === 1 ? ui.light : ui.dark), [ui]);
  const ruleNames = useMemo(
    () => ({ nine: ui.nine, grounded: ui.grounded, six: ui.six, twelve: ui.twelve }),
    [ui],
  );
  const hints = { place: ui.placeHint, move: ui.moveHint, fly: ui.flyHint, take: ui.takeHint };

  function boardNews({ game, format, nameOf }: BoardView<GameState>) {
    const last = game.moves.at(-1);
    if (last === undefined) return '';
    const { from, to } = readStep(last);
    const mover = lastSide(game);
    const [first, second] = scoreOf(game).map(format);
    const pieces = `${nameOf(1)} ${first}, ${nameOf(2)} ${second}.`;
    const nameAt = (point: number) => placeName(game.rule, point, format);
    const pathOf = (step: Step) =>
      `${step.from === null ? '' : `${nameAt(step.from)} → `}${nameAt(step.to!)}`;
    if (to === null) {
      // The computer takes a piece so soon after its mill that the mill is named again here.
      const mill = pathOf(readStep(game.moves.at(-2)!));
      return `${nameOf(mover)}: ${mill}; ${ui.taken} ${nameAt(from!)} (${nameOf(otherSide(mover))}). ${pieces}`;
    }
    return `${nameOf(mover)}: ${pathOf({ from, to })}. ${pieces}`;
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
      prefix="morris"
      boardNews={boardNews}
      hint={(game) => hints[phaseOf(game)]}
      describe={describe}
      sideName={sideName}
      sideMark={(side, className) => (
        <span className={className} aria-hidden="true">
          <Piece side={side} />
        </span>
      )}
      hasPlaceButton={false}
    >
      {(view) => <Board {...view} label={ui.boardLabel} inHandLabel={ui.inHand} sideName={sideName} />}
    </TurnGame>
  );
}
