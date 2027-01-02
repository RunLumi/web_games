import {
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type SyntheticEvent,
} from 'react';
import { IconSparkles } from '@tabler/icons-react';
import { pasteClues, pasteInto, readList, withRoom, type Draft, type Row } from './draft';
import { MAX_TITLE, ownFragment } from './puzzle';
import { createOwn, MAX_CLUE, MAX_TEXT, WordError, type Puzzle, type WordProblem } from './rules';

type MakerProps = {
  lang: string;
  ui: Record<string, string>;
  format: (value: number) => string;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onMade: (link: string) => void;
};

/** The address of a new puzzle. Many long clues can be too much for one. */
function linkOf(title: string, lang: string, puzzle: Puzzle): string {
  try {
    return ownFragment({ title, lang, puzzle });
  } catch {
    throw new WordError({ reason: 'room' });
  }
}

/** A form for someone's own words and clues. */
export function Maker({ lang, ui, format, draft, onDraft, onMade }: MakerProps) {
  const [problem, setProblem] = useState<WordProblem | null>(null);
  const form = useRef<HTMLFormElement | null>(null);
  const focusOn = (row: number, part: keyof Row) =>
    form.current?.querySelector<HTMLElement>(`[data-row="${row}"][data-part="${part}"]`)?.focus();
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[data-row="0"]')?.focus({ preventScroll: true });
  }, []);

  function change(part: Partial<Draft>) {
    setProblem(null);
    onDraft({ ...draft, ...part });
  }
  const changeRow = (at: number, part: Partial<Row>) =>
    change({
      rows: withRoom(draft.rows.map((row, index) => (index === at ? { ...row, ...part } : row))),
    });

  /** A whole list fills the rows from here on. One line with a tab is a pair from a spreadsheet. */
  function paste(event: ClipboardEvent<HTMLInputElement>, at: number, part: keyof Row) {
    const text = event.clipboardData.getData('text/plain');
    if (!/[\n\t]/u.test(text.trim())) return;
    const list = readList(text);
    if (!list.length) return;
    event.preventDefault();
    if (part === 'clue' && !text.includes('\t')) {
      change({ rows: pasteClues(draft.rows, at, text) });
      return;
    }
    const isFree = !draft.rows[at].word.trim() && !draft.rows[at].clue.trim();
    change({ rows: pasteInto(draft.rows, isFree ? at : at + 1, list) });
  }

  /** Enter goes on to the next field, as on a phone, and never makes a half-finished puzzle. */
  function next(event: KeyboardEvent, at: number, part: keyof Row) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (part === 'word') focusOn(at, 'clue');
    else if (at + 1 < draft.rows.length) focusOn(at + 1, 'word');
    else form.current?.querySelector<HTMLElement>('[type="submit"]')?.focus();
  }

  function make(event: SyntheticEvent) {
    event.preventDefault();
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      onMade(linkOf(draft.title.trim(), lang, createOwn(draft.rows, seed, lang)));
    } catch (error) {
      if (!(error instanceof WordError)) throw error;
      const { reason, row } = error.problem;
      setProblem(error.problem);
      focusOn(row ?? 0, reason === 'clue' ? 'clue' : 'word');
    }
  }

  const says: Record<WordProblem['reason'], string> = {
    few: ui.errorFew,
    many: ui.errorMany,
    length: ui.errorLength,
    clue: ui.errorClue,
    twice: ui.errorTwice,
    room: ui.errorRoom,
  };
  const field = (row: Row, at: number, part: keyof Row) => (
    <input
      type="text"
      dir="auto"
      data-row={at}
      data-part={part}
      aria-label={`${format(at + 1)}. ${ui[part]}`}
      aria-describedby={problem?.row === at ? 'pool-problem' : 'pool-help'}
      aria-invalid={problem?.row === at && (part === 'clue') === (problem.reason === 'clue')}
      placeholder={ui[part]}
      maxLength={part === 'word' ? MAX_TEXT : MAX_CLUE}
      autoCapitalize={part === 'word' ? 'off' : 'sentences'}
      autoComplete="off"
      enterKeyHint="next"
      value={row[part]}
      onChange={(event) => changeRow(at, { [part]: event.target.value })}
      onPaste={(event) => paste(event, at, part)}
      onKeyDown={(event) => next(event, at, part)}
    />
  );
  return (
    <form className="pool-maker" ref={form} onSubmit={make}>
      <div className="pool-field">
        <label htmlFor="pool-title">{ui.titleLabel}</label>
        <input
          id="pool-title"
          type="text"
          dir="auto"
          maxLength={MAX_TITLE}
          autoComplete="off"
          value={draft.title}
          onChange={(event) => change({ title: event.target.value })}
        />
      </div>
      <p id="pool-help">{ui.makerHelp}</p>
      <ol className="pool-rows">
        {draft.rows.map((row, at) => (
          <li key={at}>
            <b aria-hidden="true">{format(at + 1)}</b>
            {field(row, at, 'word')}
            {field(row, at, 'clue')}
          </li>
        ))}
      </ol>
      <p className="pool-problem" id="pool-problem" role="alert">
        {problem && says[problem.reason]} {problem?.text && <bdi>{problem.text}</bdi>}
      </p>
      <button className="pool-button is-main" type="submit">
        <IconSparkles size={20} aria-hidden="true" />
        <span>{ui.makePuzzle}</span>
      </button>
      <p>{ui.linkNote}</p>
    </form>
  );
}
