import type { MoveReply, MoveRequest } from '../../lib/game/use-computer';
import { chooseMove } from './computer';
import { replay, type Rule } from './match';

self.onmessage = ({ data }: MessageEvent<MoveRequest<Rule>>) => {
  const { id, rule, moves, level, seed } = data;
  const reply: MoveReply = { id, move: chooseMove(replay(rule, moves), level, seed) };
  self.postMessage(reply);
};
