import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { moveShip, ruleSets, turnShip, type Fleet, type Rule } from './rules';
import { arrows, shipArea, shipName } from './Sea';

type PlacementProps = {
  rule: Rule;
  fleet: Fleet;
  label: string;
  format: (value: number) => string;
  onChange: (fleet: Fleet) => void;
};

type Drag = {
  index: number;
  pointer: number;
  /** The square of the ship under the finger. */
  grip: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  isMoving: boolean;
};

/** A finger that moves less than this has tapped. */
const TAP_PX = 8;

/** The player's own sea before the game: drag a ship to move it, tap it to turn it. */
export function Placement({ rule, fleet, label, format, onChange }: PlacementProps) {
  const { size } = ruleSets[rule];
  const board = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  /** Where the ship that just moved lies now, for screen readers. */
  const [news, setNews] = useState('');

  const squareSize = () => (board.current?.clientWidth || size) / size;
  const squaresMoved = ({ x, y }: Drag) =>
    [Math.round(y / squareSize()), Math.round(x / squareSize())] as const;

  function place(changed: Fleet, index: number) {
    onChange(changed);
    setNews(shipName(changed[index], size, format));
  }

  function turn(index: number, around: number) {
    const turned = turnShip(rule, fleet, index, around);
    if (turned) place(turned, index);
  }

  function pressPointer(event: PointerEvent<HTMLButtonElement>, index: number) {
    // The pointer that started a drag keeps it; a second finger or button is ignored.
    if (event.button !== 0 || drag) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const box = board.current!.getBoundingClientRect();
    const row = Math.floor((event.clientY - box.top) / squareSize());
    const column = Math.floor((event.clientX - box.left) / squareSize());
    setDrag({
      index,
      pointer: event.pointerId,
      grip: row * size + column,
      startX: event.clientX,
      startY: event.clientY,
      x: 0,
      y: 0,
      isMoving: false,
    });
  }

  function movePointer(event: PointerEvent) {
    if (event.pointerId !== drag?.pointer) return;
    const [x, y] = [event.clientX - drag.startX, event.clientY - drag.startY];
    setDrag({ ...drag, x, y, isMoving: drag.isMoving || Math.hypot(x, y) > TAP_PX });
  }

  function releasePointer(event: PointerEvent) {
    if (event.pointerId !== drag?.pointer) return;
    setDrag(null);
    if (!drag.isMoving) {
      turn(drag.index, drag.grip);
      return;
    }
    const moved = moveShip(rule, fleet, drag.index, ...squaresMoved(drag));
    if (moved) place(moved, drag.index);
  }

  function pressKey(event: KeyboardEvent, index: number) {
    const step = arrows[event.key];
    if (!step) return;
    event.preventDefault();
    // Other ships in the way are jumped over.
    for (let distance = 1; distance < size; distance++) {
      const moved = moveShip(rule, fleet, index, step[0] * distance, step[1] * distance);
      if (moved) {
        place(moved, index);
        return;
      }
    }
  }

  return (
    <>
      <div
        ref={board}
        className="sea-board is-placing"
        style={{ '--size': size } as CSSProperties}
        role="group"
        aria-label={label}
        data-early-tap="ignore"
      >
        {fleet.map((ship, index) => {
          const isHeld = drag?.index === index && drag.isMoving;
          const isWrong = isHeld && !moveShip(rule, fleet, index, ...squaresMoved(drag));
          return (
            <button
              key={index}
              type="button"
              data-ship={index}
              className={`sea-ship${isHeld ? ' is-held' : ''}${isWrong ? ' is-wrong' : ''}`}
              style={{
                ...shipArea(ship, size),
                ...(isHeld ? { transform: `translate(${drag.x}px, ${drag.y}px)` } : {}),
              }}
              aria-label={shipName(ship, size, format)}
              onPointerDown={(event) => pressPointer(event, index)}
              onPointerMove={movePointer}
              onPointerUp={releasePointer}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(event) => pressKey(event, index)}
              onClick={(event) => {
                // A tap was handled when the finger left; only keys and assistive tools have no detail.
                if (event.detail === 0) turn(index, ship[0]);
              }}
            />
          );
        })}
      </div>
      <span className="sr-only" role="status">
        {news}
      </span>
    </>
  );
}
