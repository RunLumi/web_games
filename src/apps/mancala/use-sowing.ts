import { useEffect, useState } from 'react';
import { stepsOf, type GameState, type Step } from './rules';

const STEP_MS = 130;

/** Long moves speed up, so an avalanche is still followed but not waited for. */
function paceOf(waiting: number): number {
  if (waiting > 60) return 25;
  return waiting > 16 ? 55 : STEP_MS;
}

const isNextMove = (before: GameState, after: GameState) =>
  before.rule === after.rule &&
  after.moves.length === before.moves.length + 1 &&
  before.moves.every((pit, index) => pit === after.moves[index]);

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shows each new move stone by stone. The rules have already played it; this is only the picture. */
export function useSowing(game: GameState): { step: Step | null; skip: () => void } {
  const [shown, setShown] = useState(game);
  const [steps, setSteps] = useState<readonly Step[]>([]);

  // Set while rendering, so the finished board never flashes up before its first step.
  if (shown !== game) {
    setShown(game);
    const pit = game.moves.at(-1);
    const follows = pit !== undefined && isNextMove(shown, game) && !prefersStill();
    // The computer can answer while the last move is still being shown.
    setSteps(follows ? [...steps, ...stepsOf(shown, pit)] : []);
  }

  useEffect(() => {
    if (!steps.length) return;
    const timer = window.setTimeout(() => setSteps((waiting) => waiting.slice(1)), paceOf(steps.length));
    return () => window.clearTimeout(timer);
  }, [steps]);

  return { step: steps[0] ?? null, skip: () => setSteps([]) };
}
