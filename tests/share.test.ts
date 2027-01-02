import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildShareMessage, shareMessage } from '../src/lib/game/share.ts';
import { marksGrid } from '../src/apps/vietnamese-daily-word-guess/rules.ts';
import { localesOf } from './game-locales.ts';

const sharingGames = [
  'dots-and-boxes',
  'four-in-a-row',
  'gomoku',
  'hex-path-blocker',
  'mental-math-sprint',
  'reversi',
  'mancala',
  'checkers',
  'nine-mens-morris',
  'sea-battle',
  'schulte-table',
  'backgammon',
  'sequence-memory',
  'minesweeper',
  'nonogram',
  'hashi',
  'kakuro',
  'code-breaker',
  'star-battle',
  'futoshiki',
  'binary-puzzle',
  'killer-sudoku',
  'jigsaw-sudoku',
  'number-path',
  'tents-and-trees',
  'sliding-puzzle',
  'sliding-block-puzzle',
  'snakes-and-ladders',
  'bingo',
  'word-search',
  'crossword-maker',
  'friend-quiz',
  'word-guess-maker',
  'dominoes',
  'ultimate-tic-tac-toe',
  'vietnamese-daily-word-guess',
];

test('a shared result names the game and ends with a link that opens it', () => {
  const message = buildShareMessage(
    ['Hex Path Blocker', 'Moves: 7'],
    'https://runlumi.app/webgames/vi/hex-path-blocker?utm=x#p=v1.secret',
  );
  assert.equal(message, 'Hex Path Blocker\nMoves: 7\nhttps://runlumi.app/webgames/vi/hex-path-blocker');
});

test('the share sheet is used first and gets the whole message', async () => {
  const shared: unknown[] = [];
  const outcome = await shareMessage('text', {
    share: async (data) => void shared.push(data),
    clipboard: { writeText: async () => assert.fail('must not copy as well') },
  });
  assert.equal(outcome, 'shared');
  assert.deepEqual(shared, [{ text: 'text' }]);
});

test('closing the share sheet is not reported as a failure and copies nothing', async () => {
  const outcome = await shareMessage('text', {
    share: async () => {
      throw new DOMException('closed', 'AbortError');
    },
    clipboard: { writeText: async () => assert.fail('must not copy after a cancel') },
  });
  assert.equal(outcome, 'cancelled');
});

test('a missing or broken share sheet falls back to copying', async () => {
  for (const share of [
    undefined,
    async () => {
      throw new DOMException('blocked', 'NotAllowedError');
    },
  ]) {
    const copied: string[] = [];
    const outcome = await shareMessage('text', {
      share,
      clipboard: { writeText: async (value) => void copied.push(value) },
    });
    assert.equal(outcome, 'copied');
    assert.deepEqual(copied, ['text']);
  }
});

test('sharing is unavailable only when copying also fails', async () => {
  assert.equal(await shareMessage('text', {}), 'unavailable');
  const denied = {
    clipboard: {
      writeText: async () => {
        throw new DOMException('denied', 'NotAllowedError');
      },
    },
  };
  assert.equal(await shareMessage('text', denied), 'unavailable');
});

test('the daily word grid shows marks but never letters', () => {
  const grid = marksGrid([
    { word: 'abcdef', marks: ['correct', 'present', 'absent', 'absent', 'absent', 'correct'] },
    { word: 'ghijkl', marks: Array(6).fill('correct') },
  ]);
  assert.equal(grid, '\u2066🟩🟨⬛⬛⬛🟩\u2069\n\u2066🟩🟩🟩🟩🟩🟩\u2069');
});

test('every game with a share button has its share copy in all its locales', () => {
  for (const slug of sharingGames) {
    for (const { id: locale } of localesOf(slug)) {
      const file = new URL(`../src/apps/${slug}/locales/${locale}.json`, import.meta.url);
      const { ui } = JSON.parse(readFileSync(file, 'utf8'));
      for (const key of ['gameName', 'share', 'resultShared', 'shareUnavailable']) {
        assert.ok(ui[key]?.trim(), `${slug}/${locale} lacks ui.${key}`);
      }
    }
  }
});
