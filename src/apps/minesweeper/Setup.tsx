import { levels, shapes, sizes, type Setup as SetupValue } from './rules';

type SetupProps = {
  setup: SetupValue;
  /** False while the daily board is open, which has its own size and level. */
  isCurrent: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onChange: (setup: SetupValue) => void;
};

/** The size and the level of the next board. */
export function Setup({ setup, isCurrent, ui, format, onChange }: SetupProps) {
  return (
    <div className="leaf-setup">
      <div className="leaf-choice" role="group" aria-label={ui.size} dir="ltr">
        {sizes.map((size) => (
          <button
            key={size}
            type="button"
            data-size-choice={size}
            aria-pressed={isCurrent && size === setup.size}
            onClick={() => onChange({ ...setup, size })}
          >
            {`${format(shapes[size].columns)}×${format(shapes[size].rows)}`}
          </button>
        ))}
      </div>
      <div className="leaf-choice" role="group" aria-label={ui.level}>
        {levels.map((level) => (
          <button
            key={level}
            type="button"
            aria-pressed={isCurrent && level === setup.level}
            onClick={() => onChange({ ...setup, level })}
          >
            {ui[level]}
          </button>
        ))}
      </div>
    </div>
  );
}
