import { isDouble, openEnds, type End, type Placed, type Table } from './rules.ts';

/**
 * Where the tiles lie, in units of a quarter of a tile's length. The line runs left and right from
 * the first tile and the spinner's arms run up and down; each turns when it reaches the edge or
 * another tile. Tiles are laid in the order they were played, so none ever moves.
 */
export type Box = { x: number; y: number; w: number; h: number };
export type Half = { x: number; y: number; value: number };
export type Laid = { tile: number; box: Box; halves: readonly [Half, Half] };
export type Spot = { end: End; value: number; box: Box };
export type Layout = { laid: Laid[]; spots: Spot[]; bounds: Box };

/** A line turns here. Long rounds may pass it when there is no room to turn. */
const REACH_X = 13;
const REACH_Y = 15;

type Way = readonly [number, number];
/** The free end of an arm: the middle of its last face, and where it was heading. */
type Cursor = { x: number; y: number; way: Way; across: number; last: Box };

const clockwise = ([x, y]: Way): Way => [0 - y, x];
const counter = ([x, y]: Way): Way => [y, 0 - x];

const boxAround = (x: number, y: number, way: Way, length: number, across: number): Box => {
  const w = way[0] ? length : across;
  const h = way[0] ? across : length;
  return { x: x - w / 2, y: y - h / 2, w, h };
};

const overlap = (from: number, size: number, other: number, otherSize: number) =>
  Math.min(from + size, other + otherSize) - Math.max(from, other);

/** Tiles may not cover one another, nor lie side by side unless one follows the other. */
const clashes = (box: Box, other: Box, follows: boolean) => {
  const across = overlap(box.x, box.w, other.x, other.w);
  const down = overlap(box.y, box.h, other.y, other.h);
  if (across > 0 && down > 0) return true;
  return !follows && ((across === 0 && down > 0) || (down === 0 && across > 0));
};

const fits = (box: Box) =>
  box.x >= -REACH_X && box.x + box.w <= REACH_X && box.y >= -REACH_Y && box.y + box.h <= REACH_Y;

type Option = {
  x: number;
  y: number;
  way: Way;
  box: Box;
  length: number;
  across: number;
};

/**
 * Where the next tile of an arm could go: straight on, round a corner from the side of the last
 * half tile, or round a corner that lies beyond its end.
 */
function optionsFor(cursor: Cursor, double: boolean): Option[] {
  const length = double ? 2 : 4;
  const across = double ? 4 : 2;
  const ways: Way[] = [cursor.way, clockwise(cursor.way), counter(cursor.way)];
  const from = (way: Way, back: number, side: number): Option => {
    const x = cursor.x - cursor.way[0] * back + way[0] * side;
    const y = cursor.y - cursor.way[1] * back + way[1] * side;
    const box = boxAround(x + (way[0] * length) / 2, y + (way[1] * length) / 2, way, length, across);
    return { x, y, way, box, length, across };
  };
  return [
    from(ways[0], 0, 0),
    from(ways[1], 1, cursor.across / 2),
    from(ways[2], 1, cursor.across / 2),
    from(ways[1], -1, -1),
    from(ways[2], -1, -1),
  ];
}

const cursorAfter = ({ x, y, way, box, length, across }: Option): Cursor => ({
  x: x + way[0] * length,
  y: y + way[1] * length,
  way,
  across,
  last: box,
});

/** How many more tiles an arm could still take from here, looking a few ahead. */
function room(cursor: Cursor, taken: readonly Box[], depth: number): number {
  if (!depth) return 0;
  let most = 0;
  for (const option of optionsFor(cursor, false)) {
    if (!isFree(option.box, cursor.last, taken) || !fits(option.box)) continue;
    const here = 1 + room(cursorAfter(option), [...taken, option.box], depth - 1);
    if (here > most) most = here;
    if (most === depth) break;
  }
  return most;
}

const isFree = (box: Box, last: Box, taken: readonly Box[]) =>
  taken.every((other) => !clashes(box, other, other === last));

/** How far ahead a turn is judged, so that a line does not run into a dead end. */
const AHEAD = 3;

/**
 * When a line is hemmed in on every side, the next tile is set down a little further on, at the
 * nearest clear place. It is rare, and the ends are still marked.
 */
function beyond(cursor: Cursor, double: boolean, taken: readonly Box[]): Option | undefined {
  for (let gap = 2; gap <= 24; gap += 2) {
    for (const way of [cursor.way, clockwise(cursor.way), counter(cursor.way)]) {
      const x = cursor.x + way[0] * gap;
      const y = cursor.y + way[1] * gap;
      const option = optionsFor({ ...cursor, x, y, way }, double)[0];
      if (isFree(option.box, cursor.last, taken)) return option;
    }
  }
  return undefined;
}

/** The next tile of an arm: straight on while there is room, round a corner when there is not. */
function turnFor(cursor: Cursor, double: boolean, taken: readonly Box[]): Option {
  const options = optionsFor(cursor, double);
  const free = options.filter(({ box }) => isFree(box, cursor.last, taken));
  const inside = free.filter(({ box }) => fits(box));
  for (const choices of [inside, free]) {
    let choice: Option | undefined;
    let most = -1;
    for (const option of choices) {
      const here = room(cursorAfter(option), [...taken, option.box], AHEAD);
      if (here > most) {
        most = here;
        choice = option;
      }
      if (here === AHEAD) break;
    }
    if (choice && most > 0) return choice;
  }
  return inside[0] ?? free[0] ?? beyond(cursor, double, taken) ?? options[0];
}

type Step = { item: Placed; arm: End | 'root' };

const steps = ({ main, root, up, down }: Table): Step[] =>
  [
    ...main.map((item, index) => ({
      item,
      arm: (index === root ? 'root' : index < root ? 'left' : 'right') as Step['arm'],
    })),
    ...up.map((item) => ({ item, arm: 'up' as const })),
    ...down.map((item) => ({ item, arm: 'down' as const })),
  ].sort((a, b) => a.item.at - b.item.at);

export function layOut(table: Table): Layout {
  const laid: Laid[] = [];
  const taken: Box[] = [];
  const cursors: Partial<Record<End, Cursor>> = {};
  const spinner = table.spinner >= 0 ? table.main[table.spinner].tile : -1;

  const openSpinner = (box: Box, way: Way) => {
    const x = box.x + box.w / 2;
    const y = box.y + box.h / 2;
    // On a level part of the line the arms stand above and below, on a turned part to the sides.
    const arms: readonly (readonly [End, Way])[] = way[0]
      ? [
          ['up', [0, -1]],
          ['down', [0, 1]],
        ]
      : [
          ['up', [-1, 0]],
          ['down', [1, 0]],
        ];
    for (const [end, out] of arms) {
      cursors[end] = { x: x + out[0] * 2, y: y + out[1] * 2, way: out, across: 2, last: box };
    }
  };

  for (const { item, arm } of steps(table)) {
    const double = isDouble(item.tile);
    let box: Box;
    let way: Way;
    let from: { x: number; y: number };
    if (arm === 'root') {
      way = [1, 0];
      const length = double ? 2 : 4;
      box = boxAround(0, 0, way, length, double ? 4 : 2);
      from = { x: -length / 2, y: 0 };
      cursors.right = { x: length / 2, y: 0, way, across: double ? 4 : 2, last: box };
      cursors.left = { x: -length / 2, y: 0, way: [-1, 0], across: double ? 4 : 2, last: box };
    } else {
      const next = turnFor(cursors[arm]!, double, taken);
      ({ box, way } = next);
      from = { x: next.x, y: next.y };
      cursors[arm] = cursorAfter(next);
    }
    // Along the line the first half is the one nearer to where the arm began.
    const [near, far] = arm === 'left' ? [item.b, item.a] : [item.a, item.b];
    const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    const halves: [Half, Half] = double
      ? [
          { x: middle.x - way[1], y: middle.y - way[0], value: near },
          { x: middle.x + way[1], y: middle.y + way[0], value: far },
        ]
      : [
          { x: from.x + way[0], y: from.y + way[1], value: near },
          { x: from.x + way[0] * 3, y: from.y + way[1] * 3, value: far },
        ];
    laid.push({ tile: item.tile, box, halves });
    taken.push(box);
    if (item.tile === spinner) openSpinner(box, way);
  }

  const spots = openEnds(table).map(({ end, value }) => {
    const cursor = cursors[end]!;
    const next = turnFor(cursor, false, taken);
    return {
      end,
      value,
      box: { x: next.x + next.way[0] - 1, y: next.y + next.way[1] - 1, w: 2, h: 2 },
    };
  });

  const boxes = [...taken, ...spots.map(({ box }) => box)];
  const x = Math.min(0, ...boxes.map((box) => box.x));
  const y = Math.min(0, ...boxes.map((box) => box.y));
  return {
    laid,
    spots,
    bounds: {
      x,
      y,
      w: Math.max(0, ...boxes.map((box) => box.x + box.w)) - x,
      h: Math.max(0, ...boxes.map((box) => box.y + box.h)) - y,
    },
  };
}

export type Side = 'left' | 'right' | 'top' | 'bottom';

const directions: readonly (readonly [Side, number, number])[] = [
  ['left', -1, 0],
  ['right', 1, 0],
  ['top', 0, -1],
  ['bottom', 0, 1],
];

/**
 * What to call these places: by where they lie on the screen from one another, no two alike. The
 * line turns, so the place at its "left" end may well be drawn on the right.
 */
export function sidesOf(spots: readonly Spot[]): Partial<Record<End, Side>> {
  const middles = spots.map(({ box }) => [box.x + box.w / 2, box.y + box.h / 2]);
  const centre = [0, 1].map(
    (axis) => middles.reduce((sum, middle) => sum + middle[axis], 0) / (spots.length || 1),
  );
  let best: Side[] = [];
  let highest = -Infinity;
  const search = (taken: Side[], total: number) => {
    if (taken.length === spots.length) {
      if (total > highest) {
        highest = total;
        best = taken;
      }
      return;
    }
    const dx = middles[taken.length][0] - centre[0];
    const dy = middles[taken.length][1] - centre[1];
    const far = Math.hypot(dx, dy) || 1;
    for (const [side, x, y] of directions) {
      if (!taken.includes(side)) search([...taken, side], total + (dx * x + dy * y) / far);
    }
  };
  search([], 0);
  return Object.fromEntries(spots.map(({ end }, index) => [end, best[index]]));
}
