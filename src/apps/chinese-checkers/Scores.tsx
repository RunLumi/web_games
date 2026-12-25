import { IconRobot } from '@tabler/icons-react';
import { layouts, readRule, scoreOf, type GameState, type Seat } from './rules';
import { Marble } from './Marble';

type ScoresProps = {
  game: GameState;
  nameOf: (seat: Seat) => string;
  isComputer?: (seat: Seat) => boolean;
  computerLabel: string;
  colorName: (seat: Seat) => string;
  format: (value: number) => string;
};

/** How many marbles each player has brought home. */
export function Scores({ game, nameOf, isComputer, computerLabel, colorName, format }: ScoresProps) {
  const { style, seats } = readRule(game.rule);
  const total = layouts[style].corners[0].length;
  return (
    <div className={`marble-score seats-${seats}`}>
      {scoreOf(game).map((home, index) => {
        const seat = (index + 1) as Seat;
        return (
          <span key={seat} className={game.status === 'playing' && game.turn === seat ? 'active' : ''}>
            <Marble seat={seat} />
            <span>
              {nameOf(seat)}
              {nameOf(seat) !== colorName(seat) && <span className="sr-only"> ({colorName(seat)})</span>}
            </span>
            <strong>
              {isComputer?.(seat) && <IconRobot size={16} role="img" aria-label={computerLabel} />}
              {format(home)}/{format(total)}
            </strong>
          </span>
        );
      })}
    </div>
  );
}
