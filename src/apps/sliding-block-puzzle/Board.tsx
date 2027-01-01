import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { EXIT_ROW, RED, reachOf, SIZE, type Boat, type Hint, type Places } from './rules';

type BoardProps = {
  boats: readonly Boat[];
  places: Places;
  hint: Hint | null;
  isDone: boolean;
  label: string;
  /** The name of a boat and where it lies. */
  nameOf: (boat: number) => string;
  onSlide: (boat: number, place: number) => void;
};

/** How far each arrow key moves a boat along its line, and whether the line runs across. */
const arrows: Record<string, readonly [isAcross: boolean, by: number]> = {
  ArrowLeft: [true, -1],
  ArrowRight: [true, 1],
  ArrowUp: [false, -1],
  ArrowDown: [false, 1],
};
/** A finger that moves less than this has only tapped. */
const TAP_PX = 8;

type Drag = {
  boat: number;
  pointer: number;
  /** Where the finger came down and how wide a cell is, in pixels along the line of the boat. */
  from: number;
  /** The same point across that line. */
  beside: number;
  cell: number;
  first: number;
  last: number;
  hasMoved: boolean;
};

/** The basin with its boats. A boat follows the finger along its line and stops at the next one. */
export function Board({ boats, places, hint, isDone, label, nameOf, onSlide }: BoardProps) {
  const board = useRef<HTMLDivElement | null>(null);
  const drag = useRef<Drag | null>(null);
  /** The boat under the finger and its place, which can lie between two cells. */
  const [held, setHeld] = useState<{ boat: number; place: number } | null>(null);
  /** The pointer has done its work, so the click that follows does nothing. */
  const isSpent = useRef(false);

  // On a phone a hint can lie outside the part of the board that is on the screen.
  useEffect(() => {
    if (hint) board.current?.scrollIntoView({ block: 'nearest' });
  }, [hint]);
  // The board has changed under the finger: another puzzle, or another tab.
  useEffect(() => {
    drag.current = null;
    setHeld(null);
  }, [boats, places]);

  /** A tap sends the boat as far as it can go, to the end that was tapped when both are free. */
  function push(index: number, isFarEnd: boolean) {
    const [first, last] = reachOf(boats, places, index);
    const ends = isFarEnd ? [last, first] : [first, last];
    const place = ends.find((end) => end !== places[index]);
    if (place !== undefined) onSlide(index, place);
  }

  const along = (index: number, event: { clientX: number; clientY: number }) =>
    boats[index].isAcross ? event.clientX : event.clientY;

  const across = (index: number, event: { clientX: number; clientY: number }) =>
    boats[index].isAcross ? event.clientY : event.clientX;

  function placeUnder(now: Drag, event: { clientX: number; clientY: number }): number {
    const moved = (along(now.boat, event) - now.from) / now.cell;
    return Math.min(now.last, Math.max(now.first, places[now.boat] + moved));
  }

  function key(event: KeyboardEvent, index: number) {
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    const arrow = arrows[event.key];
    if (!arrow || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (!isDone && arrow[0] === boats[index].isAcross) onSlide(index, places[index] + arrow[1]);
  }

  const style = ({ isAcross, line, length }: Boat, place: number) =>
    ({
      '--row': isAcross ? line : place,
      '--column': isAcross ? place : line,
      '--length': length,
    }) as CSSProperties;

  return (
    <div
      ref={board}
      className={`lock-basin${isDone ? ' is-done' : ''}`}
      role="group"
      dir="ltr"
      data-early-tap="ignore"
      aria-label={label}
      style={{ '--exit': EXIT_ROW, '--size': SIZE } as CSSProperties}
    >
      <i className="lock-gate" aria-hidden="true" />
      {boats.map((boat, index) => {
        const place = held?.boat === index ? held.place : places[index];
        const classes = [
          'lock-boat',
          boat.isAcross ? 'is-across' : 'is-down',
          index === RED && 'is-red',
          boat.length === 3 && 'is-long',
          held?.boat === index && 'is-held',
          hint?.boat === index && 'is-hint',
          hint?.helps === index && 'is-helped',
        ];
        return (
          <button
            key={index}
            type="button"
            data-boat={index}
            className={classes.filter(Boolean).join(' ')}
            style={style(boat, place)}
            aria-label={nameOf(index)}
            onKeyDown={(event) => key(event, index)}
            onPointerDown={(event) => {
              if (isDone || event.button !== 0 || drag.current) return;
              const box = event.currentTarget.getBoundingClientRect();
              const [first, last] = reachOf(boats, places, index);
              const cell = (boat.isAcross ? box.width : box.height) / boat.length;
              event.currentTarget.setPointerCapture(event.pointerId);
              // Whatever becomes of this press, its click has nothing left to do.
              isSpent.current = true;
              const from = along(index, event);
              drag.current = {
                boat: index,
                pointer: event.pointerId,
                from,
                beside: across(index, event),
                cell,
                first,
                last,
                hasMoved: false,
              };
            }}
            onPointerMove={(event) => {
              const now = drag.current;
              if (now?.boat !== index || now.pointer !== event.pointerId) return;
              // A swipe across the line is no tap either: the boat stays where it is.
              const way = Math.hypot(along(index, event) - now.from, across(index, event) - now.beside);
              if (!now.hasMoved && way < TAP_PX) return;
              now.hasMoved = true;
              setHeld({ boat: index, place: placeUnder(now, event) });
            }}
            onPointerUp={(event) => {
              const now = drag.current;
              if (now?.boat !== index || now.pointer !== event.pointerId) return;
              drag.current = null;
              setHeld(null);
              isSpent.current = true;
              if (now.hasMoved) {
                onSlide(index, Math.round(placeUnder(now, event)));
                return;
              }
              const box = event.currentTarget.getBoundingClientRect();
              const middle = boat.isAcross ? box.left + box.width / 2 : box.top + box.height / 2;
              push(index, along(index, event) > middle);
            }}
            onPointerCancel={() => {
              drag.current = null;
              setHeld(null);
            }}
            onClick={(event) => {
              // Enter, Space and screen readers, which may send no pointer before the click.
              const wasSpent = isSpent.current;
              isSpent.current = false;
              if (!isDone && !(event.detail > 0 && wasSpent)) push(index, true);
            }}
          >
            <span aria-hidden="true" />
          </button>
        );
      })}
      {hint && (
        <i
          className={`lock-goal ${boats[hint.boat].isAcross ? 'is-across' : 'is-down'}`}
          style={style(boats[hint.boat], hint.to)}
          aria-hidden="true"
        />
      )}
    </div>
  );
}
