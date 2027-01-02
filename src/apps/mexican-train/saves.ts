import { emptyRecord, parseRecord, type TurnRecord } from '../../lib/game/turn-record.ts';
import { levels, type Level } from '../../lib/game/turns.ts';
import {
  dealRound,
  engineOf,
  lengths,
  MAX_PLAYERS,
  MIN_PLAYERS,
  play,
  roundsIn,
  sets,
  type Length,
  type Round,
  type SetSize,
} from './rules.ts';

export const STORAGE_KEY = 'lumi.webgames.mexican-train.v1';

export const modes = ['computer', 'onePhone'] as const;
export type Mode = (typeof modes)[number];
/** Saved under the shared record: its "rule" is the size of the set. */
export type SetKey = '9' | '12';
const setKeys: readonly SetKey[] = ['9', '12'];

export type Settings = TurnRecord<SetKey> & {
  length: Length;
  /** How many others sit at the table: computers, or friends on one phone. */
  others: number;
  /** Draw numbers on the tiles instead of pips. */
  showNumbers: boolean;
};

export const emptySettings = (): Settings => ({
  ...emptyRecord<SetKey>('12'),
  length: 'short',
  others: 3,
  showNumbers: false,
});

/** Read untrusted storage. Anything damaged falls back to the usual choice. */
export function parseSettings(saved: string | null): Settings {
  const record = parseRecord(saved, setKeys, '12');
  const settings: Settings = { ...emptySettings(), ...record };
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<Settings> | null;
    if (value && lengths.includes(value.length as Length)) settings.length = value.length as Length;
    if (value && [1, 2, 3].includes(value.others as number)) settings.others = value.others as number;
    if (value && typeof value.showNumbers === 'boolean') settings.showNumbers = value.showNumbers;
  } catch {
    // Damaged storage is treated as empty.
  }
  return settings;
}

/** A game in progress. The tiles are not saved: the seed and the moves make them again. */
export type Saved = {
  mode: Mode;
  set: SetSize;
  length: Length;
  players: number;
  level: Level;
  seed: number;
  /** The pips each player was left with in each finished round. */
  scores: readonly (readonly number[])[];
  /** The moves of the round being played. */
  moves: readonly number[];
};

export const GAME_KEY = 'lumi.webgames.mexican-train.game.v1';

export const roundSeed = (seed: number, round: number) => (seed + Math.imul(round, 0x9e3779b1)) >>> 0;

/** The deal of one round of a game. The lead passes round the table. */
export const dealOf = (game: Pick<Saved, 'set' | 'players' | 'seed'>, round: number): Round =>
  dealRound(
    game.set,
    game.players,
    engineOf(game.set, round),
    roundSeed(game.seed, round),
    round % game.players,
  );

const isWithin = (value: unknown, low: number, high: number) =>
  Number.isInteger(value) && (value as number) >= low && (value as number) <= high;

/** Read an untrusted saved game. Moves that the rules do not allow make it nothing. */
export function resume(saved: string | null): (Saved & { round: Round }) | null {
  try {
    const value = JSON.parse(saved ?? 'null') as Partial<Saved> | null;
    if (!value || typeof value !== 'object') return null;
    const { mode, set, length, players, level, seed, scores, moves } = value;
    if (
      !modes.includes(mode as Mode) ||
      !sets.includes(set as SetSize) ||
      !lengths.includes(length as Length) ||
      !isWithin(players, MIN_PLAYERS, MAX_PLAYERS) ||
      !levels.includes(level as Level) ||
      !isWithin(seed, 0, 0xffff_ffff) ||
      !Array.isArray(scores) ||
      scores.length >= roundsIn(set as SetSize, length as Length) ||
      !scores.every(
        (row) =>
          Array.isArray(row) && row.length === players && row.every((pips) => isWithin(pips, 0, 2000)),
      ) ||
      !Array.isArray(moves) ||
      moves.length > 400
    ) {
      return null;
    }
    const game = value as Saved;
    let round = dealOf(game, game.scores.length);
    for (const move of game.moves) round = play(round, move);
    return { ...game, round };
  } catch {
    return null;
  }
}
