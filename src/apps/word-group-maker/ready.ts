import { createRandom } from '../../lib/game/random.ts';
import { createPuzzle, GROUP_COUNT, WORDS_PER_GROUP, type Puzzle } from './rules.ts';

type ReadyGroup = { label: string; words: readonly string[] };

/** Words for the puzzles a visitor can play at once. One file per locale in `word-packs/`. */
export type WordPack = {
  /** Everyday groups. Each has more words than a puzzle needs, and no word fits two of them. */
  groups: readonly ReadyGroup[];
  /** Finished puzzles in which some words seem to fit two groups. Only a few locales have them. */
  puzzles?: readonly (readonly ReadyGroup[])[];
};

export type ReadyPuzzle = { puzzle: Puzzle; played: readonly number[] };

function draw<T>(items: readonly T[], count: number, random: () => number): T[] {
  return items
    .map((item) => ({ item, order: random() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map(({ item }) => item);
}

/**
 * Pick the next ready puzzle. Finished puzzles come first, each once; `played` lists those already
 * used. After that, and in locales without any, the seed draws four everyday groups.
 */
export function nextReadyPuzzle(
  pack: WordPack,
  seed: number,
  played: readonly number[] = [],
): ReadyPuzzle {
  const random = createRandom(seed);
  const finished = pack.puzzles ?? [];
  const unplayed = finished.map((_, index) => index).filter((index) => !played.includes(index));
  if (unplayed.length > 0) {
    const [index] = draw(unplayed, 1, random);
    return { puzzle: createPuzzle(seed, finished[index]), played: [...played, index] };
  }
  const groups = draw(pack.groups, GROUP_COUNT, random).map(({ label, words }) => ({
    label,
    words: draw(words, WORDS_PER_GROUP, random),
  }));
  return { puzzle: createPuzzle(seed, groups), played };
}
