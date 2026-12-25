import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  dailyNumber,
  dailyPuzzleOf,
  hashi,
  packBridges,
  unpackBridges,
} from '../src/apps/hashi/puzzle.ts';
import {
  applyHint,
  builtOf,
  createPuzzle,
  cycle,
  groupOf,
  hintFor,
  isApart,
  isSolved,
  kindOf,
  kinds,
  linkBetween,
  mostOn,
  netOf,
  startBridges,
  type Bridges,
  type Net,
  type Puzzle,
} from '../src/apps/hashi/rules.ts';
import { nextStep, solve } from '../src/apps/hashi/solver.ts';
import { dayNumber } from '../src/lib/game/days.ts';

const allKinds = kinds.map((_, kind) => kind);
/** Enough seeds to meet every reason, few enough to stay quick. */
const seeds = Array.from({ length: 12 }, (_, index) => index * 7919 + 1);

/** A drawing with digits for islands. */
function netFrom(rows: readonly string[]): Net {
  const spots = rows.flatMap((line, row) =>
    [...line].flatMap((sign, column) => (sign === '.' ? [] : [{ row, column, need: Number(sign) }])),
  );
  return { islands: spots, ...netOf(spots) };
}

/** Every finished state, found by trying all counts; it shares no code with the solver. */
function solutionsOf({ islands, links }: Net, atMost = 2): number[][] {
  const found: number[][] = [];
  const cellsOf = links.map(({ from, to, isRow }) => {
    const [one, two] = [islands[from], islands[to]];
    const cells: string[] = [];
    if (isRow) for (let x = one.column + 1; x < two.column; x++) cells.push(`${one.row},${x}`);
    else for (let y = one.row + 1; y < two.row; y++) cells.push(`${y},${one.column}`);
    return cells;
  });
  const last = islands.map((_, island) =>
    links.findLastIndex(({ from, to }) => from === island || to === island),
  );
  const left = islands.map(({ need }) => need);
  const used = new Set<string>();
  const counts: number[] = [];
  const isJoined = () => {
    const parent = islands.map((_, island) => island);
    const root = (island: number): number => (parent[island] === island ? island : root(parent[island]));
    links.forEach(({ from, to }, link) => {
      if (counts[link]) parent[root(from)] = root(to);
    });
    return new Set(parent.map((_, island) => root(island))).size === 1;
  };
  const visit = (link: number) => {
    if (found.length >= atMost) return;
    if (link === links.length) {
      if (left.every((need) => need === 0) && isJoined()) found.push([...counts]);
      return;
    }
    const { from, to } = links[link];
    for (let count = 0; count <= 2; count++) {
      if (count > left[from] || count > left[to]) break;
      if (count && cellsOf[link].some((cell) => used.has(cell))) break;
      counts[link] = count;
      left[from] -= count;
      left[to] -= count;
      const isOpen = [from, to].every((island) => last[island] !== link || left[island] === 0);
      if (isOpen) {
        if (count) for (const cell of cellsOf[link]) used.add(cell);
        visit(link + 1);
        if (count) for (const cell of cellsOf[link]) used.delete(cell);
      }
      left[from] += count;
      left[to] += count;
    }
  };
  visit(0);
  return found;
}

function assertFinished(puzzle: Puzzle, bridges: Bridges) {
  assert.deepEqual(
    builtOf(puzzle, bridges),
    puzzle.islands.map(({ need }) => need),
  );
  assert.equal(groupOf(puzzle, bridges, 0).size, puzzle.islands.length);
  bridges.forEach((count, link) => {
    assert.ok(count >= 0 && count <= 2);
    if (count) assert.ok(puzzle.crossings[link].every((other) => !bridges[other]));
  });
}

test('a seed always gives the same puzzle, so that links and the daily one stay as they are', () => {
  const fixture = JSON.parse(readFileSync('tests/fixtures/hashi.json', 'utf8')) as Record<
    string,
    string[]
  >;
  for (const [name, rows] of Object.entries(fixture)) {
    const [kind, seed] = name.split('/').map(Number);
    const { width, height, islands } = createPuzzle(kind, seed);
    const drawn = Array.from({ length: height }, () => new Array<string>(width).fill('.'));
    for (const { row, column, need } of islands) drawn[row][column] = String(need);
    assert.deepEqual(
      drawn.map((line) => line.join('')),
      rows,
      name,
    );
  }
  assert.equal(Object.keys(fixture).length, kinds.length * 2);
});

test('every puzzle has the right size, legal islands and a legal solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      assert.equal(puzzle.islands.length, kinds[kind].islands);
      assertFinished(puzzle, puzzle.solution);
      const taken = new Set(puzzle.islands.map(({ row, column }) => `${row},${column}`));
      for (const { row, column, need } of puzzle.islands) {
        assert.ok(row >= 0 && row < puzzle.height && column >= 0 && column < puzzle.width);
        assert.ok(need >= 1 && need <= 8);
        // A bridge needs room between two islands.
        assert.ok(!taken.has(`${row + 1},${column}`) && !taken.has(`${row},${column + 1}`));
      }
    }
  }
});

test('trying everything finds exactly one solution', () => {
  for (const kind of allKinds) {
    for (const seed of seeds.slice(0, 6)) {
      const puzzle = createPuzzle(kind, seed);
      assert.deepEqual(solutionsOf(puzzle), [[...puzzle.solution]], `${kind}/${seed}`);
    }
  }
});

test('hints alone finish every puzzle, and hard ones need the rule about groups', () => {
  for (const kind of allKinds) {
    for (const seed of seeds) {
      const puzzle = createPuzzle(kind, seed);
      const reasons = new Set<string>();
      let bridges = startBridges(puzzle);
      for (let hint = hintFor(puzzle, bridges); hint; hint = hintFor(puzzle, bridges)) {
        reasons.add(hint.reason);
        assert.ok(hint.adds.length && hint.adds.every(({ count }) => count > 0));
        bridges = applyHint(bridges, hint);
      }
      assert.ok(isSolved(puzzle, bridges));
      const isHard = kinds[kind].level === 'hard';
      assert.equal(reasons.has('group'), isHard, `${kind}/${seed}`);
      assert.equal(isSolved(puzzle, solve(puzzle, false).bridges), !isHard);
    }
  }
});

test('every hint is right from any correct state, not only from the start', () => {
  for (const kind of allKinds) {
    const puzzle = createPuzzle(kind, 5);
    for (let skip = 0; skip < 8; skip++) {
      // Some of the right bridges, as a player builds them in any order.
      const bridges = puzzle.solution.map((count, link) =>
        (link * 7 + skip) % 3 ? 0 : Math.min(count, 1 + ((link + skip) % 2)),
      );
      const step = nextStep(puzzle, bridges, true);
      assert.ok(step || isSolved(puzzle, bridges), `${kind} ${skip}`);
      for (const { link, count } of step?.adds ?? []) {
        assert.ok(bridges[link] + count <= puzzle.solution[link]);
      }
    }
  }
});

test('each reason is given for a board that shows it', () => {
  // A 4 with two neighbours needs both bridges to each.
  const all = nextStep(netFrom(['4.2', '...', '2..']), [0, 0], true);
  assert.deepEqual(all, {
    reason: 'all',
    islands: [0],
    adds: [
      { link: 0, count: 2 },
      { link: 1, count: 2 },
    ],
  });
  // A 3 with two neighbours needs at least one bridge to each.
  const threes = netFrom(['3.3', '...', '3.3']);
  assert.deepEqual(nextStep(threes, startBridges(threes), false), {
    reason: 'most',
    islands: [0],
    adds: [
      { link: 0, count: 1 },
      { link: 1, count: 1 },
    ],
  });
  // Two 1s side by side may not take each other, or the rest would be cut off.
  const pair = netFrom(['1.1', '...', '2.2']);
  const joined = startBridges(pair).with(3, 1);
  assert.equal(nextStep(pair, joined, false), null);
  assert.deepEqual(nextStep(pair, joined, true), {
    reason: 'group',
    islands: [0],
    adds: [{ link: 1, count: 1 }],
  });
  assert.deepEqual(solutionsOf(pair), [[0, 1, 1, 1]]);
});

test('a wrong bridge comes before every other hint and is taken away', () => {
  const puzzle = createPuzzle(kindOf(8, 'easy'), 3);
  const link = puzzle.solution.findIndex((count, at) => count < mostOn(puzzle, at));
  const built = startBridges(puzzle).with(link, puzzle.solution[link] + 1);
  const hint = hintFor(puzzle, built);
  assert.equal(hint?.reason, 'wrong');
  assert.deepEqual(hint?.adds, [{ link, count: -1 }]);
  assert.equal(applyHint(built, hint!)[link], puzzle.solution[link]);
});

test('building goes from none to the most that the numbers allow, and never across a bridge', () => {
  const cross = netFrom(['..2..', '.....', '2...2', '.....', '..2..']);
  const [flat] = cross.links.flatMap(({ isRow }, link) => (isRow ? [link] : []));
  const [tall] = cross.links.flatMap(({ isRow }, link) => (isRow ? [] : [link]));
  const one = cycle(cross, startBridges(cross), flat)!;
  assert.equal(one[flat], 1);
  assert.equal(cycle(cross, one, tall), null);
  const two = cycle(cross, one, flat)!;
  assert.equal(two[flat], 2);
  assert.deepEqual(cycle(cross, two, flat), startBridges(cross));
  // A 1 never takes a second bridge.
  const small = netFrom(['1.2']);
  assert.deepEqual(cycle(small, [1], 0), [0]);
  assert.throws(() => cycle(cross, one, 99), RangeError);
});

test('islands see each other only when no island lies between them', () => {
  const net = netFrom(['1.2.1']);
  assert.equal(net.links.length, 2);
  assert.equal(linkBetween(net, 0, 2), null);
  assert.equal(linkBetween(net, 0, 0), null);
  assert.equal(linkBetween(net, 1, 0), 0);
});

test('right numbers on separate groups are not a solution', () => {
  // Look for a puzzle with a second way to meet all the numbers.
  const found = seeds.some((seed) => {
    const puzzle = createPuzzle(1, seed);
    const { islands, links } = puzzle;
    const visit = (link: number, bridges: number[]): boolean => {
      if (link === links.length) return isApart(puzzle, bridges);
      const { from, to } = links[link];
      const built = builtOf(puzzle, bridges);
      for (let count = 0; count <= mostOn(puzzle, link); count++) {
        if (built[from] + count > islands[from].need || built[to] + count > islands[to].need) break;
        if (count && puzzle.crossings[link].some((other) => bridges[other])) break;
        const isPast = (island: number) => puzzle.linksOf[island].every((other) => other <= link);
        const next = bridges.with(link, count);
        const after = builtOf(puzzle, next);
        const isOpen = [from, to].every(
          (island) => !isPast(island) || after[island] === islands[island].need,
        );
        if (isOpen && visit(link + 1, next)) return true;
      }
      return false;
    };
    return visit(0, [...startBridges(puzzle)]);
  });
  assert.ok(found);
  const puzzle = createPuzzle(0, 1);
  assert.equal(isApart(puzzle, puzzle.solution), false);
  assert.equal(isApart(puzzle, startBridges(puzzle)), false);
});

test('stored bridges are read back, and impossible ones are refused', () => {
  const puzzle = createPuzzle(kindOf(10, 'hard'), 9);
  const text = packBridges(puzzle.solution);
  assert.deepEqual(unpackBridges(puzzle, text), [...puzzle.solution]);
  assert.equal(unpackBridges(puzzle, text.slice(1)), null);
  assert.equal(unpackBridges(puzzle, text.replace(/^./, '3')), null);
  const single = puzzle.links.findIndex((_, at) => mostOn(puzzle, at) === 1);
  assert.equal(unpackBridges(puzzle, packBridges(startBridges(puzzle).with(single, 2))), null);
  const link = puzzle.crossings.findIndex((others) => others.length > 0);
  const crossed = startBridges(puzzle).with(link, 1).with(puzzle.crossings[link][0], 1);
  assert.equal(unpackBridges(puzzle, packBridges(crossed)), null);
});

test('the daily puzzle is easy on weekdays, hard at the weekend, and never the same twice', () => {
  const friday = dayNumber(new Date(2026, 11, 25));
  assert.equal(dailyNumber(friday), 1);
  assert.equal(dailyNumber(friday - 10), 1);
  const week = Array.from({ length: 7 }, (_, after) => dailyPuzzleOf(friday + after).kind);
  const [easy, hard] = [kindOf(8, 'easy'), kindOf(8, 'hard')];
  assert.deepEqual(week, [easy, hard, hard, easy, easy, easy, easy]);
  const year = Array.from({ length: 366 }, (_, after) => dailyPuzzleOf(friday + after).seed);
  assert.equal(new Set(year).size, 366);
  // A clock that is far wrong still gets a puzzle.
  assert.ok(createPuzzle(dailyPuzzleOf(-5).kind, dailyPuzzleOf(-5).seed));
});

test('bad kinds and seeds are refused', () => {
  for (const kind of [-1, 6, 0.5, Number.NaN]) assert.throws(() => createPuzzle(kind, 1), RangeError);
  for (const seed of [-1, 2 ** 32, 1.5]) assert.throws(() => createPuzzle(0, seed), RangeError);
  assert.equal(hashi.kindCount, kinds.length);
});
