export type Operator = '+' | '−' | '×' | '÷';
export type VisibleQuestion = {
  a: number;
  b: number;
  operator: Operator;
  choices: number[];
  index: number;
};
export type Question = VisibleQuestion & { answer: number };
export type SprintStatus = 'ready' | 'running' | 'finished';

export type SprintState = {
  status: SprintStatus;
  seed: number;
  questionIndex: number;
  remainingMs: number;
  score: number;
  streak: number;
  question: Question;
};

export type AnswerResult = { state: SprintState; correct: boolean };

export const ROUND_DURATION_MS = 60_000;
export const MAX_DIFFICULTY_LEVEL = 100;

function randomSource(seed: number) {
  let state = seed >>> 0 || 0x6d2b79f5;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

function randomInt(random: () => number, min: number, max: number) {
  return min + Math.floor(random() * (max - min + 1));
}

export function generateQuestion(seed: number, index = 0, level = 0): Question {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff_ffff) {
    throw new RangeError('Seed must be an unsigned 32-bit integer.');
  }
  if (!Number.isInteger(index) || index < 0 || index > 1_000_000) {
    throw new RangeError('Question index is out of range.');
  }
  if (!Number.isInteger(level) || level < 0 || level > MAX_DIFFICULTY_LEVEL) {
    throw new RangeError(`Difficulty level must be an integer from 0 to ${MAX_DIFFICULTY_LEVEL}.`);
  }

  const random = randomSource((seed + Math.imul(index + 1, 0x9e37_79b9)) >>> 0);
  const operation = randomInt(random, 0, 3);
  const smallMax = Math.min(30, 9 + Math.floor(level / 3));
  const factorMax = Math.min(12, 5 + Math.floor(level / 12));
  let a: number;
  let b: number;
  let operator: Operator;
  let answer: number;

  if (operation === 0) {
    a = randomInt(random, 2, smallMax);
    b = randomInt(random, 2, smallMax);
    operator = '+';
    answer = a + b;
  } else if (operation === 1) {
    b = randomInt(random, 1, smallMax);
    a = b + randomInt(random, 1, smallMax);
    operator = '−';
    answer = a - b;
  } else if (operation === 2) {
    a = randomInt(random, 2, factorMax);
    b = randomInt(random, 2, factorMax);
    operator = '×';
    answer = a * b;
  } else {
    b = randomInt(random, 2, factorMax);
    answer = randomInt(random, 2, factorMax);
    a = b * answer;
    operator = '÷';
  }

  const choices = new Set([answer]);
  for (let distance = 1; choices.size < 4; distance++) {
    if (choices.size < 4) choices.add(answer + distance);
    if (choices.size < 4 && answer - distance >= 0) choices.add(answer - distance);
  }
  const shuffled = [...choices];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(random, 0, i);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return { a, b, operator, answer, choices: shuffled, index };
}

export function visibleQuestion(question: Question): VisibleQuestion {
  return {
    a: question.a,
    b: question.b,
    operator: question.operator,
    choices: [...question.choices],
    index: question.index,
  };
}

export function checkQuestionAnswer(seed: number, index: number, level: number, answer: number) {
  if (!Number.isInteger(answer) || answer < 0 || answer > 1_000_000) {
    throw new RangeError('Answer must be a non-negative integer.');
  }
  return answer === generateQuestion(seed, index, level).answer;
}

export function createSprint(seed: number): SprintState {
  const question = generateQuestion(seed, 0, 0);
  return {
    status: 'ready',
    seed,
    questionIndex: 0,
    remainingMs: ROUND_DURATION_MS,
    score: 0,
    streak: 0,
    question,
  };
}

export function startSprint(state: SprintState): SprintState {
  if (state.status !== 'ready') throw new Error('A sprint can only start from the ready screen.');
  return { ...state, status: 'running' };
}

export function answerSprint(state: SprintState, answer: number): AnswerResult {
  if (state.status !== 'running') throw new Error('Answers are accepted only during a sprint.');
  if (!Number.isInteger(answer) || !state.question.choices.includes(answer)) {
    throw new RangeError('Choose one of the displayed answers.');
  }
  const correct = answer === state.question.answer;
  const score = state.score + (correct ? 1 : 0);
  const questionIndex = state.questionIndex + 1;
  return {
    correct,
    state: {
      ...state,
      score,
      streak: correct ? state.streak + 1 : 0,
      questionIndex,
      question: generateQuestion(state.seed, questionIndex, Math.min(MAX_DIFFICULTY_LEVEL, score)),
    },
  };
}

export function tickSprint(state: SprintState, elapsedMs: number): SprintState {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new RangeError('Elapsed time must be a finite, non-negative number.');
  }
  if (state.status !== 'running' || elapsedMs === 0) return state;
  const remainingMs = Math.max(0, state.remainingMs - elapsedMs);
  return {
    ...state,
    remainingMs,
    status: remainingMs === 0 ? 'finished' : 'running',
  };
}
