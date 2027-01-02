import { test, expect } from '@playwright/test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { generateQuestion } from '../src/apps/mental-math-sprint/rules.ts';

const path = '/webgames/mcp';
test('public MCP rejects unsafe requests and prevents caching', async ({ request }) => {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  const response = await request.get(path);
  expect(response.status()).toBe(405);
  expect(response.headers().allow).toBe('POST');
  expect(response.headers()['cache-control']).toContain('no-store');
  expect(response.headers()['access-control-allow-origin']).toBeUndefined();
  expect(
    (
      await request.post(path, { headers: { ...headers, Origin: 'https://example.org' }, data: '{}' })
    ).status(),
  ).toBe(403);
  expect((await request.post(path, { data: 'a' })).status()).toBe(415);
  expect((await request.post(path + '?x=1', { headers, data: '{}' })).status()).toBe(400);
  for (const data of ['null', '[]', '{"private":"test-value"']) {
    const bad = await request.post(path, { headers, data });
    expect(bad.status()).toBe(400);
    expect(await bad.text()).not.toContain('test-value');
  }
  expect((await request.post(path, { headers, data: 'x'.repeat(1048577) })).status()).toBe(413);
});
test('Cloudflare MCP exposes the published game rules tool', async ({ baseURL }) => {
  const client = new Client({ name: 'edge-check', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(path, baseURL)));
  try {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      'dots-and-boxes',
      'mental-math-sprint',
      'word-group-maker',
      'secret-word-party',
      'hex-path-blocker',
      'vietnamese-daily-word-guess',
      'gomoku',
      'ultimate-tic-tac-toe',
      'four-in-a-row',
      'reversi',
      'mancala',
      'checkers',
      'nine-mens-morris',
      'sea-battle',
      'schulte-table',
      'backgammon',
      'sea-battle-solitaire',
      'sequence-memory',
      'nonogram',
      'hashi',
      'kakuro',
      'code-breaker',
      'star-battle',
      'futoshiki',
      'killer-sudoku',
      'jigsaw-sudoku',
      'number-path',
      'tents-and-trees',
      'sliding-puzzle',
      'snakes-and-ladders',
      'bingo',
      'sliding-block-puzzle',
      'word-search',
      'crossword-maker',
      'friend-quiz',
      'word-guess-maker',
      'binary-puzzle',
      'minesweeper',
      'mobile-aim-trainer',
      'perfect-circle',
      'chinese-checkers',
      'dominoes',
      'mexican-train',
    ]);
    const aimLayout = await client.callTool({
      name: 'mobile-aim-trainer',
      arguments: { action: 'generate', seed: 7, solve: true },
    });
    expect(aimLayout.isError).toBeUndefined();
    if (
      !Array.isArray(aimLayout.content) ||
      !aimLayout.content[0] ||
      !('text' in aimLayout.content[0])
    ) {
      throw new Error('Expected a mobile aim layout.');
    }
    const targets = JSON.parse(String(aimLayout.content[0].text)).targets as {
      x: number;
      y: number;
    }[];
    const aimReplay = await client.callTool({
      name: 'mobile-aim-trainer',
      arguments: {
        seed: 7,
        taps: targets.map(({ x, y }, index) => ({ x, y, at: (index + 1) * 200 })),
      },
    });
    expect(aimReplay.isError).toBeUndefined();
    if (
      !Array.isArray(aimReplay.content) ||
      !aimReplay.content[0] ||
      !('text' in aimReplay.content[0])
    ) {
      throw new Error('Expected a mobile aim result.');
    }
    expect(JSON.parse(String(aimReplay.content[0].text))).toMatchObject({
      hits: 30,
      misses: 0,
      accuracy: 1,
      elapsedMs: 6000,
      finished: true,
    });
    const circle = await client.callTool({
      name: 'perfect-circle',
      arguments: {
        points: Array.from({ length: 17 }, (_, index) => {
          const angle = (index / 16) * Math.PI * 2;
          return { x: 0.5 + Math.cos(angle) * 0.32, y: 0.5 + Math.sin(angle) * 0.32 };
        }),
      },
    });
    expect(circle.isError).toBeUndefined();
    if (!Array.isArray(circle.content) || !circle.content[0] || !('text' in circle.content[0])) {
      throw new Error('Expected a perfect circle score.');
    }
    expect(JSON.parse(String(circle.content[0].text))).toMatchObject({ accepted: true });
    const result = await client.callTool({
      name: 'dots-and-boxes',
      arguments: {
        rows: 1,
        cols: 1,
        moves: [
          { orientation: 'horizontal', row: 0, col: 0 },
          { orientation: 'horizontal', row: 1, col: 0 },
          { orientation: 'vertical', row: 0, col: 0 },
          { orientation: 'vertical', row: 0, col: 1 },
        ],
      },
    });
    expect(result.isError).toBeUndefined();
    if (!Array.isArray(result.content) || !result.content[0] || typeof result.content[0] !== 'object') {
      throw new Error('Expected a textual tool result.');
    }
    const resultText = (result.content[0] as { text?: unknown }).text;
    if (typeof resultText !== 'string') throw new Error('Expected a textual tool result.');
    expect(JSON.parse(resultText)).toMatchObject({
      status: 'finished',
      scores: [0, 1],
      boxes: [[1]],
    });
    const invalid = await client.callTool({
      name: 'dots-and-boxes',
      arguments: { rows: 1, cols: 1, moves: [{ orientation: 'vertical', row: 2, col: 0 }] },
    });
    expect(invalid.isError).toBe(true);
    const mathQuestion = await client.callTool({
      name: 'mental-math-sprint',
      arguments: { action: 'question', seed: 42, index: 0, level: 0 },
    });
    expect(mathQuestion.isError).toBeUndefined();
    if (
      !Array.isArray(mathQuestion.content) ||
      !mathQuestion.content[0] ||
      typeof mathQuestion.content[0] !== 'object'
    ) {
      throw new Error('Expected a mental-math text result.');
    }
    const mathText = (mathQuestion.content[0] as { text?: unknown }).text;
    if (typeof mathText !== 'string') throw new Error('Expected a mental-math text result.');
    const mathVisible = JSON.parse(mathText).question;
    expect(mathVisible.choices).toHaveLength(4);
    expect(mathVisible).not.toHaveProperty('answer');
    const solution = generateQuestion(42, 0, 0).answer;
    const checked = await client.callTool({
      name: 'mental-math-sprint',
      arguments: { action: 'check', seed: 42, index: 0, level: 0, answer: solution },
    });
    expect(checked.isError).toBeUndefined();
    if (
      !Array.isArray(checked.content) ||
      !checked.content[0] ||
      typeof checked.content[0] !== 'object'
    ) {
      throw new Error('Expected a mental-math check result.');
    }
    const checkText = (checked.content[0] as { text?: unknown }).text;
    if (typeof checkText !== 'string') throw new Error('Expected a mental-math check result.');
    expect(JSON.parse(checkText)).toEqual({ correct: true });
    const invalidMath = await client.callTool({
      name: 'mental-math-sprint',
      arguments: { action: 'question', seed: 42, level: 101 },
    });
    expect(invalidMath.isError).toBe(true);
    const wordPuzzle = {
      groups: [
        { label: 'Animals', words: ['cat', 'dog', 'bird', 'fish'] },
        { label: 'Colors', words: ['red', 'blue', 'green', 'yellow'] },
        { label: 'Drinks', words: ['tea', 'coffee', 'water', 'juice'] },
        { label: 'Travel', words: ['train', 'bus', 'plane', 'boat'] },
      ],
    };
    const validWordPuzzle = await client.callTool({
      name: 'word-group-maker',
      arguments: { action: 'validate', ...wordPuzzle },
    });
    expect(validWordPuzzle.isError).toBeUndefined();
    if (
      !Array.isArray(validWordPuzzle.content) ||
      !validWordPuzzle.content[0] ||
      typeof validWordPuzzle.content[0] !== 'object'
    ) {
      throw new Error('Expected a word-puzzle result.');
    }
    const validText = (validWordPuzzle.content[0] as { text?: unknown }).text;
    if (typeof validText !== 'string') throw new Error('Expected a word-puzzle result.');
    expect(JSON.parse(validText)).toEqual({ valid: true, groupCount: 4, wordCount: 16 });
    const checkedWordGroup = await client.callTool({
      name: 'word-group-maker',
      arguments: { action: 'check', ...wordPuzzle, guess: ['fish', 'cat', 'dog', 'bird'] },
    });
    expect(checkedWordGroup.isError).toBeUndefined();
    if (
      !Array.isArray(checkedWordGroup.content) ||
      !checkedWordGroup.content[0] ||
      typeof checkedWordGroup.content[0] !== 'object'
    ) {
      throw new Error('Expected a word-puzzle check result.');
    }
    const checkedText = (checkedWordGroup.content[0] as { text?: unknown }).text;
    if (typeof checkedText !== 'string') throw new Error('Expected a word-puzzle check result.');
    expect(JSON.parse(checkedText)).toEqual({ correct: true });
    const invalidWordPuzzle = await client.callTool({
      name: 'word-group-maker',
      arguments: { action: 'check', ...wordPuzzle, guess: ['cat', 'cat', 'bird', 'fish'] },
    });
    expect(invalidWordPuzzle.isError).toBe(true);
    const preparedParty = await client.callTool({
      name: 'secret-word-party',
      arguments: { action: 'prepare', seed: 42, playerCount: 5, pairCount: 4 },
    });
    expect(preparedParty.isError).toBeUndefined();
    if (
      !Array.isArray(preparedParty.content) ||
      !preparedParty.content[0] ||
      typeof preparedParty.content[0] !== 'object'
    ) {
      throw new Error('Expected a party preparation result.');
    }
    const preparedText = (preparedParty.content[0] as { text?: unknown }).text;
    if (typeof preparedText !== 'string') throw new Error('Expected a party preparation result.');
    expect(JSON.parse(preparedText)).toEqual({ ready: true, playerCount: 5, privateCards: 5 });
    const tooFewPartyPlayers = await client.callTool({
      name: 'secret-word-party',
      arguments: { action: 'prepare', seed: 42, playerCount: 2, pairCount: 4 },
    });
    expect(tooFewPartyPlayers.isError).toBe(true);
    const privatePartyCard = await client.callTool({
      name: 'secret-word-party',
      arguments: {
        action: 'reveal-player',
        seed: 42,
        playerCount: 5,
        playerNumber: 2,
        wordPair: ['tea', 'coffee'],
      },
    });
    expect(privatePartyCard.isError).toBeUndefined();
    if (
      !Array.isArray(privatePartyCard.content) ||
      !privatePartyCard.content[0] ||
      typeof privatePartyCard.content[0] !== 'object'
    ) {
      throw new Error('Expected one explicitly revealed party card.');
    }
    const cardText = (privatePartyCard.content[0] as { text?: unknown }).text;
    if (typeof cardText !== 'string') throw new Error('Expected one explicitly revealed party card.');
    expect(Object.keys(JSON.parse(cardText)).sort()).toEqual(['playerNumber', 'role', 'word']);
    const hexStart = await client.callTool({
      name: 'hex-path-blocker',
      arguments: { action: 'start', seed: 42, radius: 3 },
    });
    expect(hexStart.isError).toBeUndefined();
    if (
      !Array.isArray(hexStart.content) ||
      !hexStart.content[0] ||
      typeof hexStart.content[0] !== 'object'
    ) {
      throw new Error('Expected a public hex board result.');
    }
    const hexStartText = (hexStart.content[0] as { text?: unknown }).text;
    if (typeof hexStartText !== 'string') throw new Error('Expected the public hex board.');
    const hexStartResult = JSON.parse(hexStartText);
    expect(hexStartResult.state.status).toBe('playing');
    expect(hexStartResult.cells).toHaveLength(37);
    const tooSmallHexBoard = await client.callTool({
      name: 'hex-path-blocker',
      arguments: { action: 'start', seed: 42, radius: 2 },
    });
    expect(tooSmallHexBoard.isError).toBe(true);
    const star = await client.callTool({
      name: 'chinese-checkers',
      arguments: { action: 'suggest', players: 6, moves: [{ from: 115, to: 102 }] },
    });
    expect(star.isError).toBeUndefined();
    const [starContent] = star.content as { text: string }[];
    const starTable = JSON.parse(starContent.text);
    expect(starTable).toMatchObject({ status: 'playing', turn: 2, moves: 1 });
    expect(starTable.legalMoves).toContainEqual(starTable.suggestion);
    const blockedStar = await client.callTool({
      name: 'chinese-checkers',
      arguments: { moves: [{ from: 115, to: 60 }] },
    });
    expect(blockedStar.isError).toBe(true);
    const uri = 'lumi://web-games/examples';
    const { contents } = await client.readResource({ uri });
    const content = contents[0];
    if (!('text' in content)) throw new Error('The examples resource must be text.');
    expect(JSON.parse(content.text)).toHaveProperty('dots-and-boxes');
    expect(JSON.parse(content.text)).toHaveProperty('mental-math-sprint');
    expect(JSON.parse(content.text)).toHaveProperty('word-group-maker');
    expect(JSON.parse(content.text)).toHaveProperty('secret-word-party');
    expect(JSON.parse(content.text)).toHaveProperty('hex-path-blocker');
    expect(JSON.parse(content.text)).toHaveProperty('vietnamese-daily-word-guess');
  } finally {
    await client.close();
  }
});
