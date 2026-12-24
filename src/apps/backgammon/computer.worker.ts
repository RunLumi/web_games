import type { MoveReply, MoveRequest } from '../../lib/game/use-computer';
import { chooseMove } from './computer';
import { replay, type Rule } from './rules';

self.onmessage = ({ data }: MessageEvent<MoveRequest<Rule>>) => {
  const { id, rule, moves, level, seed } = data;
  // The seed of the game is also the seed of the computer's small errors.
  const reply: MoveReply = { id, move: chooseMove(replay(rule, seed, moves), level, seed) };
  self.postMessage(reply);
};
