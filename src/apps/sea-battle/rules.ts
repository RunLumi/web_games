import { createRandom } from '../../lib/game/random.ts';
import { otherSide, type Side } from '../../lib/game/turns.ts';

/** The order is part of every challenge link already sent: only ever add to the end. */
export const rules = ['classic', 'again', 'salvo', 'small'] as const;
export type Rule = (typeof rules)[number];

type RuleSet = {
  size: number;
  /** Ship lengths, longest first. */
  ships: readonly number[];
  /** False when ships need open water on all sides, corners included. */
  canTouch: boolean;
  /** `again`: a hit gives another shot. `salvo`: one shot for each own ship afloat. */
  shots: 'one' | 'again' | 'salvo';
};

export const ruleSets: Readonly<Record<Rule, RuleSet>> = {
  classic: { size: 10, ships: [5, 4, 3, 3, 2], canTouch: true, shots: 'one' },
  again: { size: 10, ships: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1], canTouch: false, shots: 'again' },
  salvo: { size: 10, ships: [5, 4, 3, 3, 2], canTouch: true, shots: 'salvo' },
  small: { size: 8, ships: [4, 3, 3, 2], canTouch: true, shots: 'again' },
};

/** The squares of a ship in order. Squares are numbered row by row from the top left. */
export type Ship = readonly number[];
/** One ship for each length in the rule set, in the same order. */
export type Fleet = readonly Ship[];

/** What a shooter knows about a square. `clear` cannot hold a ship, so it takes no shot. */
export type Mark = 'unknown' | 'miss' | 'hit' | 'sunk' | 'clear';

/** Everything one side may know about the other fleet, and nothing more. */
export type SeaView = {
  rule: Rule;
  marks: readonly Mark[];
  /** Lengths of the ships still afloat. */
  afloat: readonly number[];
};

export type GameState = {
  rule: Rule;
  /** The fleets of side 1 and side 2. */
  fleets: readonly [Fleet, Fleet];
  /** The squares each side has shot at, in order. */
  shots: readonly [readonly number[], readonly number[]];
  turn: Side;
  /** Shots left in this turn. */
  left: number;
  winner: Side | null;
};

export type ShotResult = { cell: number; result: 'miss' | 'hit' | 'sunk'; length: number | null };

const cellCount = (rule: Rule): number => ruleSets[rule].size ** 2;

/** The squares of a ship that starts here, or null when it would leave the board. */
export function shipAt(rule: Rule, start: number, length: number, isDown: boolean): Ship | null {
  const { size } = ruleSets[rule];
  const [row, column] = [Math.floor(start / size), start % size];
  if (start < 0 || start >= size * size || (isDown ? row : column) + length > size) return null;
  return Array.from({ length }, (_, index) => start + index * (isDown ? size : 1));
}

/** The squares around these, corners included, without the squares themselves. */
export function squaresAround(rule: Rule, cells: Ship): number[] {
  const { size } = ruleSets[rule];
  const around = new Set<number>();
  for (const cell of cells) {
    const [row, column] = [Math.floor(cell / size), cell % size];
    for (let y = Math.max(0, row - 1); y <= Math.min(size - 1, row + 1); y++) {
      for (let x = Math.max(0, column - 1); x <= Math.min(size - 1, column + 1); x++) {
        around.add(y * size + x);
      }
    }
  }
  return [...around].filter((cell) => !cells.includes(cell));
}

/** Whether this ship can lie among the others. */
export function fits(rule: Rule, ship: Ship, others: Fleet): boolean {
  const taken = new Set(others.flat());
  if (ship.some((cell) => taken.has(cell))) return false;
  return ruleSets[rule].canTouch || !squaresAround(rule, ship).some((cell) => taken.has(cell));
}

/** Every place on the board for a ship of this length. */
export function placesFor(rule: Rule, length: number): Ship[] {
  const cells = Array.from({ length: cellCount(rule) }, (_, cell) => cell);
  // A ship of one square lies the same way in both directions.
  return (length === 1 ? [false] : [false, true]).flatMap((isDown) =>
    cells.flatMap((cell) => {
      const ship = shipAt(rule, cell, length, isDown);
      return ship ? [ship] : [];
    }),
  );
}

export function isLegalFleet(rule: Rule, fleet: Fleet): boolean {
  const { ships } = ruleSets[rule];
  return (
    fleet.length === ships.length &&
    fleet.every((ship, index) => {
      const places = [false, true].map((isDown) => shipAt(rule, ship[0], ships[index], isDown));
      return (
        places.some((place) => place?.join() === ship.join()) &&
        fits(
          rule,
          ship,
          fleet.filter((_, other) => other !== index),
        )
      );
    })
  );
}

/** A legal fleet. The same seed always gives the same one, so a link can carry only the seed. */
export function randomFleet(rule: Rule, seed: number): Fleet {
  const random = createRandom(seed);
  for (;;) {
    let fleet: Fleet | null = [];
    for (const length of ruleSets[rule].ships) {
      const placed: Fleet = fleet;
      const places = placesFor(rule, length).filter((ship) => fits(rule, ship, placed));
      if (!places.length) {
        fleet = null;
        break;
      }
      fleet = [...fleet, places[Math.floor(random() * places.length)]];
    }
    // Rarely the last ships find no room; the next try goes on with the same random numbers.
    if (fleet) return fleet;
  }
}

export const isSunk = (ship: Ship, shots: readonly number[]): boolean =>
  ship.every((cell) => shots.includes(cell));

const countAfloat = (fleet: Fleet, shots: readonly number[]): number =>
  fleet.filter((ship) => !isSunk(ship, shots)).length;

function viewOf(rule: Rule, fleet: Fleet, shots: readonly number[]): SeaView {
  const marks = Array.from({ length: cellCount(rule) }, (): Mark => 'unknown');
  for (const cell of shots) marks[cell] = 'miss';
  for (const ship of fleet) {
    const sunk = isSunk(ship, shots);
    for (const cell of ship) if (shots.includes(cell)) marks[cell] = sunk ? 'sunk' : 'hit';
    if (!sunk || ruleSets[rule].canTouch) continue;
    for (const cell of squaresAround(rule, ship)) if (marks[cell] === 'unknown') marks[cell] = 'clear';
  }
  const afloat = fleet.filter((ship) => !isSunk(ship, shots)).map((ship) => ship.length);
  return { rule, marks, afloat };
}

/** What this side knows about the other side's sea. */
export const seaView = (game: GameState, side: Side): SeaView =>
  viewOf(game.rule, game.fleets[otherSide(side) - 1], game.shots[side - 1]);

export const openSquares = ({ marks }: SeaView): number[] =>
  marks.flatMap((mark, cell) => (mark === 'unknown' ? [cell] : []));

function shotsPerTurn(game: Omit<GameState, 'left'>): number {
  if (ruleSets[game.rule].shots !== 'salvo') return 1;
  const afloat = countAfloat(game.fleets[game.turn - 1], game.shots[otherSide(game.turn) - 1]);
  const open = openSquares(seaView({ ...game, left: 0 }, game.turn)).length;
  return Math.min(afloat, open);
}

export function createGame(rule: Rule, fleets: readonly [Fleet, Fleet], turn: Side = 1): GameState {
  if (!fleets.every((fleet) => isLegalFleet(rule, fleet))) throw new RangeError('Illegal fleet.');
  const game = { rule, fleets, shots: [[], []] as const, turn, winner: null };
  return { ...game, left: shotsPerTurn(game) };
}

/** What a shot did. `shots` ends with that shot. */
function resultOf(fleet: Fleet, shots: readonly number[]): ShotResult {
  const cell = shots[shots.length - 1];
  const ship = fleet.find((cells) => cells.includes(cell));
  if (!ship) return { cell, result: 'miss', length: null };
  // The length of a ship is told only once it is sunk.
  return isSunk(ship, shots)
    ? { cell, result: 'sunk', length: ship.length }
    : { cell, result: 'hit', length: null };
}

/** The latest shot of this side, or null before its first one. */
export function lastShot(game: GameState, side: Side): ShotResult | null {
  const shots = game.shots[side - 1];
  return shots.length ? resultOf(game.fleets[otherSide(side) - 1], shots) : null;
}

/** Fire one shot for the side to move. */
export function fire(game: GameState, cell: number): GameState {
  if (game.winner) throw new RangeError('The game is over.');
  const { rule, fleets, turn } = game;
  if (seaView(game, turn).marks[cell] !== 'unknown') throw new RangeError('This square is not open.');
  const other = otherSide(turn);
  const mine = [...game.shots[turn - 1], cell];
  const shots = turn === 1 ? ([mine, game.shots[1]] as const) : ([game.shots[0], mine] as const);
  const target = fleets[other - 1];
  if (!countAfloat(target, mine)) return { ...game, shots, left: 0, winner: turn };

  const isHit = resultOf(target, mine).result !== 'miss';
  const left = ruleSets[rule].shots === 'again' && isHit ? 1 : game.left - 1;
  if (left > 0) return { ...game, shots, left };
  const next = { ...game, shots, turn: other };
  return { ...next, left: shotsPerTurn(next) };
}

/** Turn a ship by a quarter, to the legal place nearest to where it lies. Null when there is none. */
export function turnShip(rule: Rule, fleet: Fleet, index: number, around: number): Fleet | null {
  const ship = fleet[index];
  if (ship.length < 2) return null;
  const { size } = ruleSets[rule];
  const isDown = ship[1] - ship[0] === size;
  const grip = Math.max(0, ship.indexOf(around));
  const others = fleet.filter((_, other) => other !== index);
  const place = (cell: number) => [Math.floor(cell / size), cell % size] as const;
  const [row, column] = place(ship[grip]);
  const distance = (turned: Ship) => {
    const [y, x] = place(turned[grip]);
    return (y - row) ** 2 + (x - column) ** 2;
  };
  const best = placesFor(rule, ship.length)
    .filter((turned) => (turned[1] - turned[0] === size) !== isDown && fits(rule, turned, others))
    .sort((a, b) => distance(a) - distance(b))[0];
  return best ? fleet.with(index, best) : null;
}

/** Move a ship by whole squares. Null when it would leave the board or lie wrongly. */
export function moveShip(
  rule: Rule,
  fleet: Fleet,
  index: number,
  down: number,
  right: number,
): Fleet | null {
  const { size } = ruleSets[rule];
  const ship = fleet[index];
  const column = (ship[0] % size) + right;
  const row = Math.floor(ship[0] / size) + down;
  if (row < 0 || column < 0 || row >= size || column >= size) return null;
  const isDown = ship.length > 1 && ship[1] - ship[0] === size;
  const moved = shipAt(rule, row * size + column, ship.length, isDown);
  const others = fleet.filter((_, other) => other !== index);
  return moved && fits(rule, moved, others) ? fleet.with(index, moved) : null;
}

type Sightings = {
  misses: readonly number[];
  /** Hits on ships that are not sunk yet. */
  hits: readonly number[];
  /** The squares of each sunk ship. */
  sunk: Fleet;
};

/** Build a view from marks on someone else's paper. Throws when they cannot belong to this game. */
export function viewFrom(rule: Rule, { misses, hits, sunk }: Sightings): SeaView {
  const { ships, canTouch } = ruleSets[rule];
  const marks = Array.from({ length: cellCount(rule) }, (): Mark => 'unknown');
  const set = (cells: readonly number[], mark: Mark) => {
    for (const cell of cells) {
      if (!(cell in marks)) throw new RangeError('A square is not on this board.');
      if (marks[cell] !== 'unknown') throw new RangeError('A square has two marks.');
      marks[cell] = mark;
    }
  };
  set(misses, 'miss');
  set(hits, 'hit');
  let afloat = [...ships];
  for (const cells of sunk) {
    const ship = [...cells].sort((a, b) => a - b);
    const lies = [false, true].some(
      (isDown) => shipAt(rule, ship[0], ship.length, isDown)?.join() === ship.join(),
    );
    const index = afloat.indexOf(ship.length);
    if (!lies || index < 0) throw new RangeError('A sunk ship does not belong to this fleet.');
    afloat = afloat.toSpliced(index, 1);
    set(ship, 'sunk');
  }
  if (!canTouch) {
    for (const cell of sunk.flatMap((ship) => squaresAround(rule, ship))) {
      if (marks[cell] === 'hit') throw new RangeError('Ships cannot touch in these rules.');
      if (marks[cell] === 'unknown') marks[cell] = 'clear';
    }
  }
  return { rule, marks, afloat };
}
