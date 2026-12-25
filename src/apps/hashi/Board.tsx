import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import {
  builtOf,
  isBlocked,
  linkBetween,
  type Bridges,
  type Hint,
  type Link,
  type Puzzle,
} from './rules';

type BoardProps = {
  puzzle: Puzzle;
  bridges: Bridges;
  hint: Hint | null;
  isDone: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onBuild: (link: number) => void;
};
type Point = { x: number; y: number };
type Drag = { id: number; from: number; start: Point; link: number | null };

/** All distances are in cells. A finger closer than this to an island means the island. */
const ISLAND_REACH = 0.62;
const LINK_REACH = 0.5;
/** A finger that moved further than this from an island points to a neighbour. */
const DRAG_START = 0.45;
/** Two bridges lie this far from the middle of their link. */
const APART = 0.12;

/** The lake with its islands. It is one Tab stop; the arrow keys go from island to island. */
export function Board({ puzzle, bridges, hint, isDone, ui, format, onBuild }: BoardProps) {
  const { width, height, islands, links, linksOf } = puzzle;
  const [current, setCurrent] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const lake = useRef<HTMLDivElement | null>(null);
  /** The pointer has done its work, so the click that follows does nothing. */
  const isSpent = useRef(false);
  const at = current < islands.length ? current : 0;
  const built = useMemo(() => builtOf(puzzle, bridges), [puzzle, bridges]);

  const follow = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  // Another puzzle ends whatever was going on.
  useEffect(() => {
    follow(null);
    setChosen(null);
  }, [puzzle]);
  useEffect(() => {
    if (isDone) setChosen(null);
  }, [isDone]);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (!hint) return;
    lake.current
      ?.querySelector(`[data-island="${hint.islands[0]}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [hint]);

  function pointOf({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const box = lake.current!.getBoundingClientRect();
    return {
      x: ((clientX - box.left) / box.width) * width,
      y: ((clientY - box.top) / box.height) * height,
    };
  }

  const middleOf = (island: number): Point => ({
    x: islands[island].column + 0.5,
    y: islands[island].row + 0.5,
  });
  const distance = (one: Point, two: Point) => Math.hypot(one.x - two.x, one.y - two.y);

  function islandAt(point: Point): number | null {
    const near = islands.findIndex((_, one) => distance(point, middleOf(one)) < ISLAND_REACH);
    return near < 0 ? null : near;
  }

  /** The place for a bridge under a point. Where two cross, one that can be built comes first. */
  function linkAt(point: Point): number | null {
    const found = links.flatMap(({ from, to, isRow }, link) => {
      const [start, end] = [middleOf(from), middleOf(to)];
      const [along, first, last, off] = isRow
        ? [point.x, start.x, end.x, Math.abs(point.y - start.y)]
        : [point.y, start.y, end.y, Math.abs(point.x - start.x)];
      if (along < first || along > last || off > LINK_REACH) return [];
      return [{ link, off: off + (isBlocked(puzzle, bridges, link) ? 1 : 0) }];
    });
    return found.toSorted((a, b) => a.off - b.off)[0]?.link ?? null;
  }

  /** The link that leaves an island in the direction in which the distance is larger. */
  function linkTowards(island: number, right: number, down: number): number | null {
    const isRow = Math.abs(right) >= Math.abs(down);
    const isForward = (isRow ? right : down) > 0;
    const leaves = (link: Link) => link.isRow === isRow && (isForward ? link.from : link.to) === island;
    return linksOf[island].find((link) => leaves(links[link])) ?? null;
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    // A second finger changes nothing about the first one.
    if (!event.isPrimary || dragRef.current) return;
    isSpent.current = false;
    if (isDone || event.button !== 0) return;
    if (!(event.target as Element).closest('[data-island]')) return;
    const start = pointOf(event);
    const from = islandAt(start);
    if (from === null) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    follow({ id: event.pointerId, from, start, link: null });
  }

  function move(event: PointerEvent) {
    const now = dragRef.current;
    if (now?.id !== event.pointerId) return;
    const point = pointOf(event);
    const [right, down] = [point.x - now.start.x, point.y - now.start.y];
    const isFar = Math.hypot(right, down) > DRAG_START;
    // A finger that went away and came back has changed its mind.
    if (isFar) isSpent.current = true;
    const link = isFar ? linkTowards(now.from, right, down) : null;
    if (link !== now.link) follow({ ...now, link });
  }

  function lift(event: PointerEvent) {
    const now = dragRef.current;
    if (now?.id !== event.pointerId) return;
    follow(null);
    if (event.type !== 'pointerup' || now.link === null) return;
    setChosen(null);
    onBuild(now.link);
  }

  /** The first island is chosen, and a second one that it sees gets the bridge. */
  function choose(island: number) {
    const link = chosen === null ? null : linkBetween(puzzle, chosen, island);
    if (link === null) {
      setChosen(chosen === island ? null : island);
      return;
    }
    setChosen(null);
    onBuild(link);
  }

  /** Taps, keys and screen readers. */
  function click(event: MouseEvent) {
    const isPointer = event.detail > 0;
    if (isDone || (isPointer && isSpent.current)) return;
    if (!isPointer) {
      const button = (event.target as Element).closest<HTMLElement>('[data-island]');
      if (button) choose(Number(button.dataset.island));
      return;
    }
    // Phones move a near miss to a button; the finger itself says what was meant.
    const point = pointOf(event);
    const island = islandAt(point);
    if (island !== null) {
      choose(island);
      return;
    }
    setChosen(null);
    const link = linkAt(point);
    if (link !== null) onBuild(link);
  }

  function key(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Escape' && chosen !== null) {
      event.preventDefault();
      setChosen(null);
      return;
    }
    const [right, down] = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    }[event.key] ?? [0, 0];
    if (!right && !down) return;
    event.preventDefault();
    const link = linkTowards(at, right, down);
    if (link === null) return;
    if (event.shiftKey) {
      if (!isDone && !event.repeat) onBuild(link);
      return;
    }
    const { from, to } = links[link];
    lake.current?.querySelector<HTMLElement>(`[data-island="${from === at ? to : from}"]`)?.focus();
  }

  const hinted = new Map(hint?.adds.map(({ link, count }) => [link, count]));

  /** The lines for one link, from the edge of one island to the edge of the other. */
  function planks(link: number, count: number, name: string, first = 0) {
    const { from, to, isRow } = links[link];
    const [start, end] = [middleOf(from), middleOf(to)];
    const total = first + count;
    return Array.from({ length: count }, (_, index) => {
      const shift = total === 1 ? 0 : (first + index) * 2 * APART - APART;
      const [x, y] = isRow ? [0, shift] : [shift, 0];
      return (
        <line
          key={`${name}-${link}-${first + index}`}
          className={name}
          x1={start.x + x}
          y1={start.y + y}
          x2={end.x + x}
          y2={end.y + y}
        />
      );
    });
  }

  function linesOf(link: number) {
    const count = bridges[link];
    const change = hinted.get(link) ?? 0;
    if (change < 0) return planks(link, count, 'lake-bridge is-wrong');
    if (!change) return planks(link, count, 'lake-bridge');
    // With a hinted second bridge, the first one already moves aside to make room.
    const old = planks(link, count + change, 'lake-bridge').slice(0, count);
    return [...old, ...planks(link, change, 'lake-bridge is-hint', count)];
  }

  const placeOf = (island: number) =>
    `${ui.row} ${format(islands[island].row + 1)}, ${ui.column} ${format(islands[island].column + 1)}`;
  /** The islands that this one can be joined to, with the bridges there, for screen readers. */
  const waysOf = (island: number) =>
    linksOf[island]
      .filter((link) => !isBlocked(puzzle, bridges, link))
      .map((link) => {
        const { from, to } = links[link];
        return `${placeOf(from === island ? to : from)}: ${format(bridges[link])}`;
      })
      .join('; ');

  const pointed = drag?.link ?? null;
  const open = chosen === null ? [] : linksOf[chosen];

  return (
    <div
      ref={lake}
      className={`lake-board${isDone ? ' is-done' : ''}`}
      role="group"
      aria-label={ui.boardLabel}
      dir="ltr"
      style={{ '--across': width, '--down': height } as CSSProperties}
      data-early-tap="ignore"
      onKeyDown={key}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={lift}
      onPointerCancel={lift}
      onClick={click}
    >
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {open
          .filter((link) => !isBlocked(puzzle, bridges, link))
          .map((link) => planks(link, 1, 'lake-way'))}
        {links.map((_, link) => linesOf(link))}
        {pointed !== null && planks(pointed, 1, 'lake-way is-pointed')}
      </svg>
      {islands.map(({ row, column, need }, island) => {
        const classes = [
          'lake-island',
          built[island] === need && 'is-met',
          built[island] > need && 'is-over',
          chosen === island && 'is-chosen',
          hint?.islands.includes(island) && 'is-because',
        ];
        return (
          <button
            key={island}
            type="button"
            data-island={island}
            className={classes.filter(Boolean).join(' ')}
            style={{ '--row': row, '--column': column } as CSSProperties}
            tabIndex={island === at ? 0 : -1}
            aria-pressed={chosen === island}
            aria-label={`${placeOf(island)}. ${ui.bridges}: ${format(built[island])} / ${format(need)}`}
            aria-description={waysOf(island)}
            onFocus={() => setCurrent(island)}
          >
            <span>{format(need)}</span>
          </button>
        );
      })}
    </div>
  );
}
