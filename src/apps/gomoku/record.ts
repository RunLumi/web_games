import { parseRecord as parseTurnRecord } from '../../lib/game/turn-record.ts';
import { rules, type Rule } from './rules.ts';

export { emptyRecord, recordResult } from '../../lib/game/turn-record.ts';

export const storageKey = 'lumi.webgames.gomoku.v1';

export const parseRecord = (saved: string | null, defaultRule: Rule) =>
  parseTurnRecord(saved, rules, defaultRule);
