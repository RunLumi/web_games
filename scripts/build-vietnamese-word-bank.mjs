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

export function buildWordBank(answerSourcePath, guessSourcePath) {
  const answers = sixLetterEntries(answerSourcePath);
  const guesses = new Set(sixLetterEntries(guessSourcePath));
  for (const answer of answers) guesses.add(answer);
  const validGuesses = [...guesses].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  if (answers.length !== 87 || validGuesses.length !== 332) {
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
