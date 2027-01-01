import { boatsIn, cellOf, EXIT_ROW, RED, SIZE, type Boat, type Puzzle } from './rules.ts';

type Board = Pick<Puzzle, 'boats' | 'start' | 'fewest'>;

/** The four kinds of boats, in the order in which a board lists them. */
const shapes = [
  [true, 2],
  [true, 3],
  [false, 2],
  [false, 3],
] as const;

/**
 * A board as text: the fewest moves as two digits, then the first cell of every boat as one
 * sign (0 to z, row by row), with a dot between the four kinds of boats. The red boat comes first.
 */
export function packBoard({ boats, start, fewest }: Board): string {
  const groups = shapes.map(([isAcross, length]) => {
    const cells = boats.flatMap((boat, index) =>
      boat.isAcross === isAcross && boat.length === length ? [[index, cellOf(boat, start[index])]] : [],
    );
    // The red boat stays in front of the others.
    cells.sort(([one, a], [two, b]) => Number(two === RED) - Number(one === RED) || a - b);
    return cells.map(([, cell]) => cell.toString(36)).join('');
  });
  return String(fewest).padStart(2, '0') + groups.join('.');
}

/** Read a board that `packBoard` wrote. */
export function readBoard(text: string): Board {
  const boats: Boat[] = [];
  const start: number[] = [];
  for (const [index, group] of text.slice(2).split('.').entries()) {
    const [isAcross, length] = shapes[index] ?? [];
    if (isAcross === undefined || length === undefined) throw new RangeError('Too many kinds of boats.');
    for (const sign of group) {
      const cell = parseInt(sign, 36);
      const [row, column] = [Math.floor(cell / SIZE), cell % SIZE];
      boats.push({ isAcross, length, line: isAcross ? row : column });
      start.push(isAcross ? column : row);
    }
  }
  const red = boats[RED];
  if (!red?.isAcross || red.length !== 2 || red.line !== EXIT_ROW || !boatsIn(boats, start)) {
    throw new RangeError('This is no board.');
  }
  return { boats, start, fewest: Number(text.slice(0, 2)) };
}
