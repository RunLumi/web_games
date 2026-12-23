export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;

export type WordPair = readonly [string, string];
export type SecretRole = 'player' | 'undercover';
/**
 * What the undercover player sees. `similar`: the other word of the pair, without being told the role.
 * `hint`: the role and the other word. `none`: the role and no word.
 */
export const imposterModes = ['similar', 'hint', 'none'] as const;
export type ImposterMode = (typeof imposterModes)[number];
export type Deal = {
  version: 1;
  seed: number;
  playerCount: number;
  undercoverPlayer: number;
  pairIndex: number;
  /** When true the undercover player holds the first word of the pair, otherwise the second. */
  swapWords: boolean;
  imposterMode: ImposterMode;
};
/** `word` is empty only for the undercover player of a `none` round. */
export type PlayerCard = { playerNumber: number; role: SecretRole; word: string };

function randomSource(seed: number) {
  let state = seed >>> 0 || 0x6d2b79f5;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

/**
 * Deals one round. `playedPairs` lists pairs this group has already seen; they are skipped while any
 * other pair is left, so a word that came up before cannot return too soon.
 */
export function createDeal(
  seed: number,
  playerCount: number,
  pairCount: number,
  playedPairs: readonly number[] = [],
  imposterMode: ImposterMode = 'similar',
): Deal {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('Seed must be an unsigned 32-bit integer.');
  }
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS || playerCount > MAX_PLAYERS) {
    throw new RangeError(`Player count must be from ${MIN_PLAYERS} to ${MAX_PLAYERS}.`);
  }
  if (!Number.isInteger(pairCount) || pairCount < 1 || pairCount > 1_000) {
    throw new RangeError('Word pair count is out of range.');
  }
  if (!imposterModes.includes(imposterMode)) throw new RangeError('Unknown imposter mode.');

  const allPairs = Array.from({ length: pairCount }, (_, index) => index);
  const unplayed = allPairs.filter((index) => !playedPairs.includes(index));
  const choices = unplayed.length > 0 ? unplayed : allPairs;
  const random = randomSource(seed);
  return {
    version: 1,
    seed,
    playerCount,
    undercoverPlayer: Math.floor(random() * playerCount),
    pairIndex: choices[Math.floor(random() * choices.length)],
    swapWords: random() < 0.5,
    imposterMode,
  };
}

/** Adds a dealt pair to the played list. Once every pair is used, only the latest stays excluded. */
export function recordPlayedPair(
  playedPairs: readonly number[],
  pairIndex: number,
  pairCount: number,
): readonly number[] {
  const next = playedPairs.includes(pairIndex) ? playedPairs : [...playedPairs, pairIndex];
  return next.length >= pairCount ? [pairIndex] : next;
}

function validatePair(pair: unknown) {
  if (
    !Array.isArray(pair) ||
    pair.length !== 2 ||
    pair.some((word: unknown) => typeof word !== 'string' || !word.trim() || word.length > 48)
  ) {
    throw new RangeError('A word pair needs two distinct words of at most 48 characters.');
  }
  const words = pair as [string, string];
  if (
    words[0].normalize('NFKC').trim().toLowerCase() === words[1].normalize('NFKC').trim().toLowerCase()
  ) {
    throw new RangeError('The two words in a pair must be different.');
  }
  return words;
}

function validateDeal(deal: Deal, wordPairs: readonly WordPair[]) {
  if (
    !deal ||
    deal.version !== 1 ||
    !Number.isInteger(deal.seed) ||
    deal.seed < 0 ||
    deal.seed > 0xffff_ffff
  ) {
    throw new RangeError('Deal data is invalid.');
  }
  if (
    !Number.isInteger(deal.playerCount) ||
    deal.playerCount < MIN_PLAYERS ||
    deal.playerCount > MAX_PLAYERS
  ) {
    throw new RangeError('Deal player count is invalid.');
  }
  if (
    !Number.isInteger(deal.undercoverPlayer) ||
    deal.undercoverPlayer < 0 ||
    deal.undercoverPlayer >= deal.playerCount
  ) {
    throw new RangeError('Deal undercover assignment is invalid.');
  }
  if (typeof deal.swapWords !== 'boolean') {
    throw new RangeError('Deal word order is invalid.');
  }
  if (!imposterModes.includes(deal.imposterMode)) {
    throw new RangeError('Deal imposter mode is invalid.');
  }
  if (
    !Array.isArray(wordPairs) ||
    !Number.isInteger(deal.pairIndex) ||
    deal.pairIndex < 0 ||
    deal.pairIndex >= wordPairs.length
  ) {
    throw new RangeError('Deal word pair is out of range.');
  }
  return validatePair(wordPairs[deal.pairIndex]);
}

export function getPlayerCard(
  deal: Deal,
  playerNumber: number,
  wordPairs: readonly WordPair[],
): PlayerCard {
  const [firstWord, secondWord] = validateDeal(deal, wordPairs);
  if (!Number.isInteger(playerNumber) || playerNumber < 1 || playerNumber > deal.playerCount) {
    throw new RangeError('Player number is out of range.');
  }
  const undercover = playerNumber - 1 === deal.undercoverPlayer;
  const word = undercover === deal.swapWords ? firstWord : secondWord;
  return {
    playerNumber,
    role: undercover ? 'undercover' : 'player',
    word: undercover && deal.imposterMode === 'none' ? '' : word,
  };
}

export function revealDeal(deal: Deal, wordPairs: readonly WordPair[]): PlayerCard[] {
  validateDeal(deal, wordPairs);
  return Array.from({ length: deal.playerCount }, (_, index) =>
    getPlayerCard(deal, index + 1, wordPairs),
  );
}
