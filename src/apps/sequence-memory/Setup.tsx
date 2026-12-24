import { boards, orders, type Setup as SetupValue } from './rules';

type SetupProps = {
  setup: SetupValue;
  players: 1 | 2;
  isLocked: boolean;
  ui: Record<string, string>;
  format: (value: number) => string;
  onChange: (setup: SetupValue, players: 1 | 2) => void;
};

/** Players, board and order. All lock during a game. Two players always repeat forwards. */
export function Setup({ setup, players, isLocked, ui, format, onChange }: SetupProps) {
  return (
    <div className="sequence-setup">
      <div className="sequence-choice" role="group" aria-label={ui.player}>
        {([1, 2] as const).map((count) => (
          <button
            key={count}
            type="button"
            disabled={isLocked}
            aria-pressed={count === players}
            onClick={() => onChange(setup, count)}
          >
            {count === 1 ? ui.onePlayer : ui.twoPlayers}
          </button>
        ))}
      </div>
      <div className="sequence-choice" role="group" aria-label={ui.size} dir="ltr">
        {boards.map((board) => {
          const side = format(Math.sqrt(board));
          return (
            <button
              key={board}
              type="button"
              disabled={isLocked}
              aria-pressed={board === setup.board}
              onClick={() => onChange({ ...setup, board }, players)}
            >
              {`${side}×${side}`}
            </button>
          );
        })}
      </div>
      {players === 1 && (
        <div className="sequence-choice" role="group" aria-label={ui.order}>
          {orders.map((order) => (
            <button
              key={order}
              type="button"
              disabled={isLocked}
              aria-pressed={order === setup.order}
              onClick={() => onChange({ ...setup, order }, players)}
            >
              {ui[order]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
