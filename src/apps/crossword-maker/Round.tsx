import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconBackspace, IconBulb, IconPrinter } from '@tabler/icons-react';
import { Board } from './Board';
import { Clue } from './Clue';
import { Sheet } from './Sheet';
import type { Focus } from './puzzle';
import { isFull, isTurnedFor, keysFor, withLetter, type Entry, type Marks, type Puzzle } from './rules';
import { squaresOf } from './squares';

type RoundProps = {
  puzzle: Puzzle;
  title: string;
  marks: Marks;
  isDone: boolean;
  isReady: boolean;
  /** The language whose letters the puzzle has. */
  lang: string;
  ui: Record<string, string>;
  format: (value: number) => string;
  /** Tells the rules which word a hint is for. */
  focus: Focus;
  readMarks: () => Marks;
  onMark: (marks: Marks) => void;
  onHint: () => void;
  /** What stands below the board once every letter is right. */
  result: ReactNode;
};
type Place = { cell: number; isDown: boolean };

const firstPlace = ({ entries }: Puzzle): Place => ({
  cell: entries[0].cells[0],
  isDown: entries[0].isDown,
});

/** The word in this direction through a square, or the other one when only that runs there. */
function entryAt({ entries }: Puzzle, { cell, isDown }: Place): Entry {
  const through = entries.filter(({ cells }) => cells.includes(cell));
  return through.find((entry) => entry.isDown === isDown) ?? through[0];
}

/** One board with its clues, for the ready puzzles and for people's own. */
export function Round(props: RoundProps) {
  const { puzzle, title, marks, isDone, isReady, lang, ui, format, focus } = props;
  const { readMarks, onMark, onHint, result } = props;
  const { width, entries } = puzzle;
  const [place, setPlace] = useState<Place>(() => firstPlace(puzzle));
  const [given, setGiven] = useState<number | null>(null);
  /** What the last move did, for players who cannot see it. */
  const [news, setNews] = useState('');
  const root = useRef<HTMLDivElement | null>(null);
  const end = useRef<HTMLDivElement | null>(null);
  // Keys can come faster than the screen is drawn, so they are played on the ref.
  const now = useRef(place);

  // A new puzzle can be on the screen for one drawing before the effect below has run.
  const isHere = puzzle.cells[place.cell] !== null && place.cell < puzzle.cells.length;
  const at = isHere ? place : firstPlace(puzzle);
  const entry = entryAt(puzzle, at);
  // A hint helps with the chosen square first, then with the rest of its word.
  focus.current = [at.cell, ...entry.cells];

  function go(next: Place) {
    const { isDown } = entryAt(puzzle, next);
    now.current = { cell: next.cell, isDown };
    setPlace(now.current);
    setGiven(null);
  }
  const shownPuzzle = useRef(puzzle);
  useEffect(() => {
    if (shownPuzzle.current === puzzle) return;
    shownPuzzle.current = puzzle;
    go(firstPlace(puzzle));
    setNews('');
  }, [puzzle]);

  // The keys go away at the end, so the focus moves on to the result.
  const wasDone = useRef(isDone);
  const shown = useRef(puzzle);
  useEffect(() => {
    const isNew = isDone && !wasDone.current && shown.current === puzzle;
    wasDone.current = isDone;
    shown.current = puzzle;
    if (!isNew) return;
    // The press that finished the puzzle still has to focus its button; the result comes after it.
    const timer = window.setTimeout(() => {
      end.current?.focus({ preventScroll: true });
      end.current?.scrollIntoView({ block: 'nearest' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isDone, puzzle]);

  /** After a letter: the next empty square of the word, or the next word that is not full. */
  function advance(after: Marks) {
    const word = entryAt(puzzle, now.current);
    const from = word.cells.indexOf(now.current.cell);
    const isOpen = (cell: number) => !after[cell];
    const inWord = word.cells.slice(from + 1).find(isOpen) ?? word.cells.find(isOpen);
    if (inWord !== undefined) {
      go({ cell: inWord, isDown: word.isDown });
      return;
    }
    const index = entries.indexOf(word);
    const next = [...entries.slice(index + 1), ...entries.slice(0, index)].find(({ cells }) =>
      cells.some(isOpen),
    );
    if (next) go({ cell: next.cells.find(isOpen)!, isDown: next.isDown });
  }

  function type(letter: string) {
    if (isDone) return;
    const after = withLetter(readMarks(), now.current.cell, letter);
    setNews(letter);
    onMark(after);
    advance(after);
  }

  function erase() {
    if (isDone) return;
    const before = readMarks();
    const { cell, isDown } = now.current;
    if (before[cell]) {
      setGiven(null);
      onMark(withLetter(before, cell, ''));
      return;
    }
    const { cells } = entryAt(puzzle, now.current);
    const back = cells[cells.indexOf(cell) - 1];
    if (back === undefined) return;
    if (before[back]) onMark(withLetter(before, back, ''));
    go({ cell: back, isDown });
  }

  function tap(cell: number) {
    const isSame = cell === now.current.cell;
    go({ cell, isDown: isSame ? !now.current.isDown : now.current.isDown });
  }

  function move({ down, along }: { down: number; along: number }) {
    const { cell } = now.current;
    let [row, column] = [Math.floor(cell / width) + down, (cell % width) + along];
    while (row >= 0 && row < puzzle.height && column >= 0 && column < width) {
      const next = row * width + column;
      if (puzzle.cells[next] !== null) {
        go({ cell: next, isDown: down !== 0 });
        return;
      }
      row += down;
      column += along;
    }
  }

  function hint() {
    const before = readMarks();
    onHint();
    const after = readMarks();
    const cell = after.findIndex((letter, index) => letter !== before[index]);
    if (cell < 0) return;
    const word = entryAt(puzzle, now.current);
    go({ cell, isDown: word.isDown });
    setGiven(cell);
    setNews(after[cell]);
  }

  // A keyboard works without choosing a square first. Only what this puzzle can use is taken.
  const play = useRef({ type, erase });
  play.current = { type, erase };
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const { target } = event;
      const isOurs =
        target === document.body || (target instanceof Node && root.current?.contains(target));
      if (!isOurs) return;
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        play.current.erase();
        return;
      }
      if ([...event.key].length !== 1) return;
      const letters = squaresOf(event.key, lang);
      if (letters.length !== 1) return;
      event.preventDefault();
      play.current.type(letters[0]);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [lang]);

  const isWrong = !isDone && isFull(puzzle, marks);
  const lists = [
    { name: ui.across, isDown: false },
    { name: ui.down, isDown: true },
  ];
  return (
    <div className="pool-round" ref={root}>
      <p className="pool-title">
        <strong dir="auto">{title}</strong>
      </p>
      <Board
        puzzle={puzzle}
        marks={marks}
        cell={at.cell}
        entry={entry}
        given={given}
        isDone={isDone}
        ui={ui}
        format={format}
        onTap={tap}
        onMove={move}
      />
      {isDone ? (
        <div className="pool-result" ref={end} tabIndex={-1}>
          {result}
        </div>
      ) : (
        <div className="pool-pad">
          <p className={`pool-now${isWrong ? ' is-wrong' : ''}`}>
            {isWrong ? (
              ui.someWrong
            ) : (
              <>
                <b>
                  {format(entry.number)} {entry.isDown ? ui.down : ui.across}
                </b>{' '}
                <Clue text={entry.clue} /> <span>({format(entry.letters.length)})</span>
              </>
            )}
          </p>
          <div
            className="pool-keys"
            role="group"
            aria-label={ui.letters}
            dir={isTurnedFor(puzzle) ? 'rtl' : 'ltr'}
            data-early-tap="ignore"
          >
            {keysFor(puzzle, entry).map((letter) => (
              <button key={letter} type="button" data-key={letter} onClick={() => type(letter)}>
                {letter}
              </button>
            ))}
            <button type="button" className="is-delete" aria-label={ui.deleteLetter} onClick={erase}>
              <IconBackspace size={24} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
      <span className="pool-said sr-only" role="status">
        {isWrong ? ui.someWrong : news}
      </span>
      <div className="pool-actions">
        {!isDone && (
          <button className="pool-button is-main" type="button" data-early-tap="ignore" onClick={hint}>
            <IconBulb size={20} aria-hidden="true" />
            <span>{ui.hint}</span>
          </button>
        )}
        <button
          className="pool-button"
          type="button"
          data-early-tap="ignore"
          onClick={() => window.print()}
        >
          <IconPrinter size={20} aria-hidden="true" />
          <span>{ui.print}</span>
        </button>
      </div>
      <div className="pool-clues">
        {lists.map(({ name, isDown }) => {
          const words = entries.filter((one) => one.isDown === isDown);
          return (
            words.length > 0 && (
              <section key={name}>
                <h3>{name}</h3>
                <ol>
                  {words.map((one) => (
                    <li key={one.number}>
                      <button
                        type="button"
                        data-clue={`${one.number}${isDown ? 'd' : 'a'}`}
                        className={one.cells.every((cell) => marks[cell]) ? 'is-full' : ''}
                        aria-current={!isDone && one === entry}
                        onClick={() =>
                          go({ cell: one.cells.find((cell) => !marks[cell]) ?? one.cells[0], isDown })
                        }
                      >
                        <b>{format(one.number)}</b>
                        <Clue text={one.clue} />
                        <span>({format(one.letters.length)})</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            )
          );
        })}
      </div>
      {isReady && <Sheet puzzle={puzzle} title={title} ui={ui} lang={lang} format={format} />}
    </div>
  );
}
