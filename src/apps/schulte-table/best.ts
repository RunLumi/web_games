import { isOrder, isRun, isSize, orders, sizes, type Setup } from './rules.ts';

/** The fastest run of each table size and order, and the setup used last. */
export type Saved = { setup: Setup; best: Readonly<Record<string, readonly number[]>> };

export const defaultSetup: Setup = { size: 5, order: 'up' };
export const emptySaved: Saved = { setup: defaultSetup, best: {} };

const keyOf = ({ size, order }: Setup) => `${size}-${order}`;

export const bestRun = (saved: Saved, setup: Setup): readonly number[] | null =>
  saved.best[keyOf(setup)] ?? null;

/** Keep a run only when it is faster than the last one for the same setup. */
export function saveRun(saved: Saved, setup: Setup, run: readonly number[]): Saved {
  const best = bestRun(saved, setup);
  if (best && best.at(-1)! <= run.at(-1)!) return saved;
  return { ...saved, best: { ...saved.best, [keyOf(setup)]: run } };
}

/** Read untrusted storage. Damaged parts are dropped and the rest is kept. */
export function parseSaved(text: string | null): Saved {
  try {
    const value = JSON.parse(text ?? 'null') as { setup?: Partial<Setup>; best?: unknown } | null;
    if (!value || typeof value !== 'object') return emptySaved;
    const { size, order } = value.setup ?? {};
    const runs = (value.best ?? {}) as Record<string, unknown>;
    const setups = sizes.flatMap((size) => orders.map((order) => ({ size, order })));
    const best = Object.fromEntries(
      setups
        .map((setup) => [keyOf(setup), runs[keyOf(setup)], setup.size] as const)
        .filter(([, run, size]) => isRun(run, size))
        .map(([key, run]) => [key, run as number[]]),
    );
    return { setup: isSize(size) && isOrder(order) ? { size, order } : defaultSetup, best };
  } catch {
    return emptySaved;
  }
}
