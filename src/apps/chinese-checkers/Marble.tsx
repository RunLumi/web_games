import type { Seat } from './layout';

/** Every seat has its own sign as well as its own color. */
const signs: Readonly<Record<Seat, string>> = {
  1: 'M50 36a14 14 0 1 0 0 28a14 14 0 1 0 0-28z',
  2: 'M50 28a22 22 0 1 0 0 44a22 22 0 1 0 0-44zm0 11a11 11 0 1 1 0 22a11 11 0 1 1 0-22z',
  3: 'M50 27L72 66H28z',
  4: 'M43 28h14v15h15v14H57v15H43V57H28V43h15z',
  5: 'M33 33h34v34H33z',
  6: 'M27 42h46v16H27z',
};

export const Marble = ({ seat }: { seat: Seat }) => (
  <svg className={`marble-ball seat-${seat}`} viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="46" />
    <path d={signs[seat]} fillRule="evenodd" />
  </svg>
);
