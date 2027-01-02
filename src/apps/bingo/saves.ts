import { deckFragment, readDeck } from './link.ts';
import { isCode, isId, itemsOf, kinds, MAX_WORDS, type Deck, type Kind } from './rules.ts';

/** The caller's own round. */
export const STORAGE_KEY = 'lumi.webgames.bingo.v1';
/** The cards of games that others call, so that a reload keeps the card. */
export const CARDS_KEY = `${STORAGE_KEY}.cards`;

const KEPT_CARDS = 5;
const MAX_SQUARES = 27;

export type Own = {
  code: string;
  marks: number[];
  /** A square was marked once, so this phone offers no other card for this game. */
  used?: boolean;
};

/** The round of one kind of card while another kind is on the table. */
export type Round = { id: number; seed: number; count: number; marks: number[] };

export type Table = {
  deck: Deck;
  /** Fixes the order of the calls. It never leaves this device. */
  seed: number;
  /** How many have been called. */
  count: number;
  card: Own;
  /** The last own list, kept while numbers are played. */
  words: string[];
  title: string;
  /** Kept, so that a change of kind and back leaves the calls and the sent cards as they were. */
  kept: Partial<Record<Kind, Round>>;
};

export type KeptCard = Own & { key: string };

export const cardKey = ({ kind, id }: Deck) => `${kind}:${id}`;

const isMarks = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length <= MAX_SQUARES &&
  value.every((at) => Number.isInteger(at) && at >= 0 && at < MAX_SQUARES) &&
  new Set(value).size === value.length;

const readOwn = (value: unknown): Own | null => {
  const { code, marks, used } = (value ?? {}) as Record<string, unknown>;
  if (!isCode(code) || !isMarks(marks)) return null;
  return used === true ? { code, marks, used } : { code, marks };
};

const isCount = (value: unknown, most: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most;

const mostCalls = { '75': 75, '90': 90, words: MAX_WORDS };

function readRounds(value: unknown): Table['kept'] {
  const rounds: Table['kept'] = {};
  for (const kind of kinds) {
    const { id, seed, count, marks } = ((value as Record<string, unknown> | null)?.[kind] ??
      {}) as Record<string, unknown>;
    if (isId(id) && isId(seed) && isCount(count, mostCalls[kind]) && isMarks(marks)) {
      rounds[kind] = { id, seed, count, marks };
    }
  }
  return rounds;
}

export const packTable = ({ deck, seed, count, card, words, title, kept }: Table): string =>
  JSON.stringify({ deck: deckFragment(deck), seed, count, card, words, title, kept });

/** Stored data can be old, damaged or changed by hand. Null when it is not one whole table. */
export function unpackTable(text: string | null): Table | null {
  if (!text) return null;
  try {
    const data = JSON.parse(text) as Record<string, unknown>;
    const deck = readDeck(String(data.deck));
    const card = readOwn(data.card);
    const { seed, count, words, title } = data;
    if (!deck || !card || !isId(seed)) return null;
    if (!isCount(count, itemsOf(deck).length)) return null;
    const isList =
      Array.isArray(words) && words.length <= 100 && words.every((word) => typeof word === 'string');
    return {
      deck,
      seed,
      count,
      card,
      words: isList ? (words as string[]) : [],
      title: typeof title === 'string' ? title.slice(0, 100) : '',
      kept: readRounds(data.kept),
    };
  } catch {
    return null;
  }
}

export function readCards(text: string | null): KeptCard[] {
  try {
    const list: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.slice(0, KEPT_CARDS).flatMap((entry) => {
      const own = readOwn(entry);
      const key = (entry as { key?: unknown })?.key;
      return own && typeof key === 'string' && key.length <= 32 ? [{ key, ...own }] : [];
    });
  } catch {
    return [];
  }
}

/** The newest first, each set once. */
export const keepCard = (cards: readonly KeptCard[], card: KeptCard): KeptCard[] =>
  [card, ...cards.filter(({ key }) => key !== card.key)].slice(0, KEPT_CARDS);
