import { decodeLinkState, encodeLinkState } from '../../lib/game/link-state.ts';
import { validatePuzzle, type Puzzle } from './rules.ts';

const PUZZLE_PREFIX = 'p=';

export function encodePuzzle(puzzle: Puzzle) {
  return encodeLinkState(validatePuzzle(puzzle));
}

export function decodePuzzle(value: string) {
  return validatePuzzle(decodeLinkState(value));
}

export function encodePuzzleFragment(puzzle: Puzzle) {
  return PUZZLE_PREFIX + encodePuzzle(puzzle);
}

export function decodePuzzleFragment(fragment: string): Puzzle | null {
  const value = fragment.startsWith('#') ? fragment.slice(1) : fragment;
  if (!value.startsWith(PUZZLE_PREFIX)) return null;
  return decodePuzzle(value.slice(PUZZLE_PREFIX.length));
}
