import { useEffect, useMemo, useRef, useState, type SyntheticEvent } from 'react';
import { IconArrowsShuffle, IconPlus, IconSparkles } from '@tabler/icons-react';
import { Board } from './Board';
import {
  BoardError,
  createOwn,
  jumpsText,
  loosenNotes,
  numberNotes,
  readJumps,
  type Draft,
} from './board-link';
import {
  createBoard,
  createJumps,
  MAX_NOTES,
  MAX_TITLE,
  sizes,
  type Board as BoardData,
  type Size,
} from './rules';

export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];
export const emptyDraft = (size: Size): Draft => ({
  title: '',
  size,
  jumps: jumpsText(createJumps(size, newSeed())),
  notes: '',
});

/** Number questions added with one tap: about one for every five squares. */
const added = (size: Size) => Math.round((size * size) / 5);

type MakerProps = {
  ui: Record<string, string>;
  format: (value: number) => string;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onMade: (board: BoardData) => void;
};

/** A form for someone's own board, with the board beside it. */
export function Maker({ ui, format, draft, onDraft, onMade }: MakerProps) {
  const [problem, setProblem] = useState<BoardError | null>(null);
  const questions = useRef<HTMLTextAreaElement | null>(null);
  const jumpsField = useRef<HTMLInputElement | null>(null);
  useEffect(() => questions.current?.focus({ preventScroll: true }), []);
  const change = (part: Partial<Draft>) => {
    setProblem(null);
    onDraft({ ...draft, ...part });
  };
  /** Other ladders and snakes, and the questions on their squares look for new ones. */
  function mix(size: Size) {
    const drawn = createJumps(size, newSeed());
    change({ size, jumps: jumpsText(drawn), notes: loosenNotes(size, drawn, draft.notes) });
  }
  const { size, jumps } = draft;
  // While a pair is being typed, the empty squares stay in view.
  const preview = useMemo<BoardData>(() => {
    try {
      return { size, jumps: readJumps(size, jumps), title: '', notes: [] };
    } catch {
      return { ...createBoard(size, 1), jumps: [] };
    }
  }, [size, jumps]);

  function make(event: SyntheticEvent) {
    event.preventDefault();
    try {
      onMade(createOwn(draft, newSeed()));
    } catch (error) {
      if (!(error instanceof BoardError)) throw error;
      setProblem(error);
      const isJump = error.reason === 'jumps' || error.reason === 'stuck';
      (isJump ? jumpsField : questions).current?.focus();
    }
  }
  function addNumbers(kind: 'times' | 'sums') {
    const typed = draft.notes.trim();
    const room = MAX_NOTES - (typed ? typed.split(/\n+/).length : 0);
    const count = Math.min(added(size), room);
    if (count > 0) {
      change({ notes: [typed, numberNotes(kind, count, newSeed())].filter(Boolean).join('\n') });
    } else setProblem(new BoardError('notes'));
  }

  const says: Record<BoardError['reason'], string> = {
    jumps: ui.errorJumps,
    stuck: ui.errorStuck,
    notes: ui.errorMany,
    length: ui.errorLength,
    square: ui.errorSquare,
    long: ui.errorLong,
  };
  return (
    <form className="climb-maker" onSubmit={make}>
      <div className="climb-fields">
        <div className="climb-field">
          <label htmlFor="climb-title">{ui.titleLabel}</label>
          <input
            id="climb-title"
            type="text"
            dir="auto"
            maxLength={MAX_TITLE}
            value={draft.title}
            onChange={(event) => change({ title: event.target.value })}
          />
        </div>
        <div className="climb-field">
          <label htmlFor="climb-questions">{ui.questions}</label>
          <textarea
            id="climb-questions"
            ref={questions}
            dir="auto"
            rows={8}
            maxLength={8_000}
            value={draft.notes}
            aria-describedby="climb-questions-help"
            onChange={(event) => change({ notes: event.target.value })}
          />
          <p id="climb-questions-help">
            {ui.questionsHelp} <bdi dir="ltr">12: 7 × 8 = ? | 56</bdi>
          </p>
        </div>
        <div className="climb-row">
          <button className="climb-button" type="button" onClick={() => addNumbers('times')}>
            <IconPlus size={18} aria-hidden="true" />
            <span>{ui.addTimes}</span>
          </button>
          <button className="climb-button" type="button" onClick={() => addNumbers('sums')}>
            <IconPlus size={18} aria-hidden="true" />
            <span>{ui.addSums}</span>
          </button>
        </div>
        <div className="climb-choices" role="group" aria-label={ui.size}>
          {sizes.map((one) => (
            <button
              key={one}
              type="button"
              data-size-choice={one}
              aria-pressed={one === size}
              onClick={() => {
                if (one !== size) mix(one);
              }}
            >
              {format(one)} × {format(one)}
            </button>
          ))}
        </div>
        <div className="climb-field">
          <label htmlFor="climb-jumps">{ui.jumps}</label>
          <input
            id="climb-jumps"
            ref={jumpsField}
            type="text"
            dir="ltr"
            autoComplete="off"
            maxLength={400}
            value={jumps}
            aria-describedby="climb-jumps-help"
            onChange={(event) => change({ jumps: event.target.value })}
          />
          <p id="climb-jumps-help">{ui.jumpsHelp}</p>
        </div>
        <button className="climb-button" type="button" onClick={() => mix(size)}>
          <IconArrowsShuffle size={18} aria-hidden="true" />
          <span>{ui.mix}</span>
        </button>
        <p className="climb-problem" role="alert">
          {problem && says[problem.reason]} {problem?.at && <bdi>{problem.at}</bdi>}
        </p>
        <button className="climb-button is-main" type="submit">
          <IconSparkles size={20} aria-hidden="true" />
          <span>{ui.makeBoard}</span>
        </button>
        <p>{ui.linkNote}</p>
      </div>
      <Board board={preview} label={ui.boardLabel} format={format} />
    </form>
  );
}
