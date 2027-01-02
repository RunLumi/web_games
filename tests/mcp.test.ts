import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { once } from 'node:events';
import { request as httpRequest } from 'node:http';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { httpServer } from '../mcp/http.ts';
import { readDeck as readBingoDeck } from '../src/apps/bingo/link.ts';
import { readBoard as readClimbBoard } from '../src/apps/snakes-and-ladders/board-link.ts';
import examples from '../mcp/examples.json' with { type: 'json' };
import { generateQuestion } from '../src/apps/mental-math-sprint/rules.ts';
import { readChallenge as readDominoDare } from '../src/apps/dominoes/link.ts';
import { readChallenge as readTrainDare } from '../src/apps/mexican-train/link.ts';
import dailyWordBankJson from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import { createDailyGame, type WordBank } from '../src/apps/vietnamese-daily-word-guess/rules.ts';

function textContent(result: unknown) {
  if (!result || typeof result !== 'object' || !('content' in result)) {
    throw new Error('Expected a text result.');
  }
  const content = (result as { content?: unknown }).content;
  if (!Array.isArray(content) || !content[0] || typeof content[0] !== 'object') {
    throw new Error('Expected a text result.');
  }
  const text = (content[0] as { text?: unknown }).text;
  if (typeof text !== 'string') throw new Error('Expected a text result.');
  return text;
}

const dailyWordBank = dailyWordBankJson as WordBank;

for (const mode of ['stdio', 'http'])
  test('Dots and Boxes MCP rules via ' + mode, { timeout: 30000 }, async (t) => {
    const client = new Client({ name: 'contract', version: '1' });
    if (mode === 'stdio') {
      await client.connect(
        new StdioClientTransport({ command: process.execPath, args: ['mcp/stdio.ts'] }),
      );
    } else {
      const server = httpServer().listen(0, '127.0.0.1');
      t.after(() => {
        server.closeAllConnections();
        server.close();
      });
      await once(server, 'listening');
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const url = new URL('http://127.0.0.1:' + address.port + '/mcp');
      assert.equal((await fetch(url, { headers: { Origin: 'https://example.org' } })).status, 403);
      assert.equal((await fetch(url)).status, 405);
      assert.equal((await fetch(new URL('/other', url))).status, 404);
      await client.connect(new StreamableHTTPClientTransport(url));
    }

    t.after(() => client.close());
    const listed = await client.listTools();
    assert.deepEqual(
      listed.tools.map((tool) => tool.name),
      [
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
      ],
    );
    const played = await client.callTool({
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
    assert.equal(played.isError, undefined);
    assert.deepEqual(JSON.parse(textContent(played)), {
      coordinateSystem: 'row and column start at 0; row 0 is at the top; columns increase left to right',
      status: 'finished',
      turn: 2,
      scores: [0, 1],
      moves: 4,
      horizontal: [[true], [true]],
      vertical: [[true, true]],
      boxes: [[1]],
    });
    const invalid = await client.callTool({
      name: 'dots-and-boxes',
      arguments: { rows: 1, cols: 1, moves: [{ orientation: 'vertical', row: 2, col: 0 }] },
    });
    assert.equal(invalid.isError, true);
    const boundary = await client.callTool({ name: 'dots-and-boxes', arguments: { rows: 0, cols: 1 } });
    assert.equal(boundary.isError, true);
    const mathQuestion = await client.callTool({
      name: 'mental-math-sprint',
      arguments: { action: 'question', seed: 42, index: 0, level: 0 },
    });
    const visible = JSON.parse(textContent(mathQuestion)).question;
    assert.equal('answer' in visible, false);
    assert.equal(visible.choices.length, 4);
    const solution = generateQuestion(42, 0, 0).answer;
    const checked = await client.callTool({
      name: 'mental-math-sprint',
      arguments: { action: 'check', seed: 42, index: 0, level: 0, answer: solution },
    });
    assert.deepEqual(JSON.parse(textContent(checked)), { correct: true });
    const badMathRequest = await client.callTool({
      name: 'mental-math-sprint',
      arguments: { action: 'question', seed: 42, level: 101 },
    });
    assert.equal(badMathRequest.isError, true);
    const wordPuzzle = {
      groups: [
        { label: 'Animals', words: ['cat', 'dog', 'bird', 'fish'] },
        { label: 'Colors', words: ['red', 'blue', 'green', 'yellow'] },
        { label: 'Drinks', words: ['tea', 'coffee', 'water', 'juice'] },
        { label: 'Travel', words: ['train', 'bus', 'plane', 'boat'] },
      ],
    };
    const validatedPuzzle = await client.callTool({
      name: 'word-group-maker',
      arguments: { action: 'validate', ...wordPuzzle },
    });
    assert.deepEqual(JSON.parse(textContent(validatedPuzzle)), {
      valid: true,
      groupCount: 4,
      wordCount: 16,
    });
    const rightGroup = await client.callTool({
      name: 'word-group-maker',
      arguments: { action: 'check', ...wordPuzzle, guess: ['fish', 'cat', 'dog', 'bird'] },
    });
    assert.deepEqual(JSON.parse(textContent(rightGroup)), { correct: true });
    const wrongGroup = await client.callTool({
      name: 'word-group-maker',
      arguments: { action: 'check', ...wordPuzzle, guess: ['cat', 'red', 'tea', 'train'] },
    });
    assert.deepEqual(JSON.parse(textContent(wrongGroup)), { correct: false });
    const invalidWordPuzzle = await client.callTool({
      name: 'word-group-maker',
      arguments: {
        action: 'validate',
        groups: [
          ...wordPuzzle.groups.slice(0, 3),
          { label: 'Other', words: ['cat', 'bus', 'plane', 'boat'] },
        ],
      },
    });
    assert.equal(invalidWordPuzzle.isError, true);
    const preparedParty = await client.callTool({
      name: 'secret-word-party',
      arguments: { action: 'prepare', seed: 42, playerCount: 3, pairCount: 4 },
    });
    const preparedText = JSON.parse(textContent(preparedParty));
    assert.deepEqual(preparedText, { ready: true, playerCount: 3, privateCards: 3 });
    assert.equal('undercoverPlayer' in preparedText, false);
    const tooFewPartyPlayers = await client.callTool({
      name: 'secret-word-party',
      arguments: { action: 'prepare', seed: 42, playerCount: 2, pairCount: 4 },
    });
    assert.equal(tooFewPartyPlayers.isError, true);
    const privateCard = await client.callTool({
      name: 'secret-word-party',
      arguments: {
        action: 'reveal-player',
        seed: 42,
        playerCount: 5,
        playerNumber: 2,
        wordPair: ['tea', 'coffee'],
      },
    });
    const privateText = JSON.parse(textContent(privateCard));
    assert.deepEqual(Object.keys(privateText).sort(), ['playerNumber', 'role', 'word']);
    assert.equal(privateText.playerNumber, 2);
    const blankCards = await Promise.all(
      Array.from({ length: 12 }, (_, index) =>
        client.callTool({
          name: 'secret-word-party',
          arguments: {
            action: 'reveal-player',
            seed: 42,
            playerCount: 12,
            imposterMode: 'none',
            playerNumber: index + 1,
            wordPair: ['tea', 'coffee'],
          },
        }),
      ),
    );
    const cardFor = async (imposterMode?: string) =>
      Promise.all(
        [1, 2, 3].map(async (playerNumber) =>
          JSON.parse(
            textContent(
              await client.callTool({
                name: 'secret-word-party',
                arguments: {
                  action: 'reveal-player',
                  seed: 42,
                  playerCount: 3,
                  playerNumber,
                  wordPair: ['tea', 'coffee'],
                  ...(imposterMode && { imposterMode }),
                },
              }),
            ),
          ),
        ),
      );
    assert.deepEqual(await cardFor('hint'), await cardFor());
    const blankWords = blankCards.map((card) => JSON.parse(textContent(card)).word);
    assert.equal(blankWords.filter((word) => word === '').length, 1);
    const missingPair = await client.callTool({
      name: 'secret-word-party',
      arguments: { action: 'reveal-player', seed: 42, playerCount: 5, playerNumber: 2 },
    });
    assert.equal(missingPair.isError, true);
    const uri = 'lumi://web-games/examples';
    assert.ok((await client.listResources()).resources.some((resource) => resource.uri === uri));
    const { contents } = await client.readResource({ uri });
    assert.ok('text' in contents[0]);
    assert.deepEqual(JSON.parse(contents[0].text), examples);
    assert.deepEqual(examples['word-group-maker'].guess, ['cat', 'dog', 'bird', 'fish']);
    assert.deepEqual(examples['secret-word-party'], {
      action: 'prepare',
      seed: 42,
      playerCount: 5,
      pairCount: 4,
    });
    const hexStart = await client.callTool({
      name: 'hex-path-blocker',
      arguments: { action: 'start', seed: 42, radius: 3 },
    });
    const hexStartResult = JSON.parse(textContent(hexStart));
    assert.equal(hexStartResult.state.status, 'playing');
    assert.equal(hexStartResult.cells.length, 37);
    assert.equal(hexStartResult.state.blocked.length, 8);
    const hexSimulated = await client.callTool({
      name: 'hex-path-blocker',
      arguments: { action: 'simulate', seed: 42, radius: 3, moves: [0] },
    });
    assert.equal(JSON.parse(textContent(hexSimulated)).state.moves, 1);
    const tooSmallHexBoard = await client.callTool({
      name: 'hex-path-blocker',
      arguments: { action: 'start', seed: 42, radius: 2 },
    });
    assert.equal(tooSmallHexBoard.isError, true);
    const blockedRunner = await client.callTool({
      name: 'hex-path-blocker',
      arguments: { action: 'simulate', seed: 42, radius: 3, moves: [hexStartResult.state.runner] },
    });
    assert.equal(blockedRunner.isError, true);
    assert.deepEqual(examples['hex-path-blocker'], {
      action: 'simulate',
      seed: 42,
      radius: 3,
      moves: [0],
    });
    const dateKey = '2026-12-21';
    const dailyStart = await client.callTool({
      name: 'vietnamese-daily-word-guess',
      arguments: { action: 'start', dateKey },
    });
    const startedState = JSON.parse(textContent(dailyStart)).state;
    assert.equal(startedState.status, 'playing');
    assert.equal('answer' in startedState, false);
    const dailyAnswer = createDailyGame(dateKey, dailyWordBank).answer;
    const dailyMiss = dailyWordBank.guesses.find((word) => word !== dailyAnswer)!;
    const dailyGuess = await client.callTool({
      name: 'vietnamese-daily-word-guess',
      arguments: { action: 'guess', dateKey, guess: dailyMiss },
    });
    const guessedState = JSON.parse(textContent(dailyGuess)).state;
    assert.equal(guessedState.guesses.length, 1);
    assert.equal('answer' in guessedState, false);
    const dailySolve = await client.callTool({
      name: 'vietnamese-daily-word-guess',
      arguments: { action: 'solve', dateKey },
    });
    assert.equal(JSON.parse(textContent(dailySolve)).answer, dailyAnswer);
    const invalidDailyDate = await client.callTool({
      name: 'vietnamese-daily-word-guess',
      arguments: { action: 'start', dateKey: '2026-2-3' },
    });
    assert.equal(invalidDailyDate.isError, true);
    assert.deepEqual(examples['vietnamese-daily-word-guess'], { action: 'start', dateKey });
    const gomoku = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'gomoku', arguments: args });
    const suggested = JSON.parse(textContent(await gomoku(examples.gomoku)));
    assert.equal(suggested.status, 'playing');
    assert.equal(suggested.turn, 'X');
    assert.ok(
      Number.isInteger(suggested.suggestion) && !examples.gomoku.moves.includes(suggested.suggestion),
    );
    const fiveMoves = [3, 2, 4, 8, 5, 210, 6, 212, 7];
    const won = JSON.parse(textContent(await gomoku({ moves: fiveMoves })));
    assert.equal(won.status, 'won');
    assert.deepEqual(won.line, [3, 4, 5, 6, 7]);
    assert.equal(won.board[0], '..OXXXXXO......');
    const blocked = JSON.parse(textContent(await gomoku({ rule: 'blocked', moves: fiveMoves })));
    assert.equal(blocked.status, 'playing');
    for (const bad of [{ moves: [7, 7] }, { moves: [225] }, { level: 'hard' }, { rule: 'renju' }]) {
      assert.equal((await gomoku(bad)).isError, true, JSON.stringify(bad));
    }
    const ultimate = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'ultimate-tic-tac-toe', arguments: args });
    const example = examples['ultimate-tic-tac-toe'];
    const reply = JSON.parse(textContent(await ultimate(example)));
    assert.equal(reply.status, 'playing');
    assert.equal(reply.turn, 'O');
    assert.equal(reply.nextBoard, 0);
    assert.equal(Math.floor(reply.suggestion / 9), 0, 'the suggestion obeys the forced board');
    assert.ok(!example.moves.includes(reply.suggestion));
    const xWins = [80, 72, 4, 36, 5, 49, 42, 58, 43, 63, 3, 35, 79, 67, 44, 76, 78];
    const ended = JSON.parse(textContent(await ultimate({ moves: xWins })));
    assert.equal(ended.status, 'won');
    assert.equal(ended.winner, 'X');
    assert.deepEqual(ended.line, [0, 4, 8]);
    assert.deepEqual(ended.boards[0], { squares: '...XXX...', result: 'X' });
    for (const bad of [
      { moves: [40, 0] },
      { moves: [40, 40] },
      { moves: [81] },
      { level: 'hard' },
      { rule: 'misere' },
    ]) {
      assert.equal((await ultimate(bad)).isError, true, JSON.stringify(bad));
    }
    const fourInARow = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'four-in-a-row', arguments: args });
    const threatened = JSON.parse(textContent(await fourInARow(examples['four-in-a-row'])));
    assert.equal(threatened.status, 'playing');
    assert.equal(threatened.turn, 'O');
    assert.equal(threatened.suggestion, 3, 'the suggestion blocks three in a column');
    const finished = JSON.parse(textContent(await fourInARow({ moves: [3, 0, 3, 0, 3, 0, 3] })));
    assert.equal(finished.status, 'won');
    assert.equal(finished.winner, 'X');
    assert.deepEqual(finished.line, [17, 24, 31, 38]);
    assert.equal(finished.board.at(-1), 'O..X...');
    const large = JSON.parse(textContent(await fourInARow({ board: 'large', moves: [8] })));
    assert.equal(large.board.at(-1), '........X');
    for (const bad of [
      { moves: [7] },
      { moves: [0, 0, 0, 0, 0, 0, 0] },
      { moves: [3, 0, 3, 0, 3, 0, 3, 0] },
      { level: 'hard' },
      { board: 'huge' },
    ]) {
      assert.equal((await fourInARow(bad)).isError, true, JSON.stringify(bad));
    }
    const reversi = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'reversi', arguments: args });
    const reversiMove = JSON.parse(textContent(await reversi(examples.reversi)));
    assert.equal(reversiMove.turn, 'L');
    assert.ok(reversiMove.legalMoves.includes(reversiMove.suggestion));
    const opened = JSON.parse(textContent(await reversi({ moves: [19] })));
    assert.deepEqual(opened.scores, { dark: 4, light: 1 });
    assert.deepEqual(opened.flipped, [27]);
    assert.equal(opened.board[2], '...D....');
    const swept = [44, 29, 20, 45, 38, 43, 52, 37, 34];
    const over = JSON.parse(textContent(await reversi({ moves: swept })));
    assert.equal(over.winner, 'D');
    assert.deepEqual(over.scores, { dark: 13, light: 0 });
    const small = JSON.parse(textContent(await reversi({ board: 'small' })));
    assert.deepEqual(small.legalMoves, [8, 13, 22, 27]);
    for (const bad of [
      { moves: [0] },
      { moves: [64] },
      { moves: [...swept, 0] },
      { action: 'suggest', moves: swept },
      { level: 'hard' },
      { board: 'large' },
    ]) {
      assert.equal((await reversi(bad)).isError, true, JSON.stringify(bad));
    }
    const mancala = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'mancala', arguments: args });
    const sown = JSON.parse(textContent(await mancala(examples.mancala)));
    assert.equal(sown.turn, 1);
    assert.equal(sown.anotherTurn, true);
    assert.deepEqual(sown.player1Pits, [4, 4, 0, 5, 5, 5]);
    assert.ok(sown.legalMoves.includes(sown.suggestion));
    const shortGame = [2, 5, 8, 9, 0, 10, 0, 11, 0, 12];
    const shortEnd = JSON.parse(textContent(await mancala({ moves: shortGame })));
    assert.equal(shortEnd.winner, 1);
    assert.deepEqual(shortEnd.scores, { player1: 41, player2: 7 });
    const relay = JSON.parse(textContent(await mancala({ rule: 'avalanche', moves: [0] })));
    assert.deepEqual(relay.player1Pits, [1, 4, 1, 10, 1, 1]);
    assert.deepEqual(relay.player2Pits, [3, 0, 2, 9, 2, 9]);
    for (const bad of [
      { moves: [6] },
      { moves: [7] },
      { moves: [13] },
      { moves: [...shortGame, 0] },
      { action: 'suggest', moves: shortGame },
      { level: 'hard' },
      { rule: 'huge' },
    ]) {
      assert.equal((await mancala(bad)).isError, true, JSON.stringify(bad));
    }
    const checkers = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'checkers', arguments: args });
    const checkersOpening = JSON.parse(textContent(await checkers(examples.checkers)));
    assert.equal(checkersOpening.turn, 2);
    assert.deepEqual(checkersOpening.pieces, { player1: 12, player2: 12 });
    assert.ok(
      checkersOpening.legalMoves.some((move: object) =>
        isDeepStrictEqual(move, checkersOpening.suggestion),
      ),
    );
    const checkersWin = [
      2851, 1114, 2257, 538, 2721, 657, 2981, 1244, 2131, 794, 2387, 332, 1221, 1502, 343, 1509, 1697,
      2586, 1672, 1374, 2391, 462, 1477, 74, 3178, 204, 339, 1217,
    ].map((step) => ({ from: Math.floor(step / 64), to: step % 64 }));
    const checkersEnd = JSON.parse(textContent(await checkers({ moves: checkersWin })));
    assert.equal(checkersEnd.status, 'won');
    assert.equal(checkersEnd.winner, 1);
    const wideBoard = JSON.parse(textContent(await checkers({ rule: 'international' })));
    assert.equal(wideBoard.rows.length, 10);
    assert.equal(wideBoard.legalMoves.length, 9);
    const opening = { from: 40, to: 33 };
    for (const bad of [
      { moves: [{ from: 40, to: 40 }] },
      { moves: [opening, opening] },
      { moves: [{ from: 40, to: 64 }] },
      { moves: [{ from: 40, to: 100 }] },
      { moves: [...checkersWin, opening] },
      { action: 'suggest', moves: checkersWin },
      { level: 'hard' },
      { rule: 'house' },
    ]) {
      assert.equal((await checkers(bad)).isError, true, JSON.stringify(bad));
    }

    const morris = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'nine-mens-morris', arguments: args });
    const morrisOpening = JSON.parse(textContent(await morris(examples['nine-mens-morris'])));
    assert.equal(morrisOpening.turn, 1);
    assert.equal(morrisOpening.phase, 'place');
    assert.deepEqual(morrisOpening.inHand, { player1: 8, player2: 8 });
    assert.equal(morrisOpening.legalMoves.length, 22);
    assert.ok(
      morrisOpening.legalMoves.some((move: object) => isDeepStrictEqual(move, morrisOpening.suggestion)),
    );
    const placing = [9, 15, 12, 10, 17, 8, 14, 1, 13].map((to) => ({ to }));
    const morrisMill = JSON.parse(textContent(await morris({ moves: placing })));
    assert.equal(morrisMill.phase, 'take');
    assert.equal(morrisMill.turn, 1);
    const morrisWin = [
      ...placing,
      { from: 1 },
      ...[1, 23, 0, 2, 7, 6, 5, 3, 4].map((to) => ({ to })),
      { from: 12, to: 11 },
    ];
    const morrisEnd = JSON.parse(textContent(await morris({ moves: morrisWin })));
    assert.equal(morrisEnd.status, 'won');
    assert.equal(morrisEnd.winner, 1);
    assert.deepEqual(morrisEnd.pieces, { player1: 9, player2: 8 });
    const smallBoard = JSON.parse(textContent(await morris({ rule: 'six' })));
    assert.equal(smallBoard.owners, '0'.repeat(16));
    for (const bad of [
      { moves: [{}] },
      { moves: [{ to: 24 }] },
      { moves: [{ to: 3 }, { to: 3 }] },
      { moves: [{ from: 0, to: 1 }] },
      { moves: [...placing, { to: 5 }] },
      { moves: [...morrisWin, { from: 11, to: 12 }] },
      { action: 'suggest', moves: morrisWin },
      { rule: 'six', moves: [{ to: 16 }] },
      { level: 'hard' },
      { rule: 'house' },
    ]) {
      assert.equal((await morris(bad)).isError, true, JSON.stringify(bad));
    }
    const sea = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'sea-battle', arguments: args });
    const seaShot = JSON.parse(textContent(await sea(examples['sea-battle'])));
    assert.deepEqual(seaShot.afloat, [5, 4, 3, 3, 2]);
    assert.ok([34, 43, 54].includes(seaShot.suggestion));
    assert.ok(seaShot.best.includes(seaShot.suggestion));
    const seaFleet = JSON.parse(textContent(await sea({ action: 'fleet', rule: 'again', seed: 5 })));
    assert.deepEqual(
      seaFleet.fleet.map((ship: number[]) => ship.length),
      [4, 3, 3, 2, 2, 2, 1, 1, 1, 1],
    );
    const afterSinking = JSON.parse(
      textContent(await sea({ rule: 'small', sunk: [[0, 1, 2, 3]], level: 'medium' })),
    );
    assert.deepEqual(afterSinking.afloat, [3, 3, 2]);
    for (const bad of [
      { misses: [100] },
      { rule: 'small', misses: [64] },
      { misses: [4], hits: [4] },
      { sunk: [[0, 2]] },
      { rule: 'again', hits: [10], sunk: [[0]] },
      { misses: Array.from({ length: 100 }, (_, cell) => cell) },
      { rule: 'house' },
      { seed: -1 },
    ]) {
      assert.equal((await sea(bad)).isError, true, JSON.stringify(bad));
    }
    const schulte = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'schulte-table', arguments: args });
    const schulteTable = JSON.parse(textContent(await schulte(examples['schulte-table'])));
    assert.deepEqual(schulteTable.rows.flat().sort(), ['1', '2', '3', '4', '5', 'r1', 'r2', 'r3', 'r4']);
    assert.equal(schulteTable.next, '1');
    const walked = JSON.parse(
      textContent(
        await schulte({
          ...examples['schulte-table'],
          solve: false,
          taps: [schulteTable.path[1], ...schulteTable.path],
        }),
      ),
    );
    assert.deepEqual(
      [walked.finished, walked.misses, walked.next, 'path' in walked],
      [true, 1, null, false],
    );
    const largest = JSON.parse(textContent(await schulte({ size: 7, order: 'down', taps: [] })));
    assert.deepEqual([largest.rows.flat().length, largest.next], [49, '49']);
    for (const bad of [
      { size: 8 },
      { size: 3, taps: [9] },
      { order: 'sideways' },
      { seed: -1 },
      { taps: Array.from({ length: 201 }, () => 0) },
    ]) {
      assert.equal((await schulte(bad)).isError, true, JSON.stringify(bad));
    }
    const memory = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'sequence-memory', arguments: args });
    const repeated = JSON.parse(textContent(await memory(examples['sequence-memory'])));
    assert.deepEqual(
      [repeated.complete, repeated.correct, repeated.mistakeAt, repeated.sequence],
      [true, 4, null, [0, 1, 8, 5]],
    );
    const slipped = JSON.parse(
      textContent(await memory({ board: 9, order: 'forward', seed: 7, length: 4, taps: [0, 1, 7] })),
    );
    assert.deepEqual(
      [slipped.complete, slipped.correct, slipped.mistakeAt, 'sequence' in slipped],
      [false, 2, 2, false],
    );
    const longest = JSON.parse(textContent(await memory({ board: 16, length: 100, solve: true })));
    assert.equal(longest.sequence.length, 100);
    for (const bad of [
      { board: 5 },
      { board: 4, taps: [4] },
      { length: 2, taps: [0, 1, 2] },
      { length: 101 },
      { length: 0 },
      { order: 'sideways' },
      { seed: -1 },
    ]) {
      assert.equal((await memory(bad)).isError, true, JSON.stringify(bad));
    }
    const tiles = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'nonogram', arguments: args });
    const blank = JSON.parse(textContent(await tiles(examples.nonogram)));
    assert.equal(blank.solved, false);
    assert.equal('picture' in blank, false);
    assert.equal(blank.rows.length, 5);
    let mosaic = blank;
    for (let step = 0; mosaic.next && step < 50; step++) {
      mosaic = JSON.parse(textContent(await tiles({ ...examples.nonogram, marks: mosaic.next.marks })));
    }
    assert.equal(mosaic.solved, true);
    const { picture } = JSON.parse(textContent(await tiles({ ...examples.nonogram, solve: true })));
    assert.deepEqual(
      picture,
      mosaic.board.map((row: string) => row.replaceAll('x', '.')),
    );
    const misled = picture.join('').indexOf('.');
    const wrongMark = `${'0'.repeat(misled)}1${'0'.repeat(24 - misled)}`;
    const corrected = JSON.parse(textContent(await tiles({ ...examples.nonogram, marks: wrongMark })));
    assert.equal(corrected.next.reason, 'wrong');
    assert.deepEqual(corrected.next.at, [misled]);
    for (const bad of [
      { size: 7 },
      { seed: -1 },
      { size: 5, marks: '012' },
      { size: 5, marks: '3'.repeat(25) },
    ]) {
      assert.equal((await tiles(bad)).isError, true, JSON.stringify(bad));
    }

    const lake = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'hashi', arguments: args });
    const empty = JSON.parse(textContent(await lake(examples.hashi)));
    assert.equal(empty.solved, false);
    assert.equal('solution' in empty, false);
    assert.equal(empty.islands.length, 12);
    let crossing = empty;
    for (let step = 0; crossing.next && step < 60; step++) {
      const { bridges } = crossing.next;
      crossing = JSON.parse(textContent(await lake({ ...examples.hashi, bridges })));
    }
    assert.equal(crossing.solved, true);
    const { solution: allBridges } = JSON.parse(
      textContent(await lake({ ...examples.hashi, solve: true })),
    );
    assert.equal(allBridges, crossing.bridges);
    const tooMany = empty.links.findIndex(
      ({ most }: { most: number }, link: number) => most > Number(allBridges[link]),
    );
    const extra = [...empty.bridges].with(tooMany, String(Number(allBridges[tooMany]) + 1)).join('');
    const warned = JSON.parse(textContent(await lake({ ...examples.hashi, bridges: extra })));
    assert.equal(warned.next.reason, 'wrong');
    assert.deepEqual(warned.next.adds, [{ link: tooMany, count: -1 }]);
    for (const bad of [
      { width: 9 },
      { level: 'medium' },
      { seed: -1 },
      { bridges: '01' },
      { bridges: '3'.repeat(empty.links.length) },
    ]) {
      assert.equal((await lake(bad)).isError, true, JSON.stringify(bad));
    }

    const sums = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'kakuro', arguments: args });
    const unsolved = JSON.parse(textContent(await sums(examples.kakuro)));
    assert.equal(unsolved.solved, false);
    assert.equal('solution' in unsolved, false);
    assert.match(unsolved.digits, /^0+$/);
    let adding = unsolved;
    for (let step = 0; adding.next && step < 60; step++) {
      const { digits } = adding.next;
      adding = JSON.parse(textContent(await sums({ ...examples.kakuro, digits })));
    }
    assert.equal(adding.solved, true);
    assert.ok(adding.runs.every(({ state }: { state: string }) => state === 'done'));
    const { solution: allDigits } = JSON.parse(
      textContent(await sums({ ...examples.kakuro, solve: true })),
    );
    assert.equal(allDigits, adding.digits);
    const slip = [...unsolved.digits].with(0, String((Number(allDigits[0]) % 9) + 1)).join('');
    const wrongSum = JSON.parse(textContent(await sums({ ...examples.kakuro, digits: slip })));
    assert.deepEqual(
      { reason: wrongSum.next.reason, cell: wrongSum.next.cell, digits: wrongSum.next.digits },
      { reason: 'wrong', cell: 0, digits: unsolved.digits },
    );
    for (const bad of [
      { width: 7 },
      { level: 'medium' },
      { seed: -1 },
      { digits: '01' },
      { digits: 'x'.repeat(unsolved.cells.length) },
    ]) {
      assert.equal((await sums(bad)).isError, true, JSON.stringify(bad));
    }

    const stones = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'futoshiki', arguments: args });
    const water = JSON.parse(textContent(await stones(examples.futoshiki)));
    assert.deepEqual([water.givens.length, water.solved], [25, false]);
    assert.equal('solution' in water, false);
    let stepping = water;
    for (let step = 0; stepping.next && step < 30; step++) {
      const { digits } = stepping.next;
      stepping = JSON.parse(textContent(await stones({ ...examples.futoshiki, digits })));
    }
    assert.equal(stepping.solved, true);
    const across = JSON.parse(textContent(await stones({ ...examples.futoshiki, solve: true })));
    assert.equal(across.solution, stepping.digits);
    for (const [low, high] of water.signs) assert.ok(across.solution[low] < across.solution[high]);
    // The largest digit on the smaller side of a sign can never be right.
    const at = water.signs.findIndex(([low]: [number, number]) => water.givens[low] === '0');
    const [low] = water.signs[at];
    const sinking = `${water.givens.slice(0, low)}5${water.givens.slice(low + 1)}`;
    const sunk = JSON.parse(textContent(await stones({ ...examples.futoshiki, digits: sinking })));
    assert.ok(sunk.clashes.signs.includes(at));
    assert.deepEqual([sunk.next.reason, sunk.next.cell, sunk.next.digit], ['wrong', low, 0]);
    for (const bad of [
      { size: 8 },
      { level: 'expert' },
      { seed: -1 },
      { size: 5, digits: '000' },
      { size: 5, digits: '9'.repeat(25) },
    ]) {
      assert.equal((await stones(bad)).isError, true, JSON.stringify(bad));
    }

    const tape = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'binary-puzzle', arguments: args });
    const punched = JSON.parse(textContent(await tape(examples['binary-puzzle'])));
    assert.deepEqual([punched.givens.length, punched.solved, punched.clashes], [36, false, []]);
    assert.equal('solution' in punched, false);
    let reel = punched;
    for (let step = 0; reel.next && step < 36; step++) {
      const { cells } = reel.next;
      reel = JSON.parse(textContent(await tape({ ...examples['binary-puzzle'], cells })));
    }
    assert.equal(reel.solved, true);
    const whole = JSON.parse(textContent(await tape({ ...examples['binary-puzzle'], solve: true })));
    assert.equal(whole.solution, reel.cells);
    const tear = punched.givens.indexOf('.');
    const torn = `${punched.givens.slice(0, tear)}${1 - Number(whole.solution[tear])}${punched.givens.slice(tear + 1)}`;
    const mended = JSON.parse(textContent(await tape({ ...examples['binary-puzzle'], cells: torn })));
    assert.deepEqual([mended.next.reason, mended.next.cell, mended.next.bit], ['wrong', tear, -1]);
    assert.equal(mended.next.cells, punched.givens);
    for (const bad of [
      { size: 7 },
      { level: 'expert' },
      { seed: -1 },
      { size: 6, cells: '000' },
      { size: 6, cells: '.'.repeat(36) },
      { size: 6, cells: '2'.repeat(36) },
    ]) {
      assert.equal((await tape(bad)).isError, true, JSON.stringify(bad));
    }

    const stamps = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'killer-sudoku', arguments: args });
    const album = JSON.parse(textContent(await stamps(examples['killer-sudoku'])));
    assert.deepEqual([album.digits, album.solved, album.clashes], ['0'.repeat(36), false, []]);
    assert.equal('solution' in album, false);
    assert.equal(
      album.cages.reduce((all: number, { sum }: { sum: number }) => all + sum, 0),
      6 * 21,
    );
    let sheet = album;
    for (let step = 0; sheet.next && step < 36; step++) {
      const { digits } = sheet.next;
      sheet = JSON.parse(textContent(await stamps({ ...examples['killer-sudoku'], digits })));
    }
    assert.equal(sheet.solved, true);
    assert.ok(sheet.cages.every(({ state }: { state: string }) => state === 'done'));
    const album9 = { size: 9, level: 'hard', seed: 2, solve: true };
    assert.match(JSON.parse(textContent(await stamps(album9))).solution, /^[1-9]{81}$/);
    const misprint = String((Number(sheet.digits[0]) % 6) + 1) + '0'.repeat(35);
    const found = JSON.parse(
      textContent(await stamps({ ...examples['killer-sudoku'], digits: misprint })),
    );
    assert.deepEqual([found.next.reason, found.next.cell, found.next.digit], ['wrong', 0, 0]);
    assert.equal(found.next.digits, album.digits);
    for (const bad of [
      { size: 7 },
      { level: 'expert' },
      { seed: -1 },
      { digits: '01' },
      { digits: '7'.repeat(36) },
      { digits: 'x'.repeat(36) },
    ]) {
      assert.equal((await stamps(bad)).isError, true, JSON.stringify(bad));
    }

    const shore = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'jigsaw-sudoku', arguments: args });
    const sand = JSON.parse(textContent(await shore(examples['jigsaw-sudoku'])));
    assert.deepEqual([sand.digits, sand.solved, sand.clashes], [sand.givens, false, []]);
    assert.equal('solution' in sand, false);
    assert.match(sand.areas, /^[0-5]{36}$/);
    const told = new Set<string>();
    for (const args of [examples['jigsaw-sudoku'], { size: 9, level: 'hard', seed: 2 }]) {
      let glass = JSON.parse(textContent(await shore(args)));
      for (let step = 0; glass.next && step < 81; step++) {
        told.add(glass.next.reason);
        if (glass.next.keeps) assert.ok(glass.next.keeps[0].digits.length);
        glass = JSON.parse(textContent(await shore({ ...args, digits: glass.next.digits })));
      }
      assert.equal(glass.solved, true);
    }
    assert.ok(told.has('taken') || told.has('kept'), [...told].join());
    const sevens = { size: 7, level: 'hard', seed: 2, solve: true };
    assert.match(JSON.parse(textContent(await shore(sevens))).solution, /^[1-7]{49}$/);
    for (const bad of [
      { size: 8 },
      { level: 'expert' },
      { seed: -1 },
      { digits: '01' },
      // The given digits are missing.
      { digits: '0'.repeat(36) },
      { digits: 'x'.repeat(36) },
    ]) {
      assert.equal((await shore(bad)).isError, true, JSON.stringify(bad));
    }

    const search = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'word-search', arguments: args });
    const summer = JSON.parse(textContent(await search(examples['word-search'])));
    assert.deepEqual([summer.size, summer.rows.length, 'answers' in summer], [8, 8, false]);
    assert.ok(summer.words.includes('ICE CREAM'));
    assert.match(summer.url, /^https:\/\/runlumi\.app\/webgames\/word-search#o=v1\./);
    const answered = JSON.parse(textContent(await search({ ...examples['word-search'], solve: true })));
    assert.deepEqual(answered.rows, summer.rows);
    for (const { word, line } of answered.answers) {
      const tried = JSON.parse(textContent(await search({ ...examples['word-search'], line })));
      assert.equal(tried.found, word);
    }
    const missed = await search({ ...examples['word-search'], line: [0, 10] });
    assert.equal(JSON.parse(textContent(missed)).found, null);
    for (const bad of [
      { words: ['one'] },
      { words: ['same', 'Same'] },
      { words: ['a', 'bee'] },
      { words: ['abcdefghijklmnop', 'bee'] },
      { words: Array.from({ length: 21 }, (_, index) => `word${index}`) },
      { words: ['sun', 'moon'], level: 'expert' },
      { words: ['sun', 'moon'], seed: -1 },
    ]) {
      assert.equal((await search(bad)).isError, true, JSON.stringify(bad));
    }

    const cross = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'crossword-maker', arguments: args });
    const capital = examples['crossword-maker'];
    const made = JSON.parse(textContent(await cross(capital)));
    assert.equal(made.across.length + made.down.length, 4);
    assert.doesNotMatch(JSON.stringify({ ...made, url: '' }), /PARIS|answer|solution/);
    assert.match(made.url, /^https:\/\/runlumi\.app\/webgames\/crossword-maker#o=v1\./);
    const unlocked = JSON.parse(textContent(await cross({ ...capital, solve: true })));
    assert.deepEqual(unlocked.rows, made.rows);
    assert.ok([...unlocked.across, ...unlocked.down].some(({ answer }) => answer === 'PARIS'));
    const right = unlocked.solution.join(' ');
    const proved = JSON.parse(textContent(await cross({ ...capital, marks: right })));
    assert.deepEqual([proved.solved, proved.wrong], [true, []]);
    const lower = JSON.parse(textContent(await cross({ ...capital, marks: right.toLowerCase() })));
    assert.deepEqual([lower.solved, lower.wrong], [true, []]);
    const first = right.split(' ').findIndex((letter: string) => letter !== '.');
    const spoiled = right.split(' ').with(first, 'X').join(' ');
    const wrong = JSON.parse(textContent(await cross({ ...capital, marks: spoiled })));
    assert.deepEqual([wrong.solved, wrong.wrong], [false, [first]]);
    const pair = (word: string, clue = 'clue') => ({ word, clue });
    for (const bad of [
      { words: [pair('one')] },
      { words: [pair('same'), pair('Same')] },
      { words: [pair('a'), pair('bee')] },
      { words: [pair('bee'), pair('sea', ' ')] },
      { words: [pair('abcdefghijklmnop'), pair('bee')] },
      { words: Array.from({ length: 21 }, (_, index) => pair(`word${index}`)) },
      { ...capital, seed: -1 },
      { ...capital, marks: 'A B' },
    ]) {
      assert.equal((await cross(bad)).isError, true, JSON.stringify(bad));
    }

    const wire = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'number-path', arguments: args });
    const met = new Set<string>();
    for (const args of [examples['number-path'], { size: 8, level: 'hard', seed: 2 }]) {
      let plate = JSON.parse(textContent(await wire(args)));
      assert.deepEqual([plate.reached, plate.solved, plate.clashes], [0, false, []]);
      assert.equal('solution' in plate || 'path' in plate, false);
      for (let step = 0; plate.next && step < 64; step++) {
        met.add(plate.next.reason);
        plate = JSON.parse(textContent(await wire({ ...args, lines: plate.next.lines })));
      }
      assert.deepEqual([plate.solved, plate.reached], [true, plate.numbers.length]);
      const told = JSON.parse(textContent(await wire({ ...args, solve: true })));
      assert.equal(told.solution, plate.lines);
      assert.equal(new Set(told.path).size, plate.numbers.length);
    }
    assert.ok(met.has('trap'), [...met].join());
    for (const bad of [
      { size: 9 },
      { level: 'expert' },
      { seed: -1 },
      { lines: '01' },
      // Off the board on the right.
      { lines: '000001' + '0'.repeat(30) },
      { lines: '4'.repeat(36) },
      // A ring with a tail, which must not be followed for ever.
      { lines: '3300001' + '0'.repeat(29) },
    ]) {
      assert.equal((await wire(bad)).isError, true, JSON.stringify(bad));
    }

    const camp = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'tents-and-trees', arguments: args });
    const seen = new Set<string>();
    for (const args of [examples['tents-and-trees'], { size: 10, level: 'hard', seed: 27 }]) {
      let site = JSON.parse(textContent(await camp(args)));
      assert.deepEqual([site.tents, site.solved, site.clashes], [0, false, []]);
      assert.equal('solution' in site, false);
      assert.equal(
        site.rowCounts.reduce((sum: number, count: number) => sum + count),
        site.trees.length,
      );
      for (let step = 0; site.next && step < 100; step++) {
        seen.add(site.next.reason);
        site = JSON.parse(textContent(await camp({ ...args, marks: site.next.marks })));
      }
      assert.deepEqual([site.solved, site.tents, site.clashes], [true, site.trees.length, []]);
      const told = JSON.parse(textContent(await camp({ ...args, solve: true })));
      assert.ok(told.solution.every((cell: number) => site.marks[cell] === '2'));
      // A tent in a wrong place is named before anything else.
      const wrong = [...site.marks].findIndex(
        (_, cell) => ![...told.solution, ...told.trees].includes(cell),
      );
      const marks = [...told.marks].map((mark, cell) => (cell === wrong ? '2' : mark)).join('');
      const { next } = JSON.parse(textContent(await camp({ ...args, marks })));
      assert.deepEqual([next.reason, next.cells, next.marks], ['wrong', [wrong], told.marks]);
    }
    assert.ok(seen.has('tree') && seen.has('room'), [...seen].join());
    const { trees } = JSON.parse(textContent(await camp({})));
    for (const bad of [
      { size: 7 },
      { level: 'expert' },
      { seed: 2 ** 32 },
      { marks: '00' },
      { marks: '3'.repeat(36) },
      // A tent on a tree.
      { marks: '0'.repeat(trees[0]) + '2' + '0'.repeat(35 - trees[0]) },
    ]) {
      assert.equal((await camp(bad)).isError, true, JSON.stringify(bad));
    }

    const plates = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'sliding-puzzle', arguments: args });
    for (const args of [examples['sliding-puzzle'], { size: 5, seed: 7 }]) {
      let tray = JSON.parse(textContent(await plates(args)));
      assert.deepEqual([tray.moves, tray.solved], [0, false]);
      assert.equal(tray.tiles.at(-1), 0);
      assert.equal(tray.fewestMoves === null, args.size !== 3);
      const fewest = tray.fewestMoves ?? 0;
      for (let step = 0; tray.next && step < 40; step++) {
        const { marks, next } = tray;
        tray = JSON.parse(textContent(await plates({ ...args, marks, press: next.press })));
        assert.equal(tray.marks, next.marks);
      }
      assert.equal(tray.solved, true);
      assert.ok(tray.moves >= fewest && tray.moves > 0);
    }
    for (const bad of [
      { size: 6 },
      { seed: -1 },
      { marks: '12345678.0' },
      // Two tiles changed places, so it can never be solved.
      { marks: '123456870.0' },
      { marks: '113456780.0' },
      // A cell away from the row and the column of the gap.
      { marks: '123456780.0', press: [0] },
    ]) {
      assert.equal((await plates(bad)).isError, true, JSON.stringify(bad));
    }

    const basin = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'sliding-block-puzzle', arguments: args });
    for (const args of [examples['sliding-block-puzzle'], { level: 'hard', seed: 7 }]) {
      let canal = JSON.parse(textContent(await basin(args)));
      assert.deepEqual([canal.moves, canal.solved], [0, false]);
      assert.equal(canal.board.join('').length, 36);
      assert.match(canal.board[2], /00/);
      const { fewestMoves: fewest } = canal;
      for (let left = fewest; canal.next; left--) {
        const { marks, next } = canal;
        assert.equal(next.movesLeft, left);
        const slides = [{ boat: next.boat, to: next.to }];
        canal = JSON.parse(textContent(await basin({ ...args, marks, slides })));
        assert.equal(canal.marks, next.marks);
      }
      assert.deepEqual([canal.solved, canal.moves], [true, fewest]);
      assert.match(canal.board[2], /00$/);
    }
    for (const bad of [
      { level: 'expert' },
      { seed: -1 },
      { marks: '0.0.' },
      { slides: [{ boat: 0, to: 4 }] },
      { slides: [{ boat: 35, to: 0 }] },
    ]) {
      assert.equal((await basin(bad)).isError, true, JSON.stringify(bad));
    }

    const bingo = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'bingo', arguments: args });
    const hall = JSON.parse(textContent(await bingo({ ...examples.bingo, draw: 75 })));
    assert.equal(hall.cards[0].rows.length, 5);
    assert.equal(hall.cards[0].rows[2][2], null);
    assert.equal(new Set(hall.calls).size, 75);
    assert.equal(readBingoDeck(new URL(hall.url).hash)?.id, 7);
    const firstRow: number[] = hall.cards[0].rows[0];
    const hallWon = JSON.parse(textContent(await bingo({ id: 7, cards: ['k7m-2q'], called: firstRow })));
    assert.deepEqual(
      [hallWon.cards[0].code, hallWon.cards[0].lines, hallWon.cards[0].full],
      ['K7M2Q', 1, false],
    );
    const again = await bingo({ id: 7, cards: ['K7M2Q'], called: hall.calls });
    assert.equal(JSON.parse(textContent(again)).cards[0].full, true);
    const words = ['Sun', 'Sand', 'Sea', 'Boat', 'Gull', 'Shell', 'Crab', 'Kite', 'Pier'];
    const beach = JSON.parse(
      textContent(
        await bingo({ kind: 'words', title: 'Beach', words, cards: ['ABCDE'], called: ['sun'] }),
      ),
    );
    assert.equal(beach.cards[0].rows.length, 3);
    assert.equal(beach.cards[0].full, false);
    for (const bad of [
      { kind: 'words', words: words.slice(1) },
      { kind: '75', words },
      { cards: ['ABC10'] },
      { called: [76] },
      { called: ['B 40'] },
      { kind: 'words', words, called: ['Rain'] },
      { id: -1 },
    ]) {
      assert.equal((await bingo(bad)).isError, true, JSON.stringify(bad));
    }

    const guessing = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'word-guess-maker', arguments: args });
    const word = JSON.parse(textContent(await guessing(examples['word-guess-maker'])));
    assert.equal(word.letters, 6);
    assert.ok(word.url.startsWith('https://runlumi.app/webgames/word-guess-maker#w='));
    const marked = textContent(await guessing({ action: 'guess', link: word.url, guesses: ['palace'] }));
    assert.deepEqual(JSON.parse(marked).rows[0].marks, [
      'correct',
      'present',
      'present',
      'absent',
      'absent',
      'present',
    ]);
    assert.equal(marked.includes('PLANET'), false);
    assert.equal((await guessing({ action: 'guess', link: word.url, guesses: ['cat'] })).isError, true);
    assert.equal((await guessing({ word: 'a' })).isError, true);
    assert.equal((await guessing({ word: 'planet', lang: 'vi' })).isError, true);
    const friends = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'friend-quiz', arguments: args });
    const questions = JSON.parse(textContent(await friends({ action: 'questions' }))).questions;
    assert.equal(questions.length, 20);
    assert.equal(new Set(questions[0].options).size, 4);
    const quizMade = JSON.parse(textContent(await friends(examples['friend-quiz'])));
    assert.equal(quizMade.questions, 3);
    assert.ok(quizMade.url.startsWith('https://runlumi.app/webgames/friend-quiz#q='));
    const scored = await friends({ action: 'score', link: quizMade.url, answers: [3, 0, 0] });
    assert.deepEqual(JSON.parse(textContent(scored)), {
      name: 'Sam',
      right: 2,
      total: 3,
      verdict: 'middle',
    });
    for (const bad of [
      { items: examples['friend-quiz'].items.slice(1) },
      {
        items: [
          { bank: 0, answer: 0 },
          { bank: 0, answer: 1 },
          { bank: 1, answer: 0 },
        ],
      },
      { items: [{ bank: 20, answer: 0 }] },
      { ...examples['friend-quiz'], name: 'x'.repeat(21) },
      { action: 'score', link: quizMade.url, answers: [3, 0] },
      { action: 'score', link: 'https://runlumi.app/webgames/friend-quiz', answers: [3, 0, 1] },
    ]) {
      assert.equal((await friends(bad)).isError, true, JSON.stringify(bad));
    }

    const dominoes = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'dominoes', arguments: args });
    // A double five and a five-blank are down: the ends count 10, and the double blank scores 10.
    const advised = JSON.parse(textContent(await dominoes(examples['dominoes'])));
    assert.equal(advised.endTotal, 10);
    assert.deepEqual(advised.openEnds, [
      { end: 'left', value: 5 },
      { end: 'right', value: 0 },
    ]);
    assert.deepEqual(advised.legalMoves, [
      { tile: '2-5', end: 'left', points: 0 },
      { tile: '0-0', end: 'right', points: 10 },
    ]);
    assert.deepEqual(advised.suggestion, { tile: '0-0', end: 'right', points: 10 });
    assert.equal(advised.boneyard, 19);
    const dealt = JSON.parse(textContent(await dominoes({ seed: 9, players: 4, level: 'hard' })));
    assert.equal(dealt.hand.length, 5);
    assert.equal(dealt.boneyard, 8);
    const dare = readDominoDare(new URL(dealt.url).hash);
    assert.equal(dare?.seed, 9);
    assert.equal(dare?.level, 'hard');
    assert.deepEqual(Object.keys(dealt).sort(), ['boneyard', 'hand', 'players', 'rule', 'seed', 'url']);
    for (const bad of [
      { action: 'advise', line: [{ tile: '5-5' }, { tile: '1-2' }] },
      { action: 'advise', line: [{ tile: '5-5' }], hand: ['5-5'] },
      { action: 'advise', hand: ['1-1'], others: [21, 21] },
      { action: 'advise', hand: ['7-1'] },
      { action: 'advise', line: [{ tile: '5-5' }], hand: ['1-2'] },
      { action: 'advise' },
      { action: 'advise', hand: ['1-2'], others: [0] },
      { players: 5 },
    ]) {
      assert.equal((await dominoes(bad)).isError, true, JSON.stringify(bad));
    }

    const trains = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'mexican-train', arguments: args });
    // The station is 9: the own train and the Mexican train take a 9, the open one ends in 6.
    const spare = JSON.parse(textContent(await trains(examples['mexican-train'])));
    assert.deepEqual(spare.ends, [9, 6, 9]);
    assert.equal(spare.boneyard, 43);
    assert.deepEqual(spare.legalMoves, [
      { tile: '4-9', train: 0 },
      { tile: '4-9', train: 2 },
      { tile: '1-9', train: 0 },
      { tile: '1-9', train: 2 },
    ]);
    // 9-4 then 4-7 is the longest own train, so the 9-1 goes to the Mexican train.
    assert.deepEqual(spare.suggestion, { tile: '1-9', train: 2 });
    assert.equal(spare.why, 'spare');
    const trainDeal = JSON.parse(
      textContent(await trains({ set: 9, seed: 9, players: 4, level: 'hard' })),
    );
    assert.equal(trainDeal.hand.length, 10);
    assert.equal(trainDeal.boneyard, 14);
    assert.equal(trainDeal.station, 9);
    assert.equal(readTrainDare(new URL(trainDeal.url).hash)?.seed, 9);
    assert.deepEqual(Object.keys(trainDeal).sort(), [
      'boneyard',
      'hand',
      'players',
      'seed',
      'set',
      'station',
      'url',
    ]);
    const trainSheet = JSON.parse(
      textContent(
        await trains({
          action: 'score',
          rounds: [
            [0, 12],
            [5, 0],
          ],
        }),
      ),
    );
    assert.deepEqual(trainSheet, { rounds: 2, totals: [5, 12], winners: [0] });
    // A 4-4 at the end of the own train must be covered before anything else, asked for or not.
    const cover = JSON.parse(
      textContent(
        await trains({
          action: 'advise',
          set: 9,
          players: 2,
          hand: ['9-1', '4-5'],
          trains: [{ tiles: ['9-4', '4-4'] }, {}, {}],
          others: [8],
        }),
      ),
    );
    assert.deepEqual(cover.legalMoves, [{ tile: '4-5', train: 0 }]);
    assert.equal(cover.why, 'only');
    for (const bad of [
      { action: 'advise', set: 9, players: 2, hand: ['1-2'] },
      { action: 'advise', set: 9, hand: ['9-4', '4-9'] },
      { action: 'advise', set: 9, hand: ['9-9'] },
      { action: 'advise', set: 9, hand: ['12-1'] },
      { action: 'advise', set: 9, players: 2, hand: ['1-2'], trains: [{ tiles: ['4-5'] }, {}, {}] },
      { action: 'advise', set: 9, players: 2, hand: ['1-2'], trains: [{}, {}] },
      { action: 'advise', set: 9, players: 2, hand: ['1-2'], double: 0 },
      { action: 'advise', set: 9, players: 2, hand: ['1-2'], others: [90] },
      { action: 'score', rounds: [[0, 1], [2]] },
      { action: 'score' },
      { set: 9, station: 12 },
      { players: 5 },
    ]) {
      assert.equal((await trains(bad)).isError, true, JSON.stringify(bad));
    }

    const climb = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'snakes-and-ladders', arguments: args });
    const cloth = JSON.parse(
      textContent(await climb({ ...examples['snakes-and-ladders'], from: 10, roll: 5 })),
    );
    assert.deepEqual(cloth.move, { steps: [11, 12, 13, 14, 15], landed: 15, to: 15, jump: null });
    assert.ok(cloth.averageThrows > 5 && cloth.averageThrows < 40);
    assert.deepEqual(readClimbBoard(new URL(cloth.url).hash), {
      size: 6,
      jumps: [
        [3, 15],
        [22, 8],
      ],
      title: 'Times tables',
      notes: [{ square: 12, text: '7 × 8 = ?', answer: '56' }],
    });
    const bounced = JSON.parse(textContent(await climb({ jumps: [], from: 98, roll: 5 })));
    assert.deepEqual(bounced.move, { steps: [99, 100, 99, 98, 97], landed: 97, to: 97, jump: null });
    assert.equal(JSON.parse(textContent(await climb({}))).jumps.length, 14);
    for (const bad of [
      { size: 7 },
      { jumps: [[4, 4]] },
      { jumps: [[100, 3]] },
      { size: 6, jumps: [[40, 3]] },
      { jumps: [12, 13, 14, 15, 16, 17].map((head, index) => [head, index + 2]) },
      { jumps: [[5, 30]], questions: [{ square: 5, text: 'x' }] },
      { questions: [{ square: 5, text: ' ' }] },
      { jumps: [], questions: [{ square: 5, text: 'a\nb' }] },
      { from: 5 },
      { size: 6, from: 36, roll: 1 },
    ]) {
      assert.equal((await climb(bad)).isError, true, JSON.stringify(bad));
    }

    const quilt = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'star-battle', arguments: args });
    let sewn = JSON.parse(textContent(await quilt(examples['star-battle'])));
    assert.deepEqual([sewn.starsEach, sewn.areas.length, sewn.solved], [1, 6, false]);
    assert.equal('solution' in sewn, false);
    for (let step = 0; sewn.next && step < 60; step++) {
      const { marks } = sewn.next;
      sewn = JSON.parse(textContent(await quilt({ ...examples['star-battle'], marks })));
    }
    assert.equal(sewn.solved, true);
    const shown = JSON.parse(textContent(await quilt({ ...examples['star-battle'], solve: true })));
    for (const cell of shown.solution) assert.equal(sewn.marks[cell], '2');
    const touching = '22'.padEnd(36, '0');
    const clash = JSON.parse(textContent(await quilt({ ...examples['star-battle'], marks: touching })));
    assert.deepEqual([clash.clashes, clash.next.reason, clash.next.mark], [[0, 1], 'wrong', 0]);
    for (const bad of [
      { size: 7 },
      { level: 'expert' },
      { seed: -1 },
      { size: 6, marks: '000' },
      { size: 6, marks: '3'.repeat(36) },
    ]) {
      assert.equal((await quilt(bad)).isError, true, JSON.stringify(bad));
    }

    const breaker = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'code-breaker', arguments: args });
    let breaking = JSON.parse(textContent(await breaker(examples['code-breaker'])));
    assert.equal(breaking.solved, false);
    assert.equal('code' in breaking, false);
    assert.deepEqual(Object.keys(breaking.clues[0]), ['guess', 'placed', 'misplaced']);
    for (let step = 0; !breaking.solved && step < 9; step++) {
      const tried = breaking.clues.map(({ guess }: { guess: string }) => guess);
      const guesses = [...tried, breaking.suggestion];
      breaking = JSON.parse(textContent(await breaker({ ...examples['code-breaker'], guesses })));
    }
    assert.equal(breaking.solved, true);
    assert.equal(breaking.possible, 1);
    const { code: hidden } = JSON.parse(textContent(await breaker({ level: 'easy', solve: true })));
    assert.equal(hidden, breaking.clues.at(-1).guess);
    // Help with a game from elsewhere: no digit of 0123 is in the code, so 6 x 5 x 4 x 3 are left.
    const clues = [{ guess: '0123', placed: 0, misplaced: 0 }];
    const helped = JSON.parse(textContent(await breaker({ level: 'digits', clues })));
    assert.equal(helped.possible, 360);
    assert.match(helped.suggestion, /^[4-9]{4}$/);
    const against = [...clues, { guess: '0123', placed: 1, misplaced: 0 }];
    const nothing = JSON.parse(textContent(await breaker({ level: 'digits', clues: against })));
    assert.deepEqual([nothing.possible, nothing.suggestion], [0, null]);
    for (const bad of [
      { level: 'expert' },
      { seed: -1 },
      { guesses: ['012'] },
      { guesses: ['0012'] },
      { guesses: ['0126'] },
      { guesses: ['01a2'] },
      { level: 'digits', clues, solve: true },
    ]) {
      assert.equal((await breaker(bad)).isError, true, JSON.stringify(bad));
    }

    const sweep = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'minesweeper', arguments: args });
    const fresh = JSON.parse(textContent(await sweep(examples.minesweeper)));
    assert.equal(fresh.cleared, false);
    assert.equal('minesAt' in fresh, false);
    assert.equal(fresh.board.length, 9);
    let field = fresh;
    for (let step = 0; field.next && step < 81; step++) {
      field = JSON.parse(
        textContent(await sweep({ ...examples.minesweeper, squares: field.next.squares })),
      );
    }
    assert.equal(field.cleared, true);
    const { minesAt } = JSON.parse(
      textContent(await sweep({ ...examples.minesweeper, solve: true })),
    ) as { minesAt: number[] };
    assert.equal(minesAt.length, 10);
    for (const bad of [
      { size: '8x8' },
      { level: 'expert' },
      { seed: -1 },
      { squares: '012' },
      { squares: '3'.repeat(81) },
      {
        ...examples.minesweeper,
        squares: fresh.squares.slice(0, minesAt[0]) + '1' + fresh.squares.slice(minesAt[0] + 1),
      },
    ]) {
      assert.equal((await sweep(bad)).isError, true, JSON.stringify(bad));
    }
    const aim = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'mobile-aim-trainer', arguments: args });
    const aimExample = JSON.parse(textContent(await aim(examples['mobile-aim-trainer'])));
    // 0.06 of the field is 19 pixels on a phone and 34 on a wide screen, where it is a miss.
    const { targets } = JSON.parse(textContent(await aim({ action: 'generate', seed: 7, solve: true })));
    const beside = [{ x: targets[0].x + 0.06, y: targets[0].y, at: 500 }];
    for (const [fieldSize, hits] of [
      [320, 1],
      [560, 0],
    ]) {
      const replay = await aim({ action: 'replay', seed: 7, fieldSize, taps: beside });
      assert.equal(JSON.parse(textContent(replay)).hits, hits, `field of ${fieldSize} pixels`);
    }
    assert.equal((await aim({ fieldSize: 50 })).isError, true);
    assert.deepEqual(aimExample, {
      seed: 7,
      targetCount: 30,
      coordinateSystem: 'normalized square; top-left is (0, 0), bottom-right is (1, 1)',
    });
    const aimLayout = JSON.parse(textContent(await aim({ action: 'generate', seed: 7, solve: true })));
    assert.equal(aimLayout.targets.length, 30);
    const aimRun = JSON.parse(
      textContent(
        await aim({
          seed: 7,
          taps: [
            { x: 0, y: 0, at: 100 },
            ...aimLayout.targets.map(({ x, y }: { x: number; y: number }, index: number) => ({
              x,
              y,
              at: (index + 1) * 200,
            })),
          ],
        }),
      ),
    );
    assert.deepEqual(
      [
        aimRun.hits,
        aimRun.misses,
        aimRun.accuracy,
        aimRun.elapsedMs,
        aimRun.finished,
        'targets' in aimRun,
      ],
      [30, 1, 30 / 31, 6_000, true, false],
    );
    for (const bad of [
      { seed: -1 },
      { taps: [{ x: 1.2, y: 0.5, at: 0 }] },
      { taps: [{ x: 0.5, y: 0.5, at: -1 }] },
      { taps: Array.from({ length: 1_001 }, () => ({ x: 0.5, y: 0.5, at: 0 })) },
    ]) {
      assert.equal((await aim(bad)).isError, true, JSON.stringify(bad));
    }

    const circle = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'perfect-circle', arguments: args });
    const circleExample = JSON.parse(textContent(await circle(examples['perfect-circle'])));
    assert.equal(circleExample.accepted, true);
    assert.ok(circleExample.score >= 90);
    assert.equal('reason' in circleExample ? circleExample.reason : null, null);
    const shortStroke = JSON.parse(textContent(await circle({ points: [{ x: 0.5, y: 0.5 }] })));
    assert.deepEqual([shortStroke.accepted, shortStroke.reason], [false, 'too-short']);
    for (const bad of [
      { points: [{ x: 1.1, y: 0.5 }] },
      { points: Array.from({ length: 4_097 }, () => ({ x: 0.5, y: 0.5 })) },
    ]) {
      assert.equal((await circle(bad)).isError, true, JSON.stringify(bad));
    }
    const star = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'chinese-checkers', arguments: args });
    const starExample = JSON.parse(textContent(await star(examples['chinese-checkers'])));
    assert.deepEqual([starExample.status, starExample.turn, starExample.moves], ['playing', 1, 2]);
    assert.equal(starExample.owners.length, 121);
    assert.ok(
      starExample.legalMoves.some((move: object) => isDeepStrictEqual(move, starExample.suggestion)),
    );
    const starOpening = JSON.parse(textContent(await star({})));
    assert.equal(starOpening.legalMoves.length, 14);
    assert.deepEqual(starOpening.players[0].goal, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.equal('suggestion' in starOpening, false);
    // A whole short game, each move as first hole × 128 + last hole.
    const starGame = [
      8637, 268, 9268, 662, 9003, 158, 8740, 2853, 7836, 4781, 6661, 3877, 3604, 1565, 4629, 1, 2570,
      170, 5548, 531, 5633, 4780, 9151, 438, 8126, 5703, 8895, 5813, 8110, 6984, 5926, 2459, 7967, 3490,
      1284, 4403, 2710, 5419, 3970, 5564, 640, 6589, 4895, 6847, 3980, 7875, 2821, 7750, 643, 8133, 1541,
    ].map((move) => ({ from: Math.floor(move / 128), to: move % 128 }));
    const starEnd = JSON.parse(textContent(await star({ rule: 'quick', moves: starGame })));
    assert.deepEqual([starEnd.status, starEnd.winner, starEnd.turn], ['won', 1, null]);
    assert.equal(starEnd.players[0].marblesHome, 6);
    assert.deepEqual(starEnd.legalMoves, []);
    const sixAtTable = JSON.parse(
      textContent(await star({ action: 'suggest', rule: 'leap', players: 6 })),
    );
    assert.equal(sixAtTable.players.length, 6);
    assert.equal(sixAtTable.owners.replaceAll('0', '').length, 60);
    for (const bad of [
      { moves: [{ from: 115, to: 60 }] },
      { moves: [{ from: 3, to: 16 }] },
      { moves: [{ from: 115 }] },
      { moves: [{ from: 115, to: 121 }] },
      { rule: 'quick', moves: [{ from: 115, to: 102 }] },
      { rule: 'quick', moves: [...starGame, { from: 0, to: 1 }] },
      { action: 'suggest', rule: 'quick', moves: starGame },
      { moves: Array.from({ length: 1_201 }, () => ({ from: 0, to: 1 })) },
      { players: 5 },
      { level: 'hard' },
      { rule: 'halma' },
      { seed: -1 },
    ]) {
      assert.equal((await star(bad)).isError, true, JSON.stringify(bad).slice(0, 200));
    }
    const backgammon = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'backgammon', arguments: args });
    const startingRoll = JSON.parse(textContent(await backgammon(examples.backgammon)));
    assert.equal(startingRoll.status, 'playing');
    assert.ok(startingRoll.steps.some(({ code }: { code: number }) => code === startingRoll.suggestion));
    const moved = JSON.parse(
      textContent(await backgammon({ ...examples.backgammon, moves: [startingRoll.suggestion] })),
    );
    assert.equal(moved.left.length, startingRoll.left.length - 1);
    for (const bad of [
      { rule: 'gammon' },
      { moves: [0] },
      { moves: [256] },
      { seed: -1 },
      { moves: Array.from({ length: 1_001 }, () => 0) },
    ]) {
      assert.equal((await backgammon(bad)).isError, true, JSON.stringify(bad));
    }

    const fleet = async (args: Record<string, unknown>) =>
      client.callTool({ name: 'sea-battle-solitaire', arguments: args });
    const untouched = JSON.parse(textContent(await fleet(examples['sea-battle-solitaire'])));
    assert.equal(untouched.solved, false);
    assert.equal('answer' in untouched, false);
    let puzzle = untouched;
    for (let step = 0; puzzle.next && step < 36; step++) {
      puzzle = JSON.parse(
        textContent(await fleet({ ...examples['sea-battle-solitaire'], marks: puzzle.next.marks })),
      );
    }
    assert.equal(puzzle.solved, true);
    const solved = JSON.parse(
      textContent(await fleet({ ...examples['sea-battle-solitaire'], solve: true })),
    );
    assert.match(solved.answer, /^[12]{36}$/);
    const [{ cell, piece }] = untouched.shown;
    const changed = Array.from({ length: 36 }, () => '0').with(cell, piece === 'water' ? '2' : '1');
    for (const bad of [
      { size: 7 },
      { level: 'expert' },
      { seed: -1 },
      { marks: '012' },
      { marks: '3'.repeat(36) },
      { ...examples['sea-battle-solitaire'], marks: changed.join('') },
    ]) {
      assert.equal((await fleet(bad)).isError, true, JSON.stringify(bad));
    }
  });

test('local MCP HTTP server enforces worker parity limits, headers, and validation', async (t) => {
  const server = httpServer().listen(0, '127.0.0.1');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}/mcp`;

  const ok = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'Application/JSON; charset=utf-8',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('cache-control'), 'private, no-store');
  assert.equal(ok.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(ok.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(ok.headers.get('x-robots-tag'), 'noindex');
  assert.equal(ok.headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'");

  assert.equal((await fetch(`${baseUrl}?x=1`, { method: 'POST' })).status, 400);
  assert.equal(
    (
      await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
        body: '{}',
      })
    ).status,
    415,
  );
  assert.equal(
    (
      await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: '{}',
      })
    ).status,
    415,
  );
  for (const body of [
    new Uint8Array([0xff, 0xfe]),
    JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'ping' }]),
    JSON.stringify({ jsonrpc: '2.0', id: 1 }),
  ]) {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    assert.equal(res.status, 400);
  }
  const oversized = await fetch(baseUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'ping',
      params: { pad: 'a'.repeat(1_048_576) },
    }),
  });
  assert.equal(oversized.status, 413);

  const precheckStatus = await new Promise<number | undefined>((resolve, reject) => {
    const req = httpRequest(
      {
        hostname: '127.0.0.1',
        port: address.port,
        path: '/mcp',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(1_048_577),
        },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on('error', (err) => {
      // Server may close the socket right after sending 413 without reading the body.
      if (
        (err as NodeJS.ErrnoException).code === 'EPIPE' ||
        (err as NodeJS.ErrnoException).code === 'ECONNRESET'
      ) {
        resolve(413);
      } else {
        reject(err);
      }
    });
    req.end();
  });
  assert.equal(precheckStatus, 413);
});
