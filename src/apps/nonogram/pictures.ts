import { smallPictures } from './small-pictures.ts';

/**
 * Pictures drawn from shapes, so there is always a new one. Only + - * / and comparisons are used:
 * they give the same result in every browser, and a link must open the same picture everywhere.
 */
export type Random = () => number;
/** 0 is empty; the others are the glazes a finished picture is shown in. */
export type Colour = 0 | 1 | 2 | 3 | 4 | 5;
type Inside = (x: number, y: number) => boolean;
type Layer = readonly [colour: Colour, inside: Inside];
type Point = readonly [x: number, y: number];
type Drawing = (random: Random) => readonly Layer[];

const [NONE, TEAL, CORAL, GOLD, LEAF, PLUM] = [0, 1, 2, 3, 4, 5] as const;

const oval =
  (cx: number, cy: number, rx: number, ry = rx): Inside =>
  (x, y) => {
    const [across, down] = [(x - cx) / rx, (y - cy) / ry];
    return across * across + down * down <= 1;
  };
const box =
  (left: number, top: number, right: number, bottom: number): Inside =>
  (x, y) =>
    x >= left && x <= right && y >= top && y <= bottom;
const shape =
  (...points: readonly Point[]): Inside =>
  (x, y) => {
    let isInside = false;
    points.forEach(([ax, ay], at) => {
      const [bx, by] = points[(at + 1) % points.length];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isInside = !isInside;
    });
    return isInside;
  };
const stroke =
  (ax: number, ay: number, bx: number, by: number, width: number): Inside =>
  (x, y) => {
    const [dx, dy] = [bx - ax, by - ay];
    const along = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const [offX, offY] = [x - ax - along * dx, y - ay - along * dy];
    return offX * offX + offY * offY <= (width * width) / 4;
  };
const both =
  (one: Inside, other: Inside): Inside =>
  (x, y) =>
    one(x, y) && other(x, y);
const twice =
  (inside: Inside): Inside =>
  (x, y) =>
    inside(x, y) || inside(1 - x, y);

const between = (random: Random, low: number, high: number) => low + random() * (high - low);
const chance = (random: Random, share: number) => random() < share;
const some = <Value>(random: Random, values: readonly Value[]): Value =>
  values[Math.floor(random() * values.length)];

const ground = (random: Random): readonly Layer[] =>
  chance(random, 0.6) ? [[LEAF, box(0, between(random, 0.88, 0.93), 1, 1)]] : [];
const sun = (random: Random): readonly Layer[] =>
  chance(random, 0.6) ? [[GOLD, oval(0.1, 0.1, between(random, 0.12, 0.2))]] : [];

const drawings: readonly Drawing[] = [
  // Cat
  (r) => {
    const [wide, coat] = [between(r, 0.36, 0.44), some(r, [TEAL, CORAL, PLUM])];
    const ear = between(r, 0.02, 0.12);
    return [
      [coat, twice(shape([0.5 - wide, 0.5], [0.5 - wide + 0.02, ear], [0.45, 0.32]))],
      [coat, oval(0.5, 0.6, wide, between(r, 0.32, 0.38))],
      [NONE, twice(oval(0.33, 0.55, 0.06, between(r, 0.06, 0.09)))],
      [NONE, box(0.45, 0.68, 0.55, 0.74)],
      [NONE, twice(stroke(0.36, 0.83, 0.48, 0.8, 0.06))],
    ];
  },
  // House
  (r) => {
    const [left, eaves] = [between(r, 0.1, 0.2), between(r, 0.42, 0.52)];
    const door = between(r, 0.42, 0.62);
    return [
      ...sun(r),
      [PLUM, box(0.66, 0.12, 0.78, 0.45)],
      [CORAL, shape([left - 0.1, eaves], [0.5, between(r, 0.05, 0.14)], [1.1 - left, eaves])],
      [GOLD, box(left, eaves, 1 - left, 0.95)],
      [NONE, box(door, 0.66, door + 0.14, 0.95)],
      [NONE, box(left + 0.1, 0.6, left + 0.23, 0.74)],
      [LEAF, box(0, 0.93, 1, 1)],
    ];
  },
  // Fish
  (r) => {
    const [high, skin] = [between(r, 0.24, 0.34), some(r, [TEAL, CORAL, GOLD])];
    const tail = between(r, 0.2, 0.32);
    return [
      [PLUM, shape([0.62, 0.5], [0.98, 0.5 - tail], [0.88, 0.5], [0.98, 0.5 + tail])],
      [PLUM, shape([0.32, 0.35], [0.5, 0.5 - high - 0.16], [0.62, 0.4])],
      [skin, oval(0.4, 0.5, 0.36, high)],
      [NONE, oval(0.22, 0.44, 0.05)],
      ...(chance(r, 0.6) ? ([[NONE, stroke(0.4, 0.38, 0.4, 0.62, 0.05)]] as const) : []),
      ...(chance(r, 0.5) ? ([[TEAL, oval(0.06, 0.18, 0.06)]] as const) : []),
    ];
  },
  // Tree
  (r) => {
    const [top, wide] = [between(r, 0.3, 0.38), between(r, 0.32, 0.42)];
    const trunk = between(r, 0.05, 0.08);
    return [
      [PLUM, box(0.5 - trunk, 0.5, 0.5 + trunk, 0.95)],
      [LEAF, oval(0.5, top, wide, top)],
      [LEAF, twice(oval(0.28, top + 0.16, 0.2, 0.17))],
      [CORAL, oval(between(r, 0.3, 0.5), top - 0.05, 0.06)],
      [NONE, oval(between(r, 0.55, 0.7), top + 0.05, 0.05)],
      ...ground(r),
    ];
  },
  // Fir
  (r) => {
    const wide = between(r, 0.32, 0.44);
    return [
      [PLUM, box(0.43, 0.75, 0.57, 0.97)],
      [LEAF, shape([0.5, 0.02], [0.5 - wide * 0.6, 0.36], [0.5 + wide * 0.6, 0.36])],
      [LEAF, shape([0.5, 0.2], [0.5 - wide * 0.8, 0.58], [0.5 + wide * 0.8, 0.58])],
      [LEAF, shape([0.5, 0.4], [0.5 - wide, 0.82], [0.5 + wide, 0.82])],
      [NONE, oval(between(r, 0.38, 0.62), 0.5, 0.05)],
      [NONE, oval(between(r, 0.3, 0.7), 0.72, 0.05)],
      ...ground(r),
    ];
  },
  // Sailing boat
  (r) => {
    const [mast, deck] = [between(r, 0.44, 0.56), between(r, 0.66, 0.72)];
    return [
      ...sun(r),
      [PLUM, stroke(mast, 0.05, mast, deck, 0.06)],
      [CORAL, shape([mast + 0.06, 0.08], [mast + 0.06, deck - 0.08], [0.95, deck - 0.08])],
      [GOLD, shape([mast - 0.06, 0.2], [mast - 0.06, deck - 0.08], [0.12, deck - 0.08])],
      [PLUM, shape([0.05, deck], [0.95, deck], [0.8, 0.88], [0.2, 0.88])],
      [TEAL, box(0, 0.92, 1, 1)],
    ];
  },
  // Mushroom
  (r) => {
    const [high, cap] = [between(r, 0.4, 0.5), some(r, [CORAL, PLUM, GOLD])];
    return [
      [GOLD, shape([0.38, 0.5], [0.62, 0.5], [between(r, 0.64, 0.7), 0.94], [0.32, 0.94])],
      [cap, both(oval(0.5, 0.52, between(r, 0.4, 0.48), high), box(0, 0, 1, 0.56))],
      [NONE, oval(between(r, 0.26, 0.36), 0.36, 0.07)],
      [NONE, oval(between(r, 0.56, 0.7), between(r, 0.2, 0.36), 0.08)],
      ...ground(r),
    ];
  },
  // Flower
  (r) => {
    const [petal, far] = [some(r, [CORAL, PLUM, GOLD]), between(r, 0.15, 0.18)];
    const heart = petal === GOLD ? CORAL : GOLD;
    return [
      [LEAF, stroke(0.5, 0.4, 0.5, 1, 0.08)],
      [LEAF, shape([0.5, 0.92], [0.18, 0.64], [0.24, 0.86])],
      ...(chance(r, 0.6) ? ([[LEAF, shape([0.5, 0.88], [0.84, 0.62], [0.76, 0.84])]] as const) : []),
      [petal, twice(oval(0.5 - far * 1.1, 0.32, 0.15, 0.12))],
      [petal, oval(0.5, 0.32 - far, 0.12, 0.15)],
      [petal, oval(0.5, 0.32 + far, 0.12, 0.15)],
      ...(chance(r, 0.5)
        ? ([[NONE, oval(0.5, 0.32, 0.07)]] as const)
        : ([[heart, oval(0.5, 0.32, 0.09)]] as const)),
    ];
  },
  // Butterfly
  (r) => {
    const [wing, low] = [some(r, [CORAL, TEAL, PLUM]), some(r, [GOLD, LEAF])];
    const spot = between(r, 0.05, 0.08);
    return [
      [PLUM, twice(stroke(0.48, 0.25, between(r, 0.3, 0.4), 0.04, 0.05))],
      [wing, twice(oval(0.25, between(r, 0.3, 0.36), 0.23, 0.22))],
      [low, twice(oval(0.3, 0.7, between(r, 0.16, 0.2), 0.2))],
      [NONE, twice(oval(0.22, 0.34, spot))],
      [PLUM, oval(0.5, 0.52, 0.06, 0.34)],
    ];
  },
  // Cup
  (r) => {
    const [glaze, lip] = [some(r, [TEAL, CORAL, PLUM]), between(r, 0.32, 0.42)];
    return [
      [glaze, oval(0.76, lip + 0.2, 0.2, 0.17)],
      [NONE, oval(0.76, lip + 0.2, 0.11, 0.09)],
      [glaze, shape([0.12, lip], [0.76, lip], [0.68, 0.84], [0.2, 0.84])],
      [NONE, box(0.22, lip + 0.14, between(r, 0.4, 0.66), lip + 0.2)],
      [GOLD, box(0.04, 0.89, 0.86, 0.96)],
      [GOLD, stroke(0.32, 0.06, 0.32, lip - 0.12, 0.07)],
      [GOLD, stroke(0.54, between(r, 0.02, 0.12), 0.54, lip - 0.1, 0.07)],
    ];
  },
  // Rocket
  (r) => {
    const wide = between(r, 0.15, 0.2);
    return [
      [CORAL, twice(shape([0.5 - wide, 0.5], [between(r, 0.1, 0.2), 0.84], [0.5 - wide, 0.78]))],
      [TEAL, oval(0.5, 0.42, wide, 0.42)],
      [TEAL, box(0.5 - wide, 0.4, 0.5 + wide, 0.78)],
      [NONE, oval(0.5, between(r, 0.32, 0.4), 0.08)],
      [GOLD, shape([0.38, 0.82], [0.62, 0.82], [0.5, 1.02])],
      ...(chance(r, 0.7) ? ([[GOLD, oval(0.1, between(r, 0.1, 0.4), 0.06)]] as const) : []),
      ...(chance(r, 0.7) ? ([[GOLD, oval(0.9, between(r, 0.1, 0.4), 0.06)]] as const) : []),
    ];
  },
  // Apple
  (r) => {
    const [skin, low] = [some(r, [CORAL, LEAF, GOLD]), between(r, 0.58, 0.62)];
    return [
      [PLUM, stroke(0.5, 0.36, between(r, 0.5, 0.58), 0.06, 0.07)],
      [skin === LEAF ? TEAL : LEAF, oval(0.7, 0.16, 0.15, 0.08)],
      [skin, twice(oval(0.34, low, 0.27, 0.34))],
      [NONE, oval(0.24, low - 0.1, 0.05, between(r, 0.06, 0.12))],
    ];
  },
  // Bird
  (r) => {
    const [coat, y] = [some(r, [TEAL, CORAL, PLUM]), between(r, 0.26, 0.32)];
    return [
      [GOLD, shape([0.14, y - 0.06], [0, y + 0.03], [0.14, y + 0.09])],
      [coat, shape([0.6, 0.5], [1, between(r, 0.28, 0.5)], [0.94, 0.66])],
      [coat, oval(0.3, y, 0.19, 0.18)],
      [coat, oval(0.5, 0.56, 0.32, 0.24)],
      [NONE, oval(0.26, y - 0.03, 0.045)],
      [NONE, stroke(0.46, 0.52, 0.7, 0.54, 0.06)],
      [GOLD, stroke(0.42, 0.76, 0.42, 0.94, 0.05)],
      [GOLD, stroke(0.58, 0.76, 0.58, 0.94, 0.05)],
      [LEAF, box(0.2, 0.93, 0.84, 1)],
    ];
  },
  // Umbrella
  (r) => {
    const [cloth, edge] = [some(r, [CORAL, TEAL, PLUM]), between(r, 0.48, 0.56)];
    return [
      [cloth, both(oval(0.5, edge, 0.48, edge - 0.06), box(0, 0, 1, edge))],
      [NONE, twice(oval(0.18, edge + 0.03, 0.12, 0.08))],
      [NONE, twice(oval(0.4, edge + 0.03, 0.06, 0.08))],
      [GOLD, stroke(0.5, 0.02, 0.5, 0.88, 0.06)],
      [GOLD, stroke(0.5, 0.92, 0.32, 0.92, 0.07)],
      [GOLD, stroke(0.31, 0.92, 0.31, 0.8, 0.06)],
    ];
  },
  // Key
  (r) => {
    const teeth = between(r, 0.62, 0.72);
    return [
      [GOLD, oval(0.26, 0.5, between(r, 0.22, 0.26), 0.26)],
      [NONE, oval(0.24, 0.5, between(r, 0.09, 0.13))],
      [GOLD, box(0.44, 0.44, 0.98, 0.56)],
      [GOLD, box(teeth, 0.5, teeth + 0.09, between(r, 0.68, 0.8))],
      [GOLD, box(0.88, 0.5, 0.98, between(r, 0.7, 0.84))],
    ];
  },
  // Snail
  (r) => {
    const shell = some(r, [CORAL, PLUM, TEAL]);
    return [
      [GOLD, shape([0.02, 0.92], [0.12, 0.76], [0.8, 0.76], [0.8, 0.4], [0.96, 0.4], [0.96, 0.92])],
      [GOLD, stroke(0.82, 0.42, between(r, 0.72, 0.8), 0.2, 0.05)],
      [GOLD, stroke(0.92, 0.42, 0.95, 0.2, 0.05)],
      [shell, oval(0.42, 0.5, between(r, 0.3, 0.34), 0.32)],
      [NONE, oval(0.42, 0.5, 0.2, 0.2)],
      [shell, oval(0.42, 0.5, between(r, 0.08, 0.12), 0.11)],
    ];
  },
  // Crown
  (r) => {
    const [side, middle] = [between(r, 0.16, 0.28), between(r, 0.06, 0.16)];
    return [
      [
        GOLD,
        twice(
          shape([0.06, side], [0.14, 0.78], [0.52, 0.78], [0.52, middle], [0.5, middle], [0.3, 0.52]),
        ),
      ],
      [CORAL, twice(oval(0.07, side - 0.02, 0.07))],
      [CORAL, oval(0.5, middle, 0.07)],
      [PLUM, box(0.12, 0.84, 0.88, 0.94)],
      [NONE, oval(0.5, 0.64, 0.06)],
      [NONE, twice(oval(0.28, 0.66, 0.05))],
    ];
  },
  // Rabbit
  (r) => {
    const [coat, ear] = [some(r, [TEAL, PLUM, CORAL]), between(r, 0.28, 0.36)];
    return [
      [coat, twice(oval(ear, 0.24, 0.1, 0.24))],
      [NONE, twice(oval(ear, 0.24, 0.035, 0.12))],
      [coat, oval(0.5, 0.66, between(r, 0.32, 0.38), 0.3)],
      [NONE, twice(oval(0.36, 0.6, 0.05))],
      [NONE, oval(0.5, 0.74, 0.05)],
      [NONE, twice(stroke(0.42, 0.85, 0.49, 0.82, 0.04))],
    ];
  },
  // Turtle
  (r) => [
    [LEAF, oval(0.86, between(r, 0.44, 0.54), 0.13, 0.12)],
    [NONE, oval(0.9, 0.46, 0.035)],
    [LEAF, box(0.18, 0.68, 0.32, 0.88)],
    [LEAF, box(0.56, 0.68, 0.7, 0.88)],
    [LEAF, shape([0.12, 0.62], [0, 0.72], [0.14, 0.72])],
    [
      some(r, [TEAL, PLUM, CORAL]),
      both(oval(0.44, 0.68, 0.36, between(r, 0.42, 0.5)), box(0, 0, 1, 0.72)),
    ],
    [NONE, oval(0.3, 0.52, 0.06)],
    [NONE, oval(0.46, between(r, 0.36, 0.42), 0.06)],
    [NONE, oval(0.6, 0.54, 0.06)],
  ],
  // Teapot
  (r) => {
    const glaze = some(r, [TEAL, CORAL, PLUM]);
    return [
      [glaze, oval(0.82, 0.54, 0.17, 0.2)],
      [NONE, oval(0.82, 0.54, 0.08, 0.1)],
      [glaze, shape([0.3, 0.52], [0.02, between(r, 0.28, 0.38)], [0.08, 0.28], [0.3, 0.74])],
      [glaze, oval(0.5, 0.6, 0.31, 0.29)],
      [GOLD, box(0.32, 0.26, 0.68, 0.32)],
      [GOLD, oval(0.5, 0.17, between(r, 0.06, 0.1), 0.08)],
      [NONE, box(0.36, between(r, 0.5, 0.62), 0.64, 0.67)],
      [GOLD, box(0.28, 0.9, 0.72, 0.97)],
    ];
  },
  // Whale
  (r) => {
    const top = between(r, 0.42, 0.48);
    return [
      [TEAL, both(oval(0.4, 0.62, 0.4, 0.7 - top + 0.02), box(0, 0, 1, 0.86))],
      [TEAL, shape([0.66, 0.8], [0.72, 0.5], [0.84, 0.3], [0.94, 0.3], [0.9, 0.7], [0.76, 0.86])],
      [TEAL, shape([0.88, 0.34], [0.7, between(r, 0.1, 0.2)], [0.88, 0.2], [1, 0.1], [0.96, 0.34])],
      [NONE, oval(0.18, 0.62, 0.05)],
      [NONE, stroke(0.08, 0.76, between(r, 0.28, 0.46), 0.77, 0.05)],
      [CORAL, stroke(0.34, 0.3, 0.34, 0.12, 0.06)],
      [CORAL, stroke(0.2, 0.1, 0.48, 0.1, 0.06)],
      [LEAF, box(0, 0.92, 1, 1)],
    ];
  },
  // Lighthouse
  (r) => {
    const [foot, stripe] = [between(r, 0.18, 0.24), between(r, 0.46, 0.54)];
    return [
      ...sun(r),
      [CORAL, shape([0.38, 0.3], [0.62, 0.3], [0.5 + foot, 0.9], [0.5 - foot, 0.9])],
      [NONE, box(0.2, stripe, 0.8, stripe + 0.09)],
      [NONE, box(0.44, 0.74, 0.56, 0.9)],
      [GOLD, box(0.4, 0.14, 0.6, 0.26)],
      [PLUM, shape([0.34, 0.15], [0.5, 0], [0.66, 0.15])],
      [PLUM, box(0.32, 0.25, 0.68, 0.31)],
      ...(chance(r, 0.7) ? ([[GOLD, stroke(0.74, 0.19, 0.98, 0.19, 0.06)]] as const) : []),
      [TEAL, box(0, 0.91, 1, 1)],
    ];
  },
  // Cactus
  (r) => {
    const [left, right] = [between(r, 0.3, 0.44), between(r, 0.22, 0.4)];
    return [
      ...sun(r),
      [LEAF, stroke(0.5, 0.16, 0.5, 0.8, 0.2)],
      [LEAF, stroke(0.18, left, 0.18, 0.54, 0.13)],
      [LEAF, stroke(0.18, 0.55, 0.46, 0.55, 0.1)],
      [LEAF, stroke(0.82, right, 0.82, 0.46, 0.13)],
      [LEAF, stroke(0.82, 0.46, 0.54, 0.46, 0.1)],
      [CORAL, oval(0.5, 0.06, 0.08)],
      [PLUM, shape([0.26, 0.78], [0.74, 0.78], [0.66, 0.98], [0.34, 0.98])],
    ];
  },
  // Balloon
  (r) => {
    const [cloth, wide] = [some(r, [CORAL, PLUM, TEAL]), between(r, 0.34, 0.42)];
    return [
      [cloth, oval(0.5, 0.36, wide, 0.35)],
      [cloth, shape([0.5 - wide * 0.8, 0.52], [0.5 + wide * 0.8, 0.52], [0.6, 0.76], [0.4, 0.76])],
      [NONE, twice(stroke(0.36, 0.14, 0.4, 0.66, 0.05))],
      [GOLD, box(0.39, 0.84, 0.61, 0.98)],
      [GOLD, twice(stroke(0.41, 0.74, 0.41, 0.86, 0.045))],
    ];
  },
];

/** The shapes that are still clear on 10 x 10: cat, house, fir, boat, bird, key, crown, rabbit, turtle, cactus. */
const clearWhenSmall = [0, 1, 4, 5, 12, 14, 16, 17, 18, 22];

const glazes = '.TCGLP';
const small = smallPictures.map((text) =>
  [...text.replaceAll(' ', '')].map((mark) => glazes.indexOf(mark) as Colour),
);

/** Small pictures for 5 x 5, one text for each: rows from the top, # is filled. */
const tiles = `
.#.#. ##### ##### .###. ..#..
..#.. .###. ##### .###. .#.#.
..#.. .###. ##### ..#.. ..#..
..#.. #.#.# ##### .#.#. #...#
#.#.# ##### .###. ..#.. .###.
.###. ##### #.#.# ##### .###.
##### #...# #.#.# #...# #####
..#.. ..##. ..#.. ###.. ###..
#.... ##... ###.. ####. #####
.###. ##.## #...# ##.## .###.
#.#.. ##### .#### .#..# .#..#
....# #..## ##### .###. .#.#.
##### .#.#. .#.#. .#.#. ##.##
..### ..#.# ..#.. ###.. ###..
#...# .#.#. ##### ##### .###.
..#.. #.#.# .###. #.#.# ..#..
.#.#. ##### .###. ##### .#.#.
.###. #.#.# ##### .###. .#.#.
##### #.#.# ##### ..#.. .###.
..#.. .##.. ###.# ..### ..#..
#.#.# ##### .###. .###. #####
`
  .trim()
  .split('\n')
  .map((line) => [...line.replaceAll(' ', '')].map((mark) => mark === '#'));

/** Each square takes the colour that most of nine points in it have. */
function paint(layers: readonly Layer[], side: number): Colour[] {
  const topmost = (x: number, y: number): Colour => {
    for (let at = layers.length - 1; at >= 0; at--) if (layers[at][1](x, y)) return layers[at][0];
    return NONE;
  };
  return Array.from({ length: side * side }, (_, cell) => {
    const [row, column] = [Math.floor(cell / side), cell % side];
    const votes = [0, 0, 0, 0, 0, 0];
    for (let point = 0; point < 9; point++) {
      const x = (column + ((point % 3) * 2 + 1) / 6) / side;
      const y = (row + (Math.floor(point / 3) * 2 + 1) / 6) / side;
      votes[topmost(x, y)]++;
    }
    if (votes[0] > 4) return NONE;
    return (votes.indexOf(Math.max(...votes.slice(1)), 1) || TEAL) as Colour;
  });
}

const mirror = <Value>(cells: readonly Value[], side: number): Value[] =>
  cells.map((_, cell) => cells[cell - (cell % side) + (side - 1 - (cell % side))]);

/** How many different pictures there are to choose from; most of them vary each time. */
export const pictureCount = (side: number): number =>
  side === 5 ? tiles.length : side === 10 ? small.length + clearWhenSmall.length : drawings.length;

function drawOne(which: number, side: number, random: Random): readonly Colour[] {
  if (side === 5) {
    const colour = some(random, [TEAL, CORAL, GOLD, LEAF, PLUM] as const);
    return tiles[which].map((isFilled) => (isFilled ? colour : NONE));
  }
  if (side === 10 && which < small.length) return small[which];
  const drawing = side === 10 ? clearWhenSmall[which - small.length] : which;
  return paint(drawings[drawing](random), side);
}

/** Draw picture number `which`. It may face either way. */
export function draw(which: number, side: number, random: Random): readonly Colour[] {
  const cells = drawOne(which, side, random);
  return chance(random, 0.5) ? mirror(cells, side) : cells;
}
