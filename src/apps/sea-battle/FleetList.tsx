import { ruleSets, type Rule } from './rules';

type FleetListProps = {
  rule: Rule;
  /** Lengths of the ships still afloat. */
  afloat: readonly number[];
  label: string;
  format: (value: number) => string;
};

/** One small ship for each in the fleet; sunk ones are struck through. */
export function FleetList({ rule, afloat, label, format }: FleetListProps) {
  const { ships } = ruleSets[rule];
  return (
    <span
      className="sea-fleet"
      role="img"
      aria-label={`${label}: ${afloat.map(format).join(', ') || format(0)}`}
    >
      {ships.map((length, index) => {
        const place = ships.slice(0, index).filter((other) => other === length).length;
        const isAfloat = place < afloat.filter((other) => other === length).length;
        return (
          <i key={index} className={isAfloat ? '' : 'is-sunk'}>
            {Array.from({ length }, (_, part) => (
              <b key={part} />
            ))}
          </i>
        );
      })}
    </span>
  );
}
