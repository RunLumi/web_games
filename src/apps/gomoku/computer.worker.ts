import { chooseMove, type Level } from './computer';
import { replay, type Rule } from './rules';

export type MoveRequest = { id: number; rule: Rule; moves: number[]; level: Level; seed: number };
export type MoveReply = { id: number; move: number };

self.onmessage = ({ data }: MessageEvent<MoveRequest>) => {
  const { id, rule, moves, level, seed } = data;
  const reply: MoveReply = { id, move: chooseMove(replay(rule, moves), level, seed) };
  self.postMessage(reply);
};
