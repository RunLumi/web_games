// Makes the boards of src/apps/sliding-block-puzzle/boards.ts. Run it by hand, never in a build:
// other boards would change every link already sent and the puzzle of the current day.
//   node scripts/build-sliding-block-packs.mjs
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { packBoard } from '../src/apps/sliding-block-puzzle/board-text.ts';
import { boatsIn, EXIT_ROW, SIZE } from '../src/apps/sliding-block-puzzle/rules.ts';
import { createRandom } from '../src/lib/game/random.ts';

const PER_LEVEL = 500;
/** The fewest and the most moves of each level: easy, medium, hard. */
const LEVELS = [
  [6, 10],
  [12, 17],
  [20, 60],
];
/** A board with more positions than this could keep a slow phone busy when it looks for a hint. */
const MOST_POSITIONS = 12_000;
const ROUND = 400;

/** The level of this many moves, or -1. */
const levelOf = (moves) => LEVELS.findIndex(([least, most]) => moves >= least && moves <= most);

const MOST_BOATS = 13;
const WEIGHTS = Array.from({ length: MOST_BOATS }, (_, index) => 5 ** index);
const HASH_SIZE = 1 << 15;
const hashKeys = new Int32Array(HASH_SIZE);
const hashPlaces = new Int32Array(HASH_SIZE);
const pool = new Uint8Array((MOST_POSITIONS + 200) * MOST_BOATS);
const keys = new Int32Array(MOST_POSITIONS + 200);
const far = new Int32Array(MOST_POSITIONS + 200);
const taken = new Uint8Array(SIZE * SIZE);

/** Where this key is in the table, or the empty place for it. */
function slotOf(key) {
  let slot = (Math.imul(key, 0x9e3779b1) >>> 17) & (HASH_SIZE - 1);
  while (hashKeys[slot] !== -1 && hashKeys[slot] !== key) slot = (slot + 1) & (HASH_SIZE - 1);
  return slot;
}

/**
 * The position that is the most moves away from freedom among all that can be reached from here, or
 * null when freedom cannot be reached or there are more than MOST_POSITIONS. It looks at every
 * position, so it works on plain arrays of numbers.
 */
function farthest(boats, start) {
  const count = boats.length;
  const steps = boats.map(({ isAcross }) => (isAcross ? 1 : SIZE));
  const firsts = boats.map(({ isAcross, line }) => (isAcross ? line * SIZE : line));
  const lasts = boats.map(({ length }) => SIZE - length);
  hashKeys.fill(-1);
  let size = 0;
  const add = (key) => {
    const slot = slotOf(key);
    if (hashKeys[slot] === key) return -1;
    hashKeys[slot] = key;
    hashPlaces[slot] = size;
    keys[size] = key;
    far[size] = -1;
    return size++;
  };
  /** Call `visit` with the key, the boat and the new place for every move from this position. */
  const eachMove = (at, visit) => {
    const base = at * MOST_BOATS;
    taken.fill(0);
    for (let boat = 0; boat < count; boat++) {
      const cell = firsts[boat] + pool[base + boat] * steps[boat];
      for (let part = 0; part < boats[boat].length; part++) taken[cell + part * steps[boat]] = 1;
    }
    for (let boat = 0; boat < count; boat++) {
      const from = pool[base + boat];
      const { length } = boats[boat];
      for (let to = from - 1; to >= 0 && !taken[firsts[boat] + to * steps[boat]]; to--) {
        visit(keys[at] + (to - from) * WEIGHTS[boat], boat, to);
      }
      for (let to = from + 1; to <= lasts[boat]; to++) {
        if (taken[firsts[boat] + (to + length - 1) * steps[boat]]) break;
        visit(keys[at] + (to - from) * WEIGHTS[boat], boat, to);
      }
    }
  };
  pool.set(start, 0);
  add(start.reduce((sum, place, index) => sum + place * WEIGHTS[index], 0));
  for (let at = 0; at < size; at++) {
    eachMove(at, (key, boat, to) => {
      const made = add(key);
      if (made < 0) return;
      pool.copyWithin(made * MOST_BOATS, at * MOST_BOATS, at * MOST_BOATS + count);
      pool[made * MOST_BOATS + boat] = to;
    });
    if (size > MOST_POSITIONS) return null;
  }
  // Every move can be made backwards, so the distances spread from all free positions at once.
  const queue = [];
  for (let at = 0; at < size; at++) {
    if (pool[at * MOST_BOATS] !== lasts[0]) continue;
    far[at] = 0;
    queue.push(at);
  }
  if (!queue.length) return null;
  for (let index = 0; index < queue.length; index++) {
    const at = queue[index];
    eachMove(at, (key) => {
      const other = hashPlaces[slotOf(key)];
      if (far[other] !== -1) return;
      far[other] = far[at] + 1;
      queue.push(other);
    });
  }
  const end = queue.at(-1);
  return {
    places: [...pool.subarray(end * MOST_BOATS, end * MOST_BOATS + count)],
    moves: far[end],
  };
}

/** Boats at random places, or null when too few find room. */
function scatter(random) {
  const pick = (count) => Math.floor(random() * count);
  const boats = [{ isAcross: true, length: 2, line: EXIT_ROW }];
  const places = [pick(3)];
  const count = 8 + pick(MOST_BOATS - 7);
  for (let tries = 0; boats.length < count && tries < 80; tries++) {
    const boat = { isAcross: random() < 0.45, length: random() < 0.68 ? 2 : 3, line: pick(SIZE) };
    // A second boat in the row of the red one could never let it pass.
    if (boat.isAcross && boat.line === EXIT_ROW) continue;
    const place = pick(SIZE - boat.length + 1);
    if (!boatsIn([...boats, boat], [...places, place])) continue;
    boats.push(boat);
    places.push(place);
  }
  return boats.length < count ? null : { boats, places };
}

/** Take away boats that only fill the basin: without them it takes just as many moves. */
function trim(board) {
  let best = board;
  for (let index = best.boats.length - 1; index > 0; index--) {
    const boats = best.boats.toSpliced(index, 1);
    const end = farthest(boats, best.places.toSpliced(index, 1));
    if (end && end.moves >= best.moves) best = { boats, ...end };
  }
  return best;
}

function makeRound(seed) {
  const random = createRandom(Math.imul(seed + 1, 0x9e3779b1) >>> 0);
  const made = [];
  for (let index = 0; index < ROUND; index++) {
    const board = scatter(random);
    const end = board && farthest(board.boats, board.places);
    if (!end || end.moves < LEVELS[0][0]) continue;
    const { boats, places, moves } = trim({ boats: board.boats, ...end });
    const level = levelOf(moves);
    if (level < 0 || boats.length < 6 + level) continue;
    const text = packBoard({ boats, start: places, fewest: moves });
    made.push({ level, text });
  }
  return made;
}

if (!isMainThread) {
  parentPort.on('message', (seed) => parentPort.postMessage({ seed, made: makeRound(seed) }));
} else {
  // Rounds are added in the order of their seeds, so that the same boards come out on every computer.
  const packs = LEVELS.map(() => new Set());
  const waiting = new Map();
  let [sent, added] = [0, 0];
  const workers = Array.from(
    { length: Math.max(1, Math.floor(availableParallelism() / 2)) },
    () => new Worker(new URL(import.meta.url), { workerData }),
  );
  await new Promise((done) => {
    for (const worker of workers) {
      worker.on('message', ({ seed, made }) => {
        waiting.set(seed, made);
        for (; waiting.has(added); added++) {
          for (const { level, text } of waiting.get(added)) {
            if (packs[level].size < PER_LEVEL) packs[level].add(text);
          }
          waiting.delete(added);
          if (packs.every(({ size }) => size === PER_LEVEL)) return done();
          if (added % 10 === 0) console.log(added, packs.map(({ size }) => size).join(' '));
        }
        worker.postMessage(sent++);
      });
      worker.postMessage(sent++);
    }
  });
  for (const worker of workers) void worker.terminate();
  const text = packs.map((pack) => `  \`${[...pack].join(' ')}\`,\n`).join('');
  writeFileSync(
    new URL('../src/apps/sliding-block-puzzle/boards.ts', import.meta.url),
    `// Made by scripts/build-sliding-block-packs.mjs. Never change, remove or reorder a board:\n// links and the daily puzzle name it by its number.\n\n/** The boards of each level, apart by spaces. board-text.ts says how one is written. */\nexport const boardTexts: readonly string[] = [\n${text}];\n`,
  );
  console.log(
    'rounds',
    added,
    packs.map(({ size }) => size),
  );
}
