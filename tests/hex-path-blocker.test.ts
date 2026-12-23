import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { localeIds } from '../src/lib/i18n/locales.ts';
import {
  applyBlock,
  createGame,
  DEFAULT_RADIUS,
  findWinningBlocks,
  getBoardCells,
  getNeighborIndices,
  getRunnerNextStep,
  isBoundaryCell,
  MAX_RADIUS,
  MIN_RADIUS,
} from '../src/apps/hex-path-blocker/rules.ts';

test('hex boards have bounded cell counts and a stable center', () => {
  assert.equal(getBoardCells(3).length, 37);
  assert.equal(getBoardCells(DEFAULT_RADIUS).length, 37);
  assert.equal(getBoardCells(4).length, 61);
  assert.equal(getBoardCells(5).length, 91);
  const center = createGame(42);
  assert.deepEqual(getBoardCells(center.radius)[center.runner], { q: 0, r: 0 });
  assert.equal(new Set(getBoardCells(center.radius).map((cell) => `${cell.q},${cell.r}`)).size, 37);
});

test('every new board can be won, from its seed alone', () => {
  for (let seed = 0; seed < 100; seed++) {
    const start = createGame(seed);
    assert.deepEqual(createGame(seed), start, `seed ${seed} is not stable`);
    assert.equal(start.status, 'playing');
    assert.equal(start.moves, 0);
    assert.ok(!start.blocked.includes(start.runner));
    const blocks = findWinningBlocks(start);
    assert.ok(blocks, `seed ${seed} cannot be won`);
    assert.equal(blocks.reduce(applyBlock, start).status, 'won', `seed ${seed} replay`);
  }
});

test('larger boards can be won too', () => {
  for (const radius of [4, 5]) {
    for (let seed = 0; seed < 20; seed++) {
      const start = createGame(seed, radius);
      const blocks = findWinningBlocks(start);
      assert.ok(blocks, `radius ${radius} seed ${seed} cannot be won`);
      assert.equal(blocks.reduce(applyBlock, start).status, 'won');
    }
  }
});

test('starting walls vary by seed and leave a real puzzle', () => {
  const boards = Array.from({ length: 100 }, (_, seed) => createGame(seed));
  assert.ok(new Set(boards.map((board) => board.blocked.join())).size > 95);
  for (const board of boards) assert.equal(board.blocked.length, 8);
  // Always blocking the cell the runner wants next is the obvious play; it must not be enough.
  const obviousWins = boards.filter((board) => {
    let state = board;
    while (state.status === 'playing') state = applyBlock(state, getRunnerNextStep(state)!);
    return state.status === 'won';
  });
  assert.ok(obviousWins.length < 40, `${obviousWins.length} of 100 boards are trivial`);
});

test('an empty board, the old starting position, has no winning play', () => {
  assert.equal(findWinningBlocks({ ...createGame(42), blocked: [] }), null);
});

test('a seeded block moves the runner one legal step on a shortest route', () => {
  const game = createGame(42);
  const next = applyBlock(game, 0);
  assert.deepEqual(applyBlock(game, 0), next);
  assert.equal(game.moves, 0);
  assert.ok(!game.blocked.includes(0));
  assert.equal(next.moves, 1);
  assert.deepEqual(next.blocked, [0, ...game.blocked]);
  assert.ok(getNeighborIndices(game.runner).includes(next.runner));
  assert.equal(next.status, 'playing');
});

test('the runner wins when the last open route to every edge is blocked', () => {
  const radius = 3;
  const cells = getBoardCells(radius);
  const openRoute = [createGame(9, radius).runner];
  while (!isBoundaryCell(cells[openRoute.at(-1)!], radius)) {
    const step = getRunnerNextStep({
      ...createGame(9, radius),
      runner: openRoute.at(-1)!,
      moves: openRoute.length - 1,
    });
    assert.notEqual(step, null);
    openRoute.push(step!);
  }
  const state = {
    ...createGame(9, radius),
    blocked: cells.map((_, index) => index).filter((index) => !openRoute.includes(index)),
    moves: cells.length - openRoute.length,
  };
  const result = applyBlock(state, openRoute.at(-1)!);
  assert.equal(result.status, 'won');
  assert.equal(result.runner, state.runner);
});

test('the round ends as a loss when the runner reaches the boundary', () => {
  const radius = 3;
  const cells = getBoardCells(radius);
  const runner = cells.findIndex(
    (cell, index) =>
      !isBoundaryCell(cell, radius) &&
      getNeighborIndices(index, radius).some((neighbor) => isBoundaryCell(cells[neighbor], radius)),
  );
  assert.ok(runner >= 0);
  const edgeNeighbors = getNeighborIndices(runner, radius).filter((index) =>
    isBoundaryCell(cells[index], radius),
  );
  const block = cells.findIndex(
    (_, index) =>
      index !== runner && !edgeNeighbors.includes(index) && !isBoundaryCell(cells[index], radius),
  );
  const state = { ...createGame(11, radius), runner };
  const result = applyBlock(state, block);
  assert.equal(isBoundaryCell(cells[result.runner], radius), true);
  assert.equal(result.status, 'lost');
});

test('invalid seeds, radii, moves, duplicate blocks, and runner blocks are rejected', () => {
  assert.throws(() => createGame(-1), RangeError);
  assert.throws(() => createGame(1, MIN_RADIUS - 1), RangeError);
  assert.throws(() => createGame(1, MAX_RADIUS + 1), RangeError);
  const game = createGame(42);
  assert.throws(() => applyBlock(game, -1), RangeError);
  assert.throws(() => applyBlock(game, getBoardCells().length), RangeError);
  assert.throws(() => applyBlock(game, game.runner), /runner cannot be blocked/);
  const first = applyBlock(game, 0);
  assert.throws(() => applyBlock(first, 0), /already blocked/);
});

test('game copy and controls are complete in every locale pack', () => {
  const localeDir = new URL('../src/apps/hex-path-blocker/locales/', import.meta.url);
  const copyFor = (locale: string) =>
    JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8'));
  const english = copyFor('en');
  const uiKeys = Object.keys(english.ui).sort();
  assert.equal(readdirSync(localeDir).filter((file) => file.endsWith('.json')).length, localeIds.length);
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
      assert.ok(copy[field].trim(), `${locale} has an empty ${field}`);
    }
    assert.ok(
      copy.title.startsWith(copy.name),
      `${locale} title does not begin with its localized name`,
    );
    assert.equal(copy.steps.length, 3, `${locale} needs three play steps`);
    assert.equal(copy.faqs.length, 1, `${locale} needs one FAQ`);
    assert.deepEqual(Object.keys(copy.ui).sort(), uiKeys, `${locale} UI keys differ from English`);
    for (const key of [
      'fullscreen',
      'newGame',
      'boardLabel',
      'runner',
      'blocked',
      'blockCell',
      'blockHint',
      'moves',
      'trapped',
      'escaped',
    ]) {
      assert.ok(copy.ui[key]?.trim(), `${locale} lacks ui.${key}`);
      assert.doesNotMatch(copy.ui[key], /^[.,:;|]/, `${locale} ui.${key} begins with stray punctuation`);
      if (locale !== 'en')
        assert.notEqual(copy.ui[key], english.ui[key], `${locale} leaves ui.${key} in English`);
    }
    assert.ok(!JSON.stringify(copy).includes('ZXQ'), `${locale} contains a translation delimiter`);
    assert.ok(
      !JSON.stringify(copy).replace(copy.title, '').includes('|'),
      `${locale} contains a stray separator`,
    );
    assert.equal('wordPairs' in copy, false, `${locale} has unused word data`);
    if (locale !== 'en') {
      assert.notEqual(copy.name, english.name, `${locale} uses the English game name`);
      assert.notEqual(copy.summary, english.summary, `${locale} uses the English summary`);
      assert.notEqual(copy.ui.gameName, english.ui.gameName, `${locale} uses the English UI game name`);
    }
  }
});

const localeDir = new URL('../src/apps/hex-path-blocker/locales/', import.meta.url);
const packs = localeIds.map((locale) => ({
  locale,
  copy: JSON.parse(readFileSync(new URL(`${locale}.json`, localeDir), 'utf8')),
}));
const MAX_TITLE_LENGTH = 65;
/** Languages where Google suggested a "trap the cat" wording on 2026-12-23. */
const searchTerms: Record<string, RegExp> = {
  de: /katze/i,
  en: /trap the cat/i,
  'es-419': /gato/i,
  'es-es': /gato/i,
  fr: /chat/i,
  id: /kucing/i,
  it: /gatto/i,
  ja: /猫/,
  ko: /고양이/,
  nl: /\bkat\b/i,
  pl: /kota/i,
  'pt-br': /gato/i,
  'pt-pt': /gato/i,
  ru: /кота/i,
  sv: /katten/i,
  tr: /kedi/i,
  uk: /кота/i,
};
/** "Hex" once came out as the number system instead of the six-sided shape. */
const HEXADECIMAL =
  /hexade[cs]im|hexadets|heksadec|heksadets|хексадец|хексадет|шестнадесет|шестнадцатер|шістнадцятк|เลขฐานสิบหก|heicsidheach|十六进制|十六進制|16進/iu;
/** Titles of specific games, which this one must not borrow. */
const OTHER_GAME_TITLES = /神经猫|神經貓|chat noir/iu;

test('every title is the game name and a short phrase', () => {
  for (const { locale, copy } of packs) {
    assert.ok([...copy.title].length <= MAX_TITLE_LENGTH, `${locale} title is too long: ${copy.title}`);
    assert.ok(copy.title.startsWith(`${copy.name} | `), `${locale} title does not start with its name`);
    assert.equal(copy.ui.gameName, copy.name, `${locale} shows two different game names`);
    assert.equal(copy.ui.summary, copy.summary, `${locale} shows two different summaries`);
    assert.deepEqual(
      [copy.ui.stepStart, copy.ui.stepBlock, copy.ui.stepFinish],
      copy.steps,
      `${locale} shows two different sets of steps`,
    );
  }
});

test('titles and descriptions use the words players search for', () => {
  for (const { locale, copy } of packs) {
    const term = searchTerms[locale];
    if (!term) continue;
    assert.match(copy.title, term, `${locale} title`);
    assert.match(copy.description, term, `${locale} description`);
  }
});

test('hexagons are shapes, and no other game title is borrowed', () => {
  for (const { locale, copy } of packs) {
    const text = JSON.stringify(copy);
    assert.doesNotMatch(text, HEXADECIMAL, `${locale} calls a hexagon a hexadecimal number`);
    assert.doesNotMatch(text, OTHER_GAME_TITLES, `${locale} uses the title of another game`);
    assert.ok(copy.description.length <= 170, `${locale} description is too long`);
  }
});
