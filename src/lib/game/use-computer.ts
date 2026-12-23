import { useEffect, useRef } from 'react';
import type { Level, Turns } from './turns';

export type MoveRequest<R extends string = string> = {
  id: number;
  rule: R;
  moves: number[];
  level: Level;
  seed: number;
};
export type MoveReply = { id: number; move: number };

/** Long enough to see the reply appear, short enough not to wait for it. */
const MIN_THINKING_MS = 350;

type ComputerTurn<G> = {
  /** True while the computer is to move. */
  active: boolean;
  game: G;
  level: Level;
  seed: number;
  /** Must return a new worker that answers a `MoveRequest` with a `MoveReply`. */
  startWorker: () => Worker;
  /** The same choice on this thread, for browsers without workers. */
  chooseMove: (game: G, level: Level, seed: number) => number;
  onMove: (game: G, cell: number) => void;
};

/** Ask the computer for a move off the main thread. A move for an older board is dropped. */
export function useComputer<G extends Turns>({
  active,
  game,
  level,
  seed,
  startWorker,
  chooseMove,
  onMove,
}: ComputerTurn<G>) {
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
      worker.current ??= startWorker();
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
  }, [active, game, level, seed, startWorker, chooseMove]);
}
