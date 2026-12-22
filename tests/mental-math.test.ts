import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import {
  MAX_DIFFICULTY_LEVEL,
  answerSprint,
  checkQuestionAnswer,
  createSprint,
  generateQuestion,
  startSprint,
  tickSprint,
  visibleQuestion,
} from '../src/apps/mental-math-sprint/rules.ts';

const localeDir = new URL('../src/apps/mental-math-sprint/locales/', import.meta.url);
function copyFor(locale: string) {
  return JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
}

test('a fixed seed makes valid four-choice arithmetic questions', () => {
  const first = generateQuestion(42, 7, 3);
  assert.deepEqual(generateQuestion(42, 7, 3), first);
  assert.equal(first.choices.length, 4);
  assert.equal(new Set(first.choices).size, 4);
  assert(first.choices.includes(first.answer));
  assert.equal('answer' in visibleQuestion(first), false);
  assert.equal(checkQuestionAnswer(42, 7, 3, first.answer), true);
  assert.equal(checkQuestionAnswer(42, 7, 3, first.answer + 100), false);
  if (first.operator === '+') assert.equal(first.answer, first.a + first.b);
  if (first.operator === '−') assert.equal(first.answer, first.a - first.b);
  if (first.operator === '×') assert.equal(first.answer, first.a * first.b);
  if (first.operator === '÷') assert.equal(first.answer, first.a / first.b);
  for (let seed = 0; seed < 40; seed++) {
    for (let index = 0; index < 10; index++) {
      const question = generateQuestion(seed, index, seed % 12);
      assert.equal(question.choices.length, 4);
      assert.equal(new Set(question.choices).size, 4);
      assert(question.choices.includes(question.answer));
      assert(question.choices.every((choice) => choice >= 0));
    }
  }
});

test('correct and incorrect answers update score, streak, and the next question', () => {
  let state = startSprint(createSprint(99));
  const firstIndex = state.question.index;
  const correct = answerSprint(state, state.question.answer);
  assert.equal(correct.correct, true);
  assert.equal(correct.state.score, 1);
  assert.equal(correct.state.streak, 1);
  assert.equal(correct.state.question.index, firstIndex + 1);

  state = correct.state;
  const wrongAnswer = state.question.choices.find((choice) => choice !== state.question.answer)!;
  const wrong = answerSprint(state, wrongAnswer);
  assert.equal(wrong.correct, false);
  assert.equal(wrong.state.score, 1);
  assert.equal(wrong.state.streak, 0);
});

test('scores above the maximum difficulty level continue without throwing', () => {
  let state = startSprint(createSprint(2026));
  for (let i = 0; i < MAX_DIFFICULTY_LEVEL + 5; i++) {
    const result = answerSprint(state, state.question.answer);
    assert.equal(result.correct, true);
    state = result.state;
  }
  assert.equal(state.score, MAX_DIFFICULTY_LEVEL + 5);
  assert.equal(state.streak, MAX_DIFFICULTY_LEVEL + 5);
  assert.equal(state.questionIndex, MAX_DIFFICULTY_LEVEL + 5);
  assert.deepEqual(
    state.question,
    generateQuestion(state.seed, state.questionIndex, MAX_DIFFICULTY_LEVEL),
  );
});

test('the sprint starts ready, counts down to 60 seconds, and finishes at zero', () => {
  const ready = createSprint(1);
  assert.equal(ready.status, 'ready');
  assert.equal(ready.remainingMs, 60_000);
  assert.equal(tickSprint(ready, 15_000), ready);

  const running = startSprint(ready);
  assert.equal(tickSprint(running, 15_000).remainingMs, 45_000);
  const finished = tickSprint(running, 60_000);
  assert.equal(finished.status, 'finished');
  assert.equal(finished.remainingMs, 0);
  assert.equal(tickSprint(finished, 5_000), finished);
});

test('invalid seeds, answers, and elapsed times are rejected', () => {
  assert.throws(() => createSprint(-1), RangeError);
  assert.throws(() => generateQuestion(1, 0, 101), RangeError);
  const running = startSprint(createSprint(7));
  assert.throws(() => answerSprint(running, -1), RangeError);
  assert.throws(() => tickSprint(running, Number.NaN), RangeError);
  assert.throws(() => tickSprint(running, -1), RangeError);
});

test('mental math game has complete, machine-draft UI copy in all 86 locales', () => {
  assert.equal(localeIds.length, 86);
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, 86);
  const referenceKeys = Object.keys(copyFor('en').ui).sort();
  for (const locale of localeIds) {
    const copy = copyFor(locale);
    for (const field of [
      'name',
      'categoryName',
      'title',
      'summary',
      'description',
      'keywords',
      'example',
    ]) {
      assert.equal(typeof copy[field], 'string', `${locale} is missing ${field}`);
      assert.ok(copy[field].trim(), `${locale} has empty ${field}`);
    }
    assert.equal(copy.steps.length, 3, `${locale} needs three play steps`);
    assert.ok(copy.faqs.length > 0, `${locale} needs a FAQ`);
    assert.deepEqual(
      Object.keys(copy.ui).sort(),
      referenceKeys,
      `${locale} UI keys differ from English`,
    );
    assert.ok(copy.ui.fullscreen, `${locale} lacks the full-screen label`);
    assert.ok(!JSON.stringify(copy).includes('TODO'), `${locale} contains placeholder copy`);
  }
});
