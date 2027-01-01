import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconBulb, IconPrinter } from '@tabler/icons-react';
import { Board, PENS } from './Board';
import { Sheet } from './Sheet';
import { find, type Hint, type Line, type Marks, type Puzzle } from './rules';

type RoundProps = {
  puzzle: Puzzle;
  title: string;
  marks: Marks;
  hint: Hint | null;
  isDone: boolean;
  isReady: boolean;
  lang: string;
  ui: Record<string, string>;
  format: (value: number) => string;
  readMarks: () => Marks;
  onMark: (marks: Marks) => void;
  onHint: () => void;
  /** What stands below the board once every word is found. */
  result: ReactNode;
};

/** One board with its words, for the ready puzzles and for people's own. */
export function Round(props: RoundProps) {
  const { puzzle, title, marks, hint, isDone, isReady, lang, ui, format } = props;
  const { readMarks, onMark, onHint, result } = props;
  const [read, setRead] = useState('');
  const [isMiss, setIsMiss] = useState(false);
  /** What the last move did, for players who cannot see it. */
  const [news, setNews] = useState('');
  const end = useRef<HTMLDivElement | null>(null);
  const pens = new Map(marks.map(({ word }) => [word, word % PENS]));

  useEffect(() => {
    setRead('');
    setNews('');
    setIsMiss(false);
  }, [puzzle]);

  // The Hint button goes away at the end, so the focus moves on to the result.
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

  const count = (found: number) => `${format(found)}/${format(puzzle.entries.length)}`;
  function mark(line: Line) {
    const before = readMarks();
    const after = find(puzzle, before, line);
    setIsMiss(!after);
    if (!after) {
      // The same text twice in a row would not be read out again.
      setNews((old) => (old === ui.notWord ? `${ui.notWord}\u00a0` : ui.notWord));
      return;
    }
    setNews(`${puzzle.entries[after.at(-1)!.word].text}. ${ui.foundWords}: ${count(after.length)}`);
    onMark(after);
  }

  const wanted = hint && puzzle.entries[hint.word].text;
  return (
    <div className="seek-round">
      <div className="seek-play">
        <p className={`seek-line${read ? ' is-read' : ''}`} dir="auto">
          {read ||
            (wanted ? (
              <>
                <strong>{wanted}</strong>: {ui.hintText}
              </>
            ) : isMiss ? (
              ui.notWord
            ) : isDone ? (
              ''
            ) : (
              ui.tapHint
            ))}
        </p>
        <div className="seek-stage">
          <Board
            puzzle={puzzle}
            marks={marks}
            hint={hint}
            isDone={isDone}
            ui={ui}
            format={format}
            onLine={mark}
            onRead={setRead}
          />
        </div>
      </div>
      <div className="seek-side">
        <p className="seek-title">
          <strong dir="auto">{title}</strong>
          <span dir="ltr" role="img" aria-label={`${ui.foundWords}: ${count(marks.length)}`}>
            {count(marks.length)}
          </span>
        </p>
        <ul className="seek-words" aria-label={ui.words} dir="auto">
          {puzzle.entries.map(({ text }, word) => (
            <li
              key={text}
              className={`${pens.has(word) ? `is-found is-pen-${pens.get(word)}` : ''}${hint?.word === word ? ' is-wanted' : ''}`}
            >
              {pens.has(word) && '✓ '}
              <span dir="auto">{text}</span>
            </li>
          ))}
        </ul>
        {isDone && (
          <div className="seek-result" ref={end} tabIndex={-1}>
            {result}
          </div>
        )}
        <span className="seek-said sr-only" role="status">
          {wanted
            ? `${wanted}: ${ui.hintText} ${ui.row} ${format(Math.floor(hint.line[0] / puzzle.size) + 1)}, ${ui.column} ${format((hint.line[0] % puzzle.size) + 1)}`
            : news}
        </span>
        <div className="seek-actions">
          {!isDone && (
            <button
              className="seek-button is-main"
              type="button"
              onClick={() => {
                setIsMiss(false);
                setNews(wanted ?? '');
                onHint();
              }}
            >
              <IconBulb size={20} aria-hidden="true" />
              <span>{hint ? ui.showWord : ui.hint}</span>
            </button>
          )}
          <button
            className="seek-button"
            type="button"
            data-early-tap="ignore"
            onClick={() => window.print()}
          >
            <IconPrinter size={20} aria-hidden="true" />
            <span>{ui.print}</span>
          </button>
        </div>
      </div>
      {isReady && <Sheet puzzle={puzzle} title={title} ui={ui} lang={lang} />}
    </div>
  );
}
