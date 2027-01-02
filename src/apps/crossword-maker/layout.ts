/** Where a word lies. Rows and columns can be negative until the board is cut out. */
export type Spot = { word: number; row: number; column: number; isDown: boolean };
export type Layout = { spots: readonly Spot[]; width: number; height: number };

type Square = { letter: string; row: number; column: number; across: boolean; down: boolean };
type Box = { top: number; left: number; bottom: number; right: number };
type Best = { spot: Spot; score: number };
type Draft = { spots: Spot[]; box: Box; islands: number; crossings: number };

/** Two whole numbers as one key. Boards are far smaller than this. */
const keyOf = (row: number, column: number) => (row + 512) * 1024 + column + 512;
const heightOf = (box: Box) => box.bottom - box.top + 1;
const widthOf = (box: Box) => box.right - box.left + 1;

const around = (box: Box, { row, column, isDown }: Spot, length: number): Box => ({
  top: Math.min(box.top, row),
  left: Math.min(box.left, column),
  bottom: Math.max(box.bottom, isDown ? row + length - 1 : row),
  right: Math.max(box.right, isDown ? column : column + length - 1),
});

/** One try: words go on the board in the given order, each where it keeps the board small. */
function draft(
  words: readonly (readonly string[])[],
  order: readonly number[],
  count: number,
  side: number,
  random: () => number,
): Draft {
  const squares = new Map<number, Square>();
  const spots: Spot[] = [];
  let box: Box = { top: 0, left: 0, bottom: 0, right: 0 };
  let islands = 0;
  let crossings = 0;

  /** How many words this one would cross, or -1 when it cannot lie there. */
  function fit(spot: Spot): number {
    const letters = words[spot.word];
    const { row, column, isDown } = spot;
    const [down, along] = isDown ? [1, 0] : [0, 1];
    const isTaken = (r: number, c: number) => squares.has(keyOf(r, c));
    const end = letters.length;
    if (isTaken(row - down, column - along) || isTaken(row + down * end, column + along * end))
      return -1;
    let crossed = 0;
    for (let at = 0; at < end; at++) {
      const [r, c] = [row + down * at, column + along * at];
      const square = squares.get(keyOf(r, c));
      if (square) {
        if (square.letter !== letters[at] || (isDown ? square.down : square.across)) return -1;
        crossed++;
      } else if (isTaken(r + along, c + down) || isTaken(r - along, c - down)) return -1;
    }
    const grown = around(box, spot, end);
    return Math.max(heightOf(grown), widthOf(grown)) > side ? -1 : crossed;
  }

  function put(spot: Spot) {
    const letters = words[spot.word];
    box = spots.length
      ? around(box, spot, letters.length)
      : around(
          { top: spot.row, left: spot.column, bottom: spot.row, right: spot.column },
          spot,
          letters.length,
        );
    letters.forEach((letter, at) => {
      const row = spot.row + (spot.isDown ? at : 0);
      const column = spot.column + (spot.isDown ? 0 : at);
      const old = squares.get(keyOf(row, column));
      squares.set(keyOf(row, column), {
        letter,
        row,
        column,
        across: !spot.isDown || !!old?.across,
        down: spot.isDown || !!old?.down,
      });
    });
    spots.push(spot);
  }

  /** The best place where the word crosses another one. */
  function crossing(word: number): Spot | null {
    let best: Best | null = null;
    for (const square of squares.values()) {
      if (square.across && square.down) continue;
      for (const [at, letter] of words[word].entries()) {
        if (letter !== square.letter) continue;
        const isDown = square.across;
        const spot = {
          word,
          row: square.row - (isDown ? at : 0),
          column: square.column - (isDown ? 0 : at),
          isDown,
        };
        const crossed = fit(spot);
        if (crossed < 1) continue;
        const grown = around(box, spot, words[word].length);
        const growth = heightOf(grown) * widthOf(grown) - heightOf(box) * widthOf(box);
        const score = crossed * 24 - growth + random() * 6;
        if (!best || score > best.score) best = { spot, score };
      }
    }
    if (best) crossings++;
    return best && best.spot;
  }

  /** For a word that shares no letter: a free place that touches nothing and keeps the board small. */
  function island(word: number): Spot | null {
    const { length } = words[word];
    let best: Best | null = null;
    for (const isDown of [false, true]) {
      const [tall, wide] = isDown ? [length, 1] : [1, length];
      for (let row = box.top - tall - 1; row <= box.bottom + 2; row++) {
        for (let column = box.left - wide - 1; column <= box.right + 2; column++) {
          const spot = { word, row, column, isDown };
          const grown = around(box, spot, length);
          const [height, width] = [heightOf(grown), widthOf(grown)];
          const score = -(Math.max(height, width) * 100 + height * width);
          if (Math.max(height, width) > side || (best && score <= best.score)) continue;
          let isFree = true;
          for (let r = row - 1; isFree && r <= row + tall; r++) {
            for (let c = column - 1; isFree && c <= column + wide; c++)
              isFree = !squares.has(keyOf(r, c));
          }
          if (isFree) best = { spot, score };
        }
      }
    }
    return best && best.spot;
  }

  let waiting = [...order];
  while (waiting.length && spots.length < count) {
    const before = spots.length;
    if (!before) put({ word: waiting.shift()!, row: 0, column: 0, isDown: random() < 0.5 });
    const left: number[] = [];
    for (const word of waiting) {
      const spot = spots.length < count ? crossing(word) : null;
      if (spot) put(spot);
      else left.push(word);
    }
    waiting = left;
    if (spots.length > before || spots.length >= count) continue;
    const at = waiting.findIndex((word) => {
      const spot = island(word);
      if (spot) put(spot);
      return spot !== null;
    });
    if (at < 0) break;
    islands++;
    waiting.splice(at, 1);
  }
  return { spots, box, islands, crossings };
}

/** Smaller is better: first all words, then one connected board, then a small one. */
function costOf({ spots, box, islands, crossings }: Draft): number {
  const [height, width] = [heightOf(box), widthOf(box)];
  return (
    -spots.length * 1e6 + islands * 1e4 + Math.max(height, width) * 40 + height * width - crossings * 2
  );
}

/**
 * Cross `count` of the words on a board of at most `side` squares each way, or as many as fit.
 * `orderOf` gives the order of one try. The same random numbers give the same board.
 */
export function layOut(
  words: readonly (readonly string[])[],
  orderOf: () => readonly number[],
  count: number,
  side: number,
  tries: number,
  random: () => number,
): Layout {
  let best = draft(words, orderOf(), count, side, random);
  for (let attempt = 1; attempt < tries; attempt++) {
    const next = draft(words, orderOf(), count, side, random);
    if (costOf(next) < costOf(best)) best = next;
  }
  const { box } = best;
  const [height, width] = [heightOf(box), widthOf(box)];
  const spots = best.spots.map((spot) => ({
    ...spot,
    row: spot.row - box.top,
    column: spot.column - box.left,
  }));
  if (width <= height) return { spots, width, height };
  // A phone is taller than it is wide, and so is a sheet of paper.
  const turned = spots.map(({ word, row, column, isDown }) => ({
    word,
    row: column,
    column: row,
    isDown: !isDown,
  }));
  return { spots: turned, width: height, height: width };
}
