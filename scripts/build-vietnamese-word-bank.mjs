import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const WORD_LIST_SOURCE_COMMIT = '688b0953c8cdb21ee090ce80b83cefdb052fe2cd';
const contentDir = new URL('../src/apps/vietnamese-daily-word-guess/content/', import.meta.url);

export function splitGraphemes(text) {
  const clusters = [];
  for (const character of text.normalize('NFD')) {
    if (/^\p{M}$/u.test(character) && clusters.length > 0) {
      clusters[clusters.length - 1] += character;
    } else {
      clusters.push(character);
    }
  }
  return clusters.map((cluster) => cluster.normalize('NFC'));
}

export function applyAnswerReview(answerCandidates, reviewCsv) {
  const [header, ...lines] = reviewCsv.trimEnd().split(/\r?\n/u);
  if (header !== 'word,status,reason') {
    throw new Error('Vietnamese answer review must use the word,status,reason CSV header.');
  }
  const review = new Map();
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const firstComma = line.indexOf(',');
    const secondComma = line.indexOf(',', firstComma + 1);
    if (firstComma < 1 || secondComma < 0) {
      throw new Error(`Vietnamese answer review row ${index + 2} is malformed.`);
    }
    const word = line.slice(0, firstComma).normalize('NFC').toLocaleLowerCase('vi-VN');
    const status = line.slice(firstComma + 1, secondComma);
    const reason = line.slice(secondComma + 1).trim();
    if (!['pending', 'approved', 'rejected'].includes(status)) {
      throw new Error(`Vietnamese answer review row ${index + 2} has an invalid status.`);
    }
    if (status === 'rejected' && !reason) {
      throw new Error(`Vietnamese answer review row ${index + 2} needs a rejection reason.`);
    }
    if (review.has(word)) throw new Error(`Vietnamese answer review contains duplicate word: ${word}.`);
    review.set(word, status);
  }
  if (
    review.size !== answerCandidates.length ||
    answerCandidates.some((word) => !review.has(word)) ||
    [...review.keys()].some((word) => !answerCandidates.includes(word))
  ) {
    throw new Error('Vietnamese answer review must contain each answer candidate exactly once.');
  }
  return answerCandidates.filter((word) => review.get(word) !== 'rejected');
}

function sixLetterEntries(sourcePath) {
  const result = new Set();
  const source = readFileSync(sourcePath, 'utf8');
  for (const line of source.split(/\r?\n/u)) {
    const word = line.normalize('NFC').trim().toLocaleLowerCase('vi-VN');
    if (!word || /\s/u.test(word) || !/^[\p{L}\p{M}]+$/u.test(word)) continue;
    if (splitGraphemes(word).length === 6) result.add(word);
  }
  return [...result].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

const answerReviewPath = fileURLToPath(new URL('answer-review.csv', contentDir));

export function buildWordBank(answerSourcePath, guessSourcePath, reviewPath = answerReviewPath) {
  const candidates = sixLetterEntries(answerSourcePath);
  const answers = applyAnswerReview(candidates, readFileSync(reviewPath, 'utf8'));
  const guesses = new Set(sixLetterEntries(guessSourcePath));
  for (const answer of candidates) guesses.add(answer);
  const validGuesses = [...guesses].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  if (candidates.length !== 87 || answers.length < 1 || validGuesses.length !== 332) {
    throw new Error(
      `Unexpected source counts: ${answers.length} answers and ${validGuesses.length} guesses.`,
    );
  }
  return {
    version: 1,
    sourceCommit: WORD_LIST_SOURCE_COMMIT,
    license: 'GPL-2.0',
    answers,
    guesses: validGuesses,
  };
}

const answerSource = fileURLToPath(new URL('source/Viet39K.txt', contentDir));
const guessSource = fileURLToPath(new URL('source/Viet74K.txt', contentDir));
const outputPath = fileURLToPath(new URL('word-bank.json', contentDir));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const wordBank = buildWordBank(answerSource, guessSource);
  writeFileSync(outputPath, JSON.stringify(wordBank, null, 2) + '\n');
  console.log(
    `Generated ${wordBank.answers.length} daily answers and ${wordBank.guesses.length} accepted guesses.`,
  );
}
