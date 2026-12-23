import { useEffect, useRef } from 'react';
import { chooseMove, type Level } from './computer';
import type { MoveReply, MoveRequest } from './computer.worker';
import type { GameState } from './rules';

/** Long enough to see the reply appear, short enough not to wait for it. */
const MIN_THINKING_MS = 350;

type ComputerTurn = {
  /** True while the computer is to move. */
  active: boolean;
  game: GameState;
  level: Level;
  seed: number;
  onMove: (game: GameState, cell: number) => void;
};

/** Ask the computer for a move off the main thread. A move for an older board is dropped. */
export function useComputer({ active, game, level, seed, onMove }: ComputerTurn) {
  const worker = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const deliver = useRef(onMove);
  useEffect(() => {
    deliver.current = onMove;
  });

  useEffect(() => () => worker.current?.terminate(), []);

  useEffect(() => {
    if (!active) return;
    const id = ++requestId.current;
    const startedAt = performance.now();
    let timer: number | undefined;
    const answer = (move: number) => {
      const wait = Math.max(0, MIN_THINKING_MS - (performance.now() - startedAt));
      timer = window.setTimeout(() => deliver.current(game, move), wait);
    };
    const answerHere = () => answer(chooseMove(game, level, seed));
    const onMessage = ({ data }: MessageEvent<MoveReply>) => {
      if (data.id === id) answer(data.move);
    };
    const onError = () => {
      // Without workers the game still plays; the search is short enough for this thread.
      worker.current?.terminate();
      worker.current = null;
      answerHere();
    };

    try {
      worker.current ??= new Worker(new URL('./computer.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      answerHere();
      return () => window.clearTimeout(timer);
    }
    const current = worker.current;
    current.addEventListener('message', onMessage);
    current.addEventListener('error', onError);
    const request: MoveRequest = { id, rule: game.rule, moves: [...game.moves], level, seed };
    current.postMessage(request);
    return () => {
      window.clearTimeout(timer);
      current.removeEventListener('message', onMessage);
      current.removeEventListener('error', onError);
    };
  }, [active, game, level, seed]);
}
