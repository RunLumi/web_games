import { orders, sizes, type Setup as SetupValue } from './rules';

type SetupProps = {
  setup: SetupValue;
  isLocked: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onChange: (setup: SetupValue) => void;
};

/** The size and the order. Both lock while the clock runs. */
export function Setup({ setup, isLocked, ui, format, onChange }: SetupProps) {
  const last = format(setup.size ** 2);
  const names = {
    up: `${format(1)} → ${last}`,
    down: `${last} → ${format(1)}`,
    redBlack: ui.redBlack,
  };
  return (
    <div className="schulte-setup">
      <div className="schulte-choice" role="group" aria-label={ui.size} dir="ltr">
        {sizes.map((size) => (
          <button
            key={size}
            type="button"
            disabled={isLocked}
            aria-pressed={size === setup.size}
            onClick={() => onChange({ ...setup, size })}
          >
            {`${format(size)}×${format(size)}`}
          </button>
        ))}
      </div>
      <div className="schulte-choice" role="group" aria-label={ui.order}>
        {orders.map((order) => (
          <button
            key={order}
            type="button"
            disabled={isLocked}
            aria-pressed={order === setup.order}
            onClick={() => onChange({ ...setup, order })}
          >
            {order === 'redBlack' ? names[order] : <span dir="ltr">{names[order]}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
