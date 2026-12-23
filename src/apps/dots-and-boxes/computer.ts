import { createRandom } from '../../lib/game/random.ts';
import type { Level } from '../../lib/game/turns.ts';
import { lineCount, lineOf, sizes, type DotsGame, type Rule } from './match.ts';

/** How often the easy level sees a box it can close. */
const EASY_NOTICES_BOX = 0.6;
/** With this few lines left, hard counts every way the game can end. Each extra line doubles the work. */
const LINES_TO_SOLVE = 18;

type Layout = {
  /** The four lines around each box. */
  boxes: readonly (readonly number[])[];
  /** The one or two boxes beside each line. */
  boxesBeside: readonly (readonly number[])[];
};

function buildLayout(rule: Rule): Layout {
  const size = sizes[rule];
  const boxes = Array.from({ length: size * size }, (_, box) => {
    const row = Math.floor(box / size);
    const col = box % size;
    return [
      lineOf(rule, { orientation: 'horizontal', row, col }),
      lineOf(rule, { orientation: 'horizontal', row: row + 1, col }),
      lineOf(rule, { orientation: 'vertical', row, col }),
      lineOf(rule, { orientation: 'vertical', row, col: col + 1 }),
    ];
  });
  const boxesBeside = Array.from({ length: lineCount(rule) }, (_, line) =>
    boxes.flatMap((lines, box) => (lines.includes(line) ? [box] : [])),
  );
  return { boxes, boxesBeside };
}

const layouts: Record<Rule, Layout> = { standard: buildLayout('standard'), large: buildLayout('large') };

const openLines = (drawn: ReadonlySet<number>, rule: Rule): number[] =>
  Array.from({ length: lineCount(rule) }, (_, line) => line).filter((line) => !drawn.has(line));

function pick(lines: readonly number[], random: () => number): number {
  return lines[Math.floor(random() * lines.length)];
}

/** How many lines around this box are drawn. */
const sidesDrawn = (box: number, drawn: ReadonlySet<number>, { boxes }: Layout) =>
  boxes[box].filter((line) => drawn.has(line)).length;

const closesBox = (line: number, drawn: ReadonlySet<number>, layout: Layout) =>
  layout.boxesBeside[line].some((box) => sidesDrawn(box, drawn, layout) === 3);

const opensBox = (line: number, drawn: ReadonlySet<number>, layout: Layout) =>
  layout.boxesBeside[line].some((box) => sidesDrawn(box, drawn, layout) === 2);

/** How many boxes the other side can take in a row after this line. */
function boxesGivenAway(line: number, drawn: ReadonlySet<number>, layout: Layout): number {
  const lines = new Set(drawn).add(line);
  let given = 0;
  for (;;) {
    const box = layout.boxes.findIndex((_, index) => sidesDrawn(index, lines, layout) === 3);
    if (box < 0) return given;
    const last = layout.boxes[box].find((side) => !lines.has(side))!;
    given += layout.boxesBeside[last].filter((beside) => sidesDrawn(beside, lines, layout) === 3).length;
    lines.add(last);
  }
}

/** Close a box, else draw a line that gives nothing away, else give away as little as possible. */
function carefulMove(drawn: ReadonlySet<number>, rule: Rule, random: () => number): number {
  const layout = layouts[rule];
  const open = openLines(drawn, rule);
  const closing = open.filter((line) => closesBox(line, drawn, layout));
  if (closing.length) return pick(closing, random);
  const safe = open.filter((line) => !opensBox(line, drawn, layout));
  if (safe.length) return pick(safe, random);
  const costs = open.map((line) => boxesGivenAway(line, drawn, layout));
  const least = Math.min(...costs);
  return pick(
    open.filter((_, index) => costs[index] === least),
    random,
  );
}

/**
 * Play the rest of the game perfectly. The boxes already closed do not change what is best, so a
 * position is only the set of lines still open: one bit each. Fewer open lines is a smaller number,
 * so counting up reaches every position after the ones that can follow it.
 */
function perfectMove(drawn: ReadonlySet<number>, rule: Rule, random: () => number): number {
  const layout = layouts[rule];
  const open = openLines(drawn, rule);
  const bitOf = new Map(open.map((line, index) => [line, 1 << index]));
  /** For each open line, the other open lines around each box beside it. */
  const othersAround = open.map((line) =>
    layout.boxesBeside[line].map((box) =>
      layout.boxes[box].reduce(
        (mask, side) => (side === line ? mask : mask | (bitOf.get(side) ?? 0)),
        0,
      ),
    ),
  );
  /** How many more boxes than the other side the player to move still gets. */
  const lead = new Int8Array(1 << open.length);
  const valueOf = (position: number, index: number) => {
    let closed = 0;
    for (const others of othersAround[index]) if ((position & others) === 0) closed++;
    const after = lead[position & ~(1 << index)];
    return closed ? closed + after : -after;
  };
  for (let position = 1; position < lead.length; position++) {
    let best = -Infinity;
    for (let index = 0; index < open.length; index++) {
      if (position & (1 << index)) best = Math.max(best, valueOf(position, index));
    }
    lead[position] = best;
  }
  const all = lead.length - 1;
  return pick(
    open.filter((_, index) => valueOf(all, index) === lead[all]),
    random,
  );
}

/** Choose an open line for the side to move. The same board, level and seed give the same move. */
export function chooseMove(game: DotsGame, level: Level, seed: number): number {
  if (game.status !== 'playing') throw new Error('The game is finished.');
  const { rule, moves } = game;
  const random = createRandom((seed ^ Math.imul(moves.length + 1, 0x9e3779b1)) >>> 0);
  const drawn = new Set(moves);
  if (level === 'easy') {
    const open = openLines(drawn, rule);
    const closing = open.filter((line) => closesBox(line, drawn, layouts[rule]));
    return pick(closing.length && random() < EASY_NOTICES_BOX ? closing : open, random);
  }
  const canSolve = level === 'hard' && lineCount(rule) - moves.length <= LINES_TO_SOLVE;
  return canSolve ? perfectMove(drawn, rule, random) : carefulMove(drawn, rule, random);
}
