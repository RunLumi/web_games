import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { encodeLinkState } from '../src/lib/game/link-state.ts';
import {
  fitsInLink,
  QUIZ_PREFIX,
  quizFragment,
  quizKey,
  readQuiz,
  readResult,
  RESULT_PREFIX,
  resultFragment,
} from '../src/apps/friend-quiz/link.ts';
import {
  BANK_OPTIONS,
  BANK_SIZE,
  bankOrder,
  checkAnswers,
  checkItems,
  countRight,
  MAX_OPTION,
  MAX_QUESTIONS,
  MAX_TEXT,
  nextBank,
  pass,
  readOwn,
  verdict,
  type Item,
  type Quiz,
} from '../src/apps/friend-quiz/rules.ts';
import {
  addScore,
  answersOf,
  boardKey,
  keepAnswers,
  packDraft,
  ranked,
  readAnswered,
  readBoards,
  scoresOf,
  unpackDraft,
  type Draft,
  type Score,
} from '../src/apps/friend-quiz/saves.ts';

const ready: Item[] = [
  { bank: 4, answer: 1 },
  { bank: 0, answer: 3 },
  { bank: 19, answer: 0 },
];
const own: Item = { text: 'My first job?', options: ['Baker', 'Driver'], answer: 1 };
const quiz: Quiz = { id: 7, name: 'Sam', items: [...ready, own] };

test('one maker is always offered the ready questions in the same order', () => {
  assert.deepEqual(bankOrder(7), bankOrder(7));
  assert.deepEqual(
    [...bankOrder(7)].sort((a, b) => a - b),
    Array.from({ length: BANK_SIZE }, (_, at) => at),
  );
  assert.notDeepEqual(bankOrder(7), bankOrder(8));
});

test('the next question is never one in the quiz or one passed over, until all are used up', () => {
  const [first, second, third] = bankOrder(7);
  assert.equal(nextBank(7, [], []), first);
  assert.equal(nextBank(7, [{ bank: first, answer: 0 }], []), second);
  assert.equal(nextBank(7, [{ bank: first, answer: 0 }], [second]), third);
  // Everything passed over: the one passed longest ago comes back first.
  let passed: number[] = [];
  for (const bank of bankOrder(7)) passed = pass(passed, bank);
  assert.equal(nextBank(7, [], passed), first);
  assert.equal(nextBank(7, [], pass(passed, first)), second);
  const all = bankOrder(7).map((bank) => ({ bank, answer: 0 }));
  assert.equal(nextBank(7, all, passed), null);
});

test('a typed question is kept clean, and a bad one says what is wrong', () => {
  assert.deepEqual(readOwn('  Best   colour? ', ['Red', '', ' Blue ', ''], 2), {
    item: { text: 'Best colour?', options: ['Red', 'Blue'], answer: 1 },
  });
  assert.deepEqual(readOwn(' ', ['a', 'b'], 0), { problem: 'text' });
  assert.deepEqual(readOwn('x'.repeat(MAX_TEXT + 1), ['a', 'b'], 0), { problem: 'text' });
  assert.deepEqual(readOwn('q', ['only one', ''], 0), { problem: 'options' });
  assert.deepEqual(readOwn('q', ['Same', 'same'], 0), { problem: 'options' });
  assert.deepEqual(readOwn('q', ['x'.repeat(MAX_OPTION + 1), 'b'], 1), { problem: 'options' });
  assert.deepEqual(readOwn('q', ['a', 'b', ''], 2), { problem: 'answer' });
  assert.deepEqual(readOwn('q', ['a', 'b'], -1), { problem: 'answer' });
  // Characters that turn the direction of the text around them are refused.
  assert.deepEqual(readOwn('q\u202e?', ['a', 'b'], 0), { problem: 'text' });
});

test('a list of questions has a bounded length and no ready question twice', () => {
  assert.deepEqual(checkItems(quiz.items), quiz.items);
  assert.equal(checkItems(ready.slice(0, 2)), null);
  assert.equal(checkItems([...ready, ready[0]]), null);
  const many = Array.from({ length: MAX_QUESTIONS + 1 }, (_, bank) => ({ bank, answer: 0 }));
  assert.equal(checkItems(many), null);
  assert.equal(checkItems([...ready, { bank: BANK_SIZE, answer: 0 }]), null);
  assert.equal(checkItems([...ready, { bank: 2, answer: BANK_OPTIONS }]), null);
  assert.equal(checkItems([...ready, { bank: '2', answer: 0 }]), null);
  assert.equal(checkItems([...ready, { text: ' spaced', options: ['a', 'b'], answer: 0 }]), null);
});

test('answers are counted, and a score has a plain verdict', () => {
  assert.equal(countRight(quiz.items, [1, 3, 0, 1]), 4);
  assert.equal(countRight(quiz.items, [0, 3, 1, 0]), 1);
  assert.deepEqual(checkAnswers(quiz.items, [0, 3, 1, 0]), [0, 3, 1, 0]);
  assert.equal(checkAnswers(quiz.items, [0, 3, 1]), null);
  // The typed question has two answers only.
  assert.equal(checkAnswers(quiz.items, [0, 3, 1, 2]), null);
  assert.equal(verdict(8, 10), 'high');
  assert.equal(verdict(7, 10), 'middle');
  assert.equal(verdict(5, 10), 'middle');
  assert.equal(verdict(4, 10), 'low');
  assert.equal(verdict(0, 3), 'low');
});

test('a quiz link holds the maker, the questions and the true answers, and is short', () => {
  const fragment = quizFragment(quiz);
  assert.ok(fragment.startsWith(QUIZ_PREFIX));
  assert.deepEqual(readQuiz(fragment), quiz);
  const short = quizFragment({
    id: 4_000_000_000,
    name: '',
    items: Array.from({ length: MAX_QUESTIONS }, (_, bank) => ({ bank, answer: 3 })),
  });
  assert.ok(short.length < 160, `${short.length} characters`);
});

test('a score link brings the quiz and the friend’s answers back', () => {
  const reply = { quiz, friend: 'Ada', answers: [1, 0, 0, 1], from: 12 };
  const fragment = resultFragment(reply);
  assert.ok(fragment.startsWith(RESULT_PREFIX));
  assert.deepEqual(readResult(fragment), reply);
  assert.equal(readQuiz(fragment), null);
  assert.equal(readResult(quizFragment(quiz)), null);
});

test('a link that this page could not have made is refused', () => {
  const pack = (value: unknown) => encodeLinkState(value);
  const items = [
    [4, 1],
    [0, 3],
    [19, 0],
  ];
  assert.ok(readQuiz(QUIZ_PREFIX + pack([7, 'Sam', items])));
  for (const bad of [
    [7, 'Sam'],
    [-1, 'Sam', items],
    [7, ' Sam', items],
    [7, 'x'.repeat(21), items],
    [7, 'Sam', items.slice(1)],
    [7, 'Sam', [...items, [4, 0]]],
    [7, 'Sam', [...items, [2]]],
    [7, 'Sam', [...items, ['Q?', ['a'], 0]]],
    [7, 'Sam', [...items, ['Q?', ['a', 'b'], 2]]],
    [7, 'Sam', [...items, ['Q?', ['a', 5], 0]]],
  ]) {
    assert.equal(readQuiz(QUIZ_PREFIX + pack(bad)), null, JSON.stringify(bad));
  }
  assert.ok(readResult(RESULT_PREFIX + pack([7, 'Sam', items, 'Ada', [1, 2, 0], 5])));
  for (const bad of [
    ['Ada', [1, 2], 5],
    ['Ada', [1, 2, 4], 5],
    [' ', [1, 2, 0], 5],
    ['Ada', [1, 2, 0], -1],
    ['Ada', [1, 2, 0]],
  ]) {
    assert.equal(readResult(RESULT_PREFIX + pack([7, 'Sam', items, ...bad])), null, `${bad}`);
  }
  assert.equal(readQuiz('#q=nonsense'), null);
  assert.equal(readQuiz('#r=' + pack([7, 'Sam', items])), null);
});

test('a quiz is refused before it grows too long to be answered by link', () => {
  // The widest letters take four bytes each.
  const wide = '\u{20000}';
  const long = (at: number): Item => ({
    text: `${at}` + wide.repeat(MAX_TEXT - 1),
    options: ['a', 'b', 'c', 'd'].map((letter) => letter + wide.repeat(MAX_OPTION - 1)),
    answer: 0,
  });
  const all = Array.from({ length: MAX_QUESTIONS }, (_, at) => long(at));
  assert.equal(fitsInLink(7, all.slice(0, 5)), true);
  assert.equal(fitsInLink(7, all), false);
  // Whatever was accepted can always be sent back.
  let count = 0;
  while (fitsInLink(7, all.slice(0, count + 1))) count += 1;
  const name = '\u{20000}'.repeat(20);
  const items = all.slice(0, count);
  const answers = items.map(() => 3);
  const reply = { quiz: { id: 7, name, items }, friend: name, answers, from: 0xffff_ffff };
  assert.deepEqual(readResult(resultFragment(reply)), reply);
});

test('the same questions have the same key, whatever the maker calls themselves', () => {
  assert.equal(quizKey(quiz), quizKey({ ...quiz, name: 'Samira' }));
  assert.notEqual(quizKey(quiz), quizKey({ ...quiz, id: 8 }));
  assert.notEqual(quizKey(quiz), quizKey({ ...quiz, items: ready }));
});

test('the scoreboard keeps one line for each friend, best first', () => {
  const score = (from: number, friend: string, answers: string, right: number): Score => ({
    from,
    friend,
    answers,
    right,
    total: 3,
  });
  let boards = addScore([], 'a1', score(1, 'Ada', '130', 3));
  boards = addScore(boards, 'a1', score(2, '', '000', 1));
  // A second friend with no name and the same answers stays a second line.
  boards = addScore(boards, 'a1', score(3, '', '000', 1));
  boards = addScore(boards, 'a1', score(1, 'Ada', '130', 3));
  // What one friend sends again takes its place.
  boards = addScore(boards, 'a1', score(2, 'Ben', '100', 2));
  boards = addScore(boards, 'b2', score(1, 'Ada', '130', 3));
  assert.deepEqual(
    boards.map((board) => board.key),
    ['b2', 'a1'],
  );
  assert.deepEqual(
    ranked(scoresOf(boards, 'a1')).map((line) => line.friend),
    ['Ada', 'Ben', ''],
  );
  assert.deepEqual(readBoards(JSON.stringify(boards)), boards);
  assert.deepEqual(scoresOf(boards, 'zz'), []);
  assert.deepEqual(readBoards('not json'), []);
  assert.deepEqual(readBoards('[null,{"key":"!","scores":[]},{"key":"a","scores":[null,{}]}]'), [
    { key: 'a', scores: [] },
  ]);
  const badScores = [
    { from: 1, friend: 'A', answers: '012', right: 0, total: 0 },
    { from: 1, friend: 'A', answers: '012', right: 4, total: 3 },
    { from: 1, friend: 'A', answers: '01', right: 1, total: 3 },
    [],
  ];
  assert.deepEqual(readBoards(JSON.stringify([{ key: 'a1', scores: badScores }, []])), [
    { key: 'a1', scores: [] },
  ]);
  assert.equal(boardKey(4_294_967_295), '1z141z3');
});

test('a friend’s answers are kept for each quiz and only as far as they fit it', () => {
  let answered = keepAnswers([], { key: 'a1', answers: [1], from: 4 });
  answered = keepAnswers(answered, { key: 'b2', answers: [2, 2], from: 5 });
  answered = keepAnswers(answered, { key: 'a1', answers: [1, 3], from: 4 });
  assert.deepEqual(readAnswered(JSON.stringify(answered)), answered);
  assert.deepEqual(answersOf(answered, 'a1', quiz.items), [1, 3]);
  assert.deepEqual(answersOf(answered, 'zz', quiz.items), []);
  // Two answers do not fit a quiz of one question, and 3 does not fit a question with two answers.
  assert.deepEqual(answersOf(answered, 'a1', quiz.items.slice(0, 1)), []);
  assert.deepEqual(answersOf(answered, 'a1', [ready[0], own]), []);
  assert.deepEqual(readAnswered('[{"key":"a1","answers":[9],"from":1},5,null]'), []);
});

test('the maker’s quiz comes back from storage as it was left', () => {
  const draft: Draft = { ...quiz, passed: [2], isDone: false };
  assert.deepEqual(unpackDraft(packDraft(draft)), draft);
  assert.deepEqual(unpackDraft(packDraft({ ...draft, items: [] })), { ...draft, items: [] });
  assert.equal(unpackDraft(null), null);
  assert.equal(unpackDraft('{"id":1}'), null);
  // A name still being typed can end in a space.
  assert.equal(unpackDraft(packDraft({ ...draft, name: 'Sam ' }))?.name, 'Sam ');
  assert.equal(unpackDraft(packDraft({ ...draft, id: -1 })), null);
  assert.equal(unpackDraft(packDraft({ ...draft, passed: [BANK_SIZE] })), null);
  assert.equal(unpackDraft('[]'), null);
});

test('every language has all ready questions and answers, and no two answers alike', () => {
  const folder = 'src/apps/friend-quiz/locales/';
  const english = JSON.parse(readFileSync(folder + 'en.json', 'utf8'));
  const files = readdirSync(folder);
  assert.equal(files.length, 121);
  for (const file of files) {
    const copy = JSON.parse(readFileSync(folder + file, 'utf8'));
    assert.deepEqual(Object.keys(copy.ui).sort(), Object.keys(english.ui).sort(), file);
    assert.equal(copy.steps.length, english.steps.length, file);
    assert.equal(copy.faqs.length, english.faqs.length, file);
    for (const value of Object.values(copy.ui)) assert.ok(String(value).trim(), file);
    assert.ok(!JSON.stringify(copy).includes('TODO'), file);
    for (let bank = 0; bank < BANK_SIZE; bank += 1) {
      const options = ['a', 'b', 'c', 'd'].map((letter) =>
        copy.ui[`q${bank}${letter}`].toLocaleLowerCase(),
      );
      assert.equal(new Set(options).size, 4, `${file} q${bank}: ${options.join(' / ')}`);
    }
  }
});
