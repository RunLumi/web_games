import { groupOf, isBlocked, MOST, type Bridges, type Net } from './rules.ts';

export type Step = {
  /**
   * all: the island needs every bridge it can still get. most: its other directions have too
   * little room. group: any other way would cut some islands off.
   */
  reason: 'all' | 'most' | 'group';
  /** The islands that the reason is about. */
  islands: readonly number[];
  adds: readonly { link: number; count: number }[];
};

/** Everything a player can see: what each island still needs and where bridges still fit. */
function look(net: Net, bridges: Bridges) {
  const left = net.islands.map(
    ({ need }, island) => need - net.linksOf[island].reduce((sum, link) => sum + bridges[link], 0),
  );
  const room = net.links.map(({ from, to }, link) =>
    isBlocked(net, bridges, link)
      ? 0
      : Math.max(0, Math.min(MOST - bridges[link], left[from], left[to])),
  );
  return { left, room };
}
type Seen = ReturnType<typeof look>;

const add = (bridges: Bridges, links: readonly number[], counts: readonly number[]): Bridges =>
  bridges.map((count, link) => {
    const at = links.indexOf(link);
    return at < 0 ? count : count + counts[at];
  });

/** After these bridges a group would be complete while other islands are still outside. */
function cutsOff(net: Net, before: Bridges, after: Bridges, left: Seen['left'], island: number) {
  const group = groupOf(net, after, island);
  if (group.size === net.islands.length) return false;
  let open = 0;
  for (const one of group) {
    open += left[one];
    for (const link of net.linksOf[one]) open -= after[link] - before[link];
  }
  return open === 0;
}

/** Steps that need only the number of one island and the room around it. */
function islandStep(net: Net, { left, room }: Seen): Step | null {
  let most: Step | null = null;
  for (let island = 0; island < net.islands.length; island++) {
    if (left[island] <= 0) continue;
    const links = net.linksOf[island].filter((link) => room[link]);
    const total = links.reduce((sum, link) => sum + room[link], 0);
    if (total === left[island]) {
      const adds = links.map((link) => ({ link, count: room[link] }));
      return { reason: 'all', islands: [island], adds };
    }
    if (most) continue;
    const adds = links.flatMap((link) => {
      const count = left[island] - (total - room[link]);
      return count > 0 ? [{ link, count }] : [];
    });
    if (adds.length) most = { reason: 'most', islands: [island], adds };
  }
  return most;
}

/** Every way to give the island its last bridges, one list of counts for each way. */
function waysOf(rooms: readonly number[], left: number): readonly (readonly number[])[] {
  if (!rooms.length) return left ? [] : [[]];
  const [room, ...rest] = rooms;
  return Array.from({ length: Math.min(room, left) + 1 }, (_, count) =>
    waysOf(rest, left - count).map((way) => [count, ...way]),
  ).flat();
}

/** Steps that also use the rule that all islands must be joined. */
function groupStep(net: Net, bridges: Bridges, { left, room }: Seen): Step | null {
  const seen = new Set<number>();
  for (let island = 0; island < net.islands.length; island++) {
    if (seen.has(island)) continue;
    const group = groupOf(net, bridges, island);
    for (const one of group) seen.add(one);
    if (group.size === net.islands.length) return null;
    const ways = [...group].flatMap((one) =>
      net.linksOf[one].filter((link) => {
        const { from, to } = net.links[link];
        return room[link] && group.has(from) !== group.has(to);
      }),
    );
    if (ways.length === 1) {
      return { reason: 'group', islands: [...group], adds: [{ link: ways[0], count: 1 }] };
    }
  }
  for (let island = 0; island < net.islands.length; island++) {
    if (left[island] <= 0) continue;
    const links = net.linksOf[island].filter((link) => room[link]);
    const ways = waysOf(
      links.map((link) => room[link]),
      left[island],
    ).filter((way) => !cutsOff(net, bridges, add(bridges, links, way), left, island));
    if (!ways.length) continue;
    const adds = links.flatMap((link, at) => {
      const count = Math.min(...ways.map((way) => way[at]));
      return count > 0 ? [{ link, count }] : [];
    });
    if (adds.length) return { reason: 'group', islands: [island], adds };
  }
  return null;
}

/** The simplest next deduction from correct bridges, or null when only a guess would help. */
export function nextStep(net: Net, bridges: Bridges, withGroups: boolean): Step | null {
  const seen = look(net, bridges);
  return islandStep(net, seen) ?? (withGroups ? groupStep(net, bridges, seen) : null);
}

/**
 * Go as far as the numbers of single islands lead. The same steps as `islandStep`, all in one
 * array, because the generator does this thousands of times.
 */
function settleIslands(net: Net, from: Bridges): Bridges {
  const bridges = [...from];
  const left = [...look(net, from).left];
  const roomOn = (link: number) => {
    const { from: one, to: two } = net.links[link];
    const room = Math.min(MOST - bridges[link], left[one], left[two]);
    return room > 0 && !isBlocked(net, bridges, link) ? room : 0;
  };
  for (let isChanged = true; isChanged;) {
    isChanged = false;
    for (let island = 0; island < left.length; island++) {
      if (left[island] <= 0) continue;
      const links = net.linksOf[island];
      const rooms = links.map(roomOn);
      const spare = rooms.reduce((sum, room) => sum + room, 0) - left[island];
      links.forEach((link, at) => {
        const count = rooms[at] - spare;
        if (count <= 0) return;
        bridges[link] += count;
        left[net.links[link].from] -= count;
        left[net.links[link].to] -= count;
        isChanged = true;
      });
    }
  }
  return bridges;
}

/** Go as far as thinking leads. Each bridge is certain, so a finished puzzle has one solution. */
export function solve(net: Net, withGroups: boolean): { bridges: Bridges; groupSteps: number } {
  let bridges = settleIslands(net, new Array<number>(net.links.length).fill(0));
  for (let groupSteps = 0; ; groupSteps++) {
    const step = withGroups ? groupStep(net, bridges, look(net, bridges)) : null;
    if (!step) return { bridges, groupSteps };
    const { adds } = step;
    bridges = settleIslands(
      net,
      add(
        bridges,
        adds.map(({ link }) => link),
        adds.map(({ count }) => count),
      ),
    );
  }
}
