import type { GameState } from './rules';

/** Where the dots of each face are, on a grid of three by three. */
const faces = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

type DiceProps = { game: GameState; label: string; format: (value: number) => string };

/** The roll of this turn. Dice that are used up fade; a double shows four. */
export function Dice({ game, label, format }: DiceProps) {
  const [first, second] = game.dice;
  const isDouble = first === second;
  const shown = isDouble ? [first, first, first, first] : [first, second];
  const isUsed = (die: number, index: number) =>
    isDouble ? index >= game.left.length : !game.left.includes(die);
  return (
    <span
      className={`backgammon-dice side-${game.turn}`}
      role="img"
      aria-label={`${label}: ${format(first)}, ${format(second)}`}
      key={game.turnNumber}
    >
      {shown.map((die, index) => (
        <svg key={index} viewBox="0 0 32 32" className={isUsed(die, index) ? 'is-used' : undefined}>
          <rect x="1.5" y="1.5" width="29" height="29" rx="6" />
          {faces[die].map((spot) => (
            <circle key={spot} cx={8 + (spot % 3) * 8} cy={8 + Math.floor(spot / 3) * 8} r="2.8" />
          ))}
        </svg>
      ))}
    </span>
  );
}
