import { createRandom } from '../../lib/game/random.ts';
import type { Level } from '../../lib/game/turns.ts';
import { openSquares, placesFor, ruleSets, squaresAround, type SeaView } from './rules.ts';

/** Squares that share a side with this one. */
function neighbors(size: number, cell: number): number[] {
  const column = cell % size;
  return [
    ...(cell >= size ? [cell - size] : []),
    ...(cell < size * (size - 1) ? [cell + size] : []),
    ...(column > 0 ? [cell - 1] : []),
    ...(column < size - 1 ? [cell + 1] : []),
  ];
}

/** Each hit already covered makes a place this much more likely than one with a hit less. */
const HIT_WEIGHT = 40;

/**
 * How many ways the ships afloat can cover each open square, given everything seen so far. While a
 * ship is hit but not sunk, only places through a hit count.
 */
export function chances(view: SeaView): number[] {
  const { rule, marks, afloat } = view;
  const { canTouch } = ruleSets[rule];
  const isHunting = !marks.includes('hit');
  const totals = marks.map(() => 0);
  for (const length of new Set(afloat)) {
    const count = afloat.filter((other) => other === length).length;
    for (const ship of placesFor(rule, length)) {
      if (ship.some((cell) => marks[cell] !== 'unknown' && marks[cell] !== 'hit')) continue;
      const hits = ship.filter((cell) => marks[cell] === 'hit').length;
      // A place made only of hits would be a sunk ship.
      if (hits === length || (!isHunting && !hits)) continue;
      if (!canTouch && squaresAround(rule, ship).some((cell) => marks[cell] === 'hit')) continue;
      const weight = count * HIT_WEIGHT ** Math.max(0, hits - 1);
      for (const cell of ship) if (marks[cell] === 'unknown') totals[cell] += weight;
    }
  }
  return totals;
}

const pick = (cells: readonly number[], random: () => number): number =>
  cells[Math.floor(random() * cells.length)];

function likeliest(view: SeaView, open: readonly number[]): number[] {
  const totals = chances(view);
  const most = Math.max(...open.map((cell) => totals[cell]));
  return open.filter((cell) => totals[cell] === most);
}

/** Open squares next to a hit, in line with a second hit where there is one. */
function besideHits({ rule, marks }: SeaView, inLine: boolean): number[] {
  const { size } = ruleSets[rule];
  const beside = marks.flatMap((mark, cell) =>
    mark === 'hit' ? neighbors(size, cell).filter((next) => marks[next] === 'unknown') : [],
  );
  if (!inLine) return beside;
  const lined = beside.filter((cell) =>
    neighbors(size, cell).some((next) => {
      const beyond = 2 * next - cell;
      return marks[next] === 'hit' && neighbors(size, next).includes(beyond) && marks[beyond] === 'hit';
    }),
  );
  return lined.length ? lined : beside;
}

/**
 * Choose a square to shoot at. It gets only what a player in its place can see, never the fleet.
 * Easy often forgets a ship it has hit. Medium finishes ships but searches at random. Hard always
 * takes the square that the most possible ships would cover.
 */
export function chooseShot(view: SeaView, level: Level, seed: number): number {
  const open = openSquares(view);
  if (!open.length) throw new RangeError('No square is open.');
  const shotsSoFar = view.marks.length - open.length;
  const random = createRandom((seed + Math.imul(shotsSoFar + 1, 0x9e37_79b1)) >>> 0);
  if (level === 'hard') return pick(likeliest(view, open), random);
  const beside = besideHits(view, level === 'medium');
  if (beside.length && (level === 'medium' || random() < 0.4)) return pick(beside, random);
  return pick(open, random);
}
