import { boards, isBoard, isOrder, isScore, orders, type Setup } from './rules.ts';

/** The longest sequence for each board and order, and the settings used last. */
export type Saved = {
  setup: Setup;
  players: 1 | 2;
  sound: boolean;
  best: Readonly<Record<string, number>>;
};

export const defaultSaved: Saved = {
  setup: { board: 9, order: 'forward' },
  players: 1,
  sound: false,
  best: {},
};

const keyOf = ({ board, order }: Setup) => `${board}-${order}`;
const keys = boards.flatMap((board) => orders.map((order) => keyOf({ board, order })));

export const bestOf = (saved: Saved, setup: Setup): number => saved.best[keyOf(setup)] ?? 0;

export function saveScore(saved: Saved, setup: Setup, score: number): Saved {
  if (score <= bestOf(saved, setup)) return saved;
  return { ...saved, best: { ...saved.best, [keyOf(setup)]: score } };
}

/** Read untrusted storage. Damaged parts are dropped and the rest is kept. */
export function parseSaved(text: string | null): Saved {
  try {
    const value = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    if (!value || typeof value !== 'object') return defaultSaved;
    const { board, order } = (value.setup ?? {}) as Partial<Setup>;
    const scores = (value.best ?? {}) as Record<string, unknown>;
    return {
      setup: isBoard(board) && isOrder(order) ? { board, order } : defaultSaved.setup,
      players: value.players === 2 ? 2 : 1,
      sound: value.sound === true,
      best: Object.fromEntries(
        keys.filter((key) => isScore(scores[key])).map((key) => [key, scores[key] as number]),
      ),
    };
  } catch {
    return defaultSaved;
  }
}
