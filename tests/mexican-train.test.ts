import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { advise, chooseMove, longestChain } from '../src/apps/mexican-train/computer.ts';
import { challengeFragment, readChallenge, type Challenge } from '../src/apps/mexican-train/link.ts';
import {
  dealRound,
  DRAW,
  endValue,
  handSize,
  holds,
  isPlay,
  legalMoves,
  lowest,
  otherValue,
  PASS,
  pipsLeft,
  play,
  playMove,
  roundsIn,
  sets,
  tileId,
  tileOf,
  tiles,
  tilesIn,
  totalsOf,
  trainOf,
  viewOf,
  type Round,
  type SetSize,
  type Train,
} from '../src/apps/mexican-train/rules.ts';
import { dealOf, parseSettings, resume, roundSeed } from '../src/apps/mexican-train/saves.ts';
import {
  cellOf,
  emptySheet,
  isBlank,
  lastHasWriting,
  leaders,
  parseSheet,
  sheetTotals,
  stationsOf,
  withName,
  withoutPlayer,
  withPips,
  withPlayer,
  withSet,
} from '../src/apps/mexican-train/sheet.ts';
import { levels, type Level } from '../src/lib/game/turns.ts';
import { localesOf } from './game-locales.ts';

const id = (a: number, b: number) => tileId(a, b);

/** Every tile of the set is in exactly one place, and each train reads on from the station. */
function assertSound(round: Round) {
  const onTrains = round.trains.flatMap((train) => train.tiles.map(({ tile }) => tile));
  const all = [...round.hands.flat(), ...round.boneyard, ...onTrains, id(round.engine, round.engine)];
  assert.deepEqual(
    all.sort((a, b) => a - b),
    Array.from({ length: tilesIn(round.set) }, (_, tile) => tile),
  );
  for (const train of round.trains) {
    let end = round.engine;
    for (const { tile, a, b } of train.tiles) {
      assert.deepEqual(
        [a, b].sort((x, y) => x - y),
        [...tiles[tile]],
      );
      assert.equal(a, end);
      end = b;
    }
  }
}

/** A position written out: the trains first, then what each player holds. */
function position(options: {
  engine?: number;
  hands: number[][];
  trains?: Partial<Train>[];
  boneyard?: number[];
  turn?: number;
  double?: number | null;
  hasDrawn?: boolean;
  passes?: number;
}): Round {
  const players = options.hands.length;
  const engine = options.engine ?? 9;
  const base = dealRound(9, players, engine, 1);
  const trains = base.trains.map((train, index) => ({ ...train, ...options.trains?.[index] }));
  return {
    ...base,
    engine,
    hands: options.hands,
    trains,
    boneyard: options.boneyard ?? [],
    turn: options.turn ?? 0,
    double: options.double ?? null,
    hasDrawn: options.hasDrawn ?? false,
    passes: options.passes ?? 0,
  };
}

test('the station leaves the set, and hands depend on the set and the players', () => {
  for (const set of sets) {
    for (let players = 2; players <= 4; players++) {
      for (let engine = 0; engine <= set; engine++) {
        const round = dealRound(set, players, engine, engine * 31 + players, engine % players);
        assertSound(round);
        assert.equal(round.hands.length, players);
        for (const hand of round.hands) assert.equal(hand.length, handSize(set, players));
        assert.equal(round.boneyard.length, tilesIn(set) - 1 - players * handSize(set, players));
        assert.equal(round.trains.length, players + 1);
        assert.ok(round.trains[players].isOpen);
        assert.ok(round.trains.slice(0, players).every((train) => !train.isOpen));
        assert.equal(round.turn, engine % players);
      }
    }
  }
  assert.equal(handSize(12, 4), 15);
  assert.deepEqual(
    [2, 3, 4].map((players) => handSize(9, players)),
    [12, 11, 10],
  );
  assert.equal(tilesIn(9), 55);
  assert.equal(tilesIn(12), 91);
  assert.deepEqual(dealRound(12, 3, 12, 7).hands, dealRound(12, 3, 12, 7).hands);
  assert.notDeepEqual(dealRound(12, 3, 12, 7).hands, dealRound(12, 3, 12, 8).hands);
  for (const bad of [
    () => dealRound(6 as SetSize, 2, 1, 1),
    () => dealRound(9, 1, 1, 1),
    () => dealRound(9, 5, 1, 1),
    () => dealRound(9, 2, 10, 1),
    () => dealRound(9, 2, -1, 1),
    () => dealRound(9, 2, 1, 1, 2),
  ]) {
    assert.throws(bad, RangeError);
  }
});

test('tiles go on your own train, the Mexican train, or a train that is marked open', () => {
  const round = position({
    hands: [[id(9, 4)], [id(9, 1)], [id(9, 2)]],
    trains: [{}, { isOpen: false }, { isOpen: true }],
  });
  assert.deepEqual(legalMoves(round).map(trainOf).sort(), [0, 2, 3]);
  assert.throws(() => play(round, playMove(id(9, 4), 1)), /not allowed/);
  const onMexican = play(round, playMove(id(9, 4), 3));
  assert.equal(onMexican.result?.winner, 0);
  assert.equal(endValue(onMexican, 3), 4);
});

test('no tile to play: draw once, then pass and put your marker out', () => {
  const round = position({ hands: [[id(1, 2)], [id(9, 3)]], boneyard: [id(5, 6)] });
  assert.deepEqual(legalMoves(round), [DRAW]);
  const drawn = play(round, DRAW);
  assert.equal(drawn.turn, 0);
  assert.ok(drawn.hands[0].includes(id(5, 6)));
  assert.deepEqual(legalMoves(drawn), [PASS]);
  const passed = play(drawn, PASS);
  assert.equal(passed.turn, 1);
  assert.ok(passed.trains[0].isOpen);
  assert.ok(!passed.trains[1].isOpen);
});

test('a drawn tile that fits must be played', () => {
  const round = position({ hands: [[id(1, 2)], [id(9, 3)]], boneyard: [id(9, 5)] });
  const drawn = play(round, DRAW);
  const moves = legalMoves(drawn);
  assert.ok(moves.length > 0 && moves.every(isPlay));
  assert.ok(moves.every((move) => tileOf(move) === id(9, 5)));
});

test('playing on your own train takes your marker off', () => {
  const round = position({
    hands: [[id(9, 4), id(1, 2)], [id(3, 3)]],
    trains: [{ isOpen: true }],
  });
  assert.ok(!play(round, playMove(id(9, 4), 0)).trains[0].isOpen);
  assert.ok(play(round, playMove(id(9, 4), 2)).trains[0].isOpen);
});

test('a double is covered at once, by its owner or else by the next player', () => {
  // Nines run: the station is 9, so 9-9 is already in the middle. Use a 4 on the end.
  const trains = [{ tiles: [{ tile: id(9, 4), a: 9, b: 4 }] }];
  const round = position({
    hands: [
      [id(4, 4), id(1, 2), id(1, 3)],
      [id(4, 7), id(9, 9)],
    ],
    trains,
    boneyard: [id(0, 0)],
  });
  const doubled = play(round, playMove(id(4, 4), 0));
  assert.equal(doubled.turn, 0, 'the same player plays again');
  assert.equal(doubled.double, 0);
  assert.deepEqual(legalMoves(doubled), [DRAW]);
  const drawn = play(doubled, DRAW);
  assert.deepEqual(legalMoves(drawn), [PASS]);
  const passed = play(drawn, PASS);
  assert.equal(passed.turn, 1);
  assert.equal(passed.double, 0);
  assert.ok(passed.trains[0].isOpen);
  // The next player may only cover it: their own 9-9 fits nowhere else while it lies open.
  assert.deepEqual(legalMoves(passed), [playMove(id(4, 7), 0)]);
  const covered = play(passed, playMove(id(4, 7), 0));
  assert.equal(covered.double, null);
  assert.equal(covered.turn, 0);
});

test('a double that no tile can cover, or that empties the hand, needs no cover', () => {
  // Every other four is on the train, so 4-4 is a free double.
  const fours = [0, 1, 2, 3, 5, 6, 7, 8].map((value) => id(4, value));
  const train: Train = {
    isOpen: false,
    tiles: [{ tile: id(9, 4), a: 9, b: 4 }],
  };
  const other: Train = {
    isOpen: false,
    tiles: fours.map((tile) => ({
      tile,
      a: 4,
      b: tiles[tile][0] === 4 ? tiles[tile][1] : tiles[tile][0],
    })),
  };
  const round = position({
    hands: [[id(4, 4), id(1, 2)], [id(3, 3)]],
    trains: [train, other],
  });
  const done = play(round, playMove(id(4, 4), 0));
  assert.equal(done.double, null);
  assert.equal(done.turn, 1);
  const last = position({ hands: [[id(4, 4)], [id(3, 3)]], trains: [train] });
  const out = play(last, playMove(id(4, 4), 0));
  assert.deepEqual(out.result, { winner: 0, isBlocked: false });
  assert.equal(out.double, null);
  assert.deepEqual(pipsLeft(out), [0, 6]);
});

test('a round is blocked once nobody can play and nothing is left to draw', () => {
  const round = position({ hands: [[id(1, 2)], [id(3, 4)]], passes: 1 });
  const done = play(round, PASS);
  assert.deepEqual(done.result, { winner: null, isBlocked: true });
  assert.deepEqual(pipsLeft(done), [3, 7]);
  assert.throws(() => play(done, PASS), /over/);
  assert.deepEqual(legalMoves(done), []);
});

test('a marker opened by the last pass can still let somebody play', () => {
  // Player 0 holds 4-7 and player 1's train ends in 7, but is not open until player 1 passes.
  const round = position({
    hands: [[id(4, 7)], [id(1, 2)]],
    trains: [{}, { tiles: [{ tile: id(9, 7), a: 9, b: 7 }] }],
    turn: 1,
    passes: 1,
  });
  const passed = play(round, PASS);
  assert.equal(passed.result, null);
  assert.equal(passed.turn, 0);
  assert.deepEqual(legalMoves(passed), [playMove(id(4, 7), 1)]);
});

test('every seeded round ends, whatever the computers play', () => {
  for (const set of sets) {
    for (let players = 2; players <= 4; players++) {
      for (let seed = 1; seed <= 20; seed++) {
        let round = dealRound(set, players, seed % (set + 1), seed, seed % players);
        let moves = 0;
        while (!round.result) {
          const level: Level = levels[(seed + round.turn) % 3];
          round = play(round, chooseMove(viewOf(round), level, round.seed));
          assert.ok(++moves < 400, `seed ${seed}: no end`);
        }
        assertSound(round);
        if (round.result.winner !== null) assert.equal(round.hands[round.result.winner].length, 0);
        else assert.equal(round.boneyard.length, 0);
      }
    }
  }
});

test('the harder computers go out more often', () => {
  const won = { easy: 0, medium: 0, hard: 0 };
  const play3 = (seats: Level[], seed: number) => {
    let round = dealRound(12, 3, seed % 13, seed, seed % 3);
    while (!round.result) round = play(round, chooseMove(viewOf(round), seats[round.turn], round.seed));
    if (round.result.winner !== null) won[seats[round.result.winner]]++;
  };
  for (let seed = 0; seed < 90; seed++) {
    const order: Level[][] = [
      ['easy', 'medium', 'hard'],
      ['medium', 'hard', 'easy'],
      ['hard', 'easy', 'medium'],
    ];
    play3(order[seed % 3], seed);
  }
  assert.ok(won.hard > won.medium, JSON.stringify(won));
  assert.ok(won.medium > won.easy, JSON.stringify(won));
});

test('the computer sees only its own tiles', () => {
  const view = viewOf(dealRound(12, 4, 12, 3));
  assert.equal(view.seat, 0);
  assert.equal(view.hand.length, 15);
  assert.deepEqual(view.counts, [15, 15, 15, 15]);
  assert.ok(!('hands' in view) && !('boneyard' in view));
});

test('the longest train has the most tiles, and of the longest the most pips', () => {
  const hand = [id(9, 5), id(5, 3), id(3, 9), id(0, 1), id(3, 3)];
  const chain = longestChain(hand, 9);
  assert.equal(chain.length, 4);
  assert.ok(!chain.includes(id(0, 1)));
  let end = 9;
  for (const tile of chain) {
    assert.ok(holds(tile, end));
    end = otherValue(tile, end);
  }
  assert.deepEqual(longestChain([id(0, 1)], 9), []);
  // Three heavy tiles against seven light ones.
  const mixed = [
    id(12, 11),
    id(11, 11),
    id(11, 10),
    id(12, 0),
    id(0, 1),
    id(1, 2),
    id(2, 3),
    id(3, 0),
    id(0, 4),
    id(4, 1),
  ];
  assert.equal(longestChain(mixed, 12).length, 7);
});

test('the hint says why only when it is true, and is always a legal move', () => {
  for (let seed = 1; seed <= 200; seed++) {
    let round = dealRound(seed % 2 ? 9 : 12, 2 + (seed % 3), seed % 9, seed);
    for (let turns = 0; turns < 40 && !round.result; turns++) {
      const { move, why } = advise(viewOf(round));
      assert.ok(legalMoves(round).includes(move), `seed ${seed}`);
      if (!isPlay(move)) assert.equal(why, null);
      const hand = round.hands[round.turn];
      const chain = longestChain(hand, endValue(round, round.turn));
      if (why === 'cover') assert.notEqual(round.double, null);
      if (why === 'spare') {
        assert.ok(chain.length > 0, `seed ${seed}: no train to spare it from`);
        assert.ok(!chain.includes(tileOf(move)));
      }
      if (why === 'double') {
        const value = tiles[tileOf(move)][0];
        assert.ok(
          hand.some((tile) => tile !== tileOf(move) && holds(tile, value)),
          `seed ${seed}: nothing covers it`,
        );
      }
      round = play(round, chooseMove(viewOf(round), levels[(seed + round.turn) % 3], round.seed));
    }
  }
});

test('a shared link deals the same tiles, and a bad one is nothing', () => {
  const challenge: Challenge = {
    set: 12,
    players: 3,
    engine: 11,
    starter: 1,
    level: 'hard',
    seed: 99,
    points: 40,
  };
  const fragment = challengeFragment(challenge);
  assert.deepEqual(readChallenge(fragment), challenge);
  assert.equal(challengeFragment({ ...challenge, players: 9 }), '');
  assert.equal(challengeFragment({ ...challenge, engine: 13 }), '');
  for (const bad of ['', '#c=', '#c=v1.nonsense', '#sheet', `${fragment}x`]) {
    assert.equal(readChallenge(bad), null, bad);
  }
});

test('a game in progress comes back from its seed and moves, and tampering gives nothing', () => {
  const base = {
    mode: 'computer',
    set: 9,
    length: 'short',
    players: 3,
    level: 'easy',
    seed: 5,
  } as const;
  let round = dealOf(base, 1);
  const moves: number[] = [];
  for (let i = 0; i < 6; i++) {
    const move = chooseMove(viewOf(round), 'medium', round.seed);
    moves.push(move);
    round = play(round, move);
  }
  const saved = { ...base, scores: [[3, 0, 12]], moves };
  const back = resume(JSON.stringify(saved));
  assert.deepEqual(back?.round, round);
  assert.equal(back?.round.engine, 8);
  assert.equal(back?.round.seed, roundSeed(5, 1));
  for (const changed of [
    { moves: [...moves, playMove(id(0, 0), 0)] },
    { moves: [123456] },
    { scores: [[1, 2]] },
    {
      scores: [
        [1, 2, 3],
        [1, 2, 3],
        [1, 2, 3],
        [1, 2, 3],
      ],
    },
    { players: 7 },
    { level: 'expert' },
    { set: 6 },
    { seed: -1 },
  ]) {
    assert.equal(resume(JSON.stringify({ ...saved, ...changed })), null, JSON.stringify(changed));
  }
  for (const bad of [null, '', '{', '[]', '"text"']) assert.equal(resume(bad), null);
});

test('settings that are damaged fall back to the usual ones', () => {
  assert.equal(parseSettings(null).rule, '12');
  assert.equal(parseSettings('{bad').length, 'short');
  assert.equal(parseSettings('{"length":"long","others":9,"showNumbers":"yes"}').others, 3);
  const kept = parseSettings(
    JSON.stringify({ ...parseSettings(null), rule: '9', length: 'full', others: 1, showNumbers: true }),
  );
  assert.deepEqual([kept.rule, kept.length, kept.others, kept.showNumbers], ['9', 'full', 1, true]);
});

test('a game runs the short four rounds or one for each double, and the lowest total wins', () => {
  assert.equal(roundsIn(12, 'short'), 4);
  assert.equal(roundsIn(12, 'full'), 13);
  assert.equal(roundsIn(9, 'full'), 10);
  const totals = totalsOf(
    [
      [0, 10, 3],
      [5, 0, 2],
    ],
    3,
  );
  assert.deepEqual(totals, [5, 10, 5]);
  assert.deepEqual(lowest(totals), [0, 2]);
});

test('the score sheet adds up, names who leads, and keeps every row through a change of set', () => {
  let sheet = emptySheet(12, 3);
  assert.equal(stationsOf(12)[0], 12);
  assert.equal(stationsOf(9).length, 10);
  assert.ok(isBlank(sheet));
  assert.equal(leaders(sheet), null);
  sheet = withName(sheet, 0, 'Ana');
  sheet = withPips(sheet, 12, 0, '12');
  assert.equal(leaders(sheet), null, 'a half-written row has no leader');
  sheet = withPips(withPips(sheet, 12, 1, '0'), 12, 2, '7a');
  assert.deepEqual(sheetTotals(sheet), [12, 0, 7]);
  assert.deepEqual(leaders(sheet), [1]);
  assert.equal(cellOf(withPips(sheet, 12, 0, '99999'), 12, 0), 999);
  assert.equal(cellOf(withPips(sheet, 12, 0, ''), 12, 0), null);
  // Phones in many countries type their own digits.
  for (const [typed, value] of [
    ['\u06f7', 7],
    ['\u09ed\u09e8', 72],
    ['\u0667', 7],
    ['\uff13', 3],
  ] as const) {
    assert.equal(cellOf(withPips(sheet, 5, 0, typed), 5, 0), value, typed);
  }
  const nine = withSet(sheet, 9);
  assert.deepEqual(sheetTotals(nine), [0, 0, 0], 'the double twelve row is not counted');
  assert.equal(leaders(nine), null);
  const back = withSet(withPips(nine, 9, 0, '5'), 12);
  assert.equal(cellOf(back, 12, 0), 12, 'and it is still there');
  assert.deepEqual(sheetTotals(back), [17, 0, 7]);
  assert.equal(withPlayer(sheet).names.length, 4);
  assert.equal(withoutPlayer(sheet).names.length, 2);
  assert.equal(withoutPlayer(withoutPlayer(sheet)).names.length, 2);
  assert.ok(lastHasWriting(sheet));
  assert.ok(!lastHasWriting(emptySheet()));
  assert.deepEqual(parseSheet(JSON.stringify(sheet)), sheet);
  for (const bad of [null, '{', '{"set":12,"names":["a"],"pips":[]}', '{"set":6}']) {
    assert.deepEqual(parseSheet(bad), emptySheet());
  }
  assert.deepEqual(
    parseSheet(JSON.stringify({ ...sheet, pips: sheet.pips.map(() => [1.5, 2, 3]) })),
    emptySheet(),
  );
});

test('every language has a title and description that fit', () => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  const routes = localesOf('mexican-train');
  for (const { id: lang } of routes) {
    const copy = JSON.parse(readFileSync(`src/apps/mexican-train/locales/${lang}.json`, 'utf8')) as {
      title: string;
      description: string;
      ui: Record<string, string>;
    };
    assert.ok([...copy.title].length <= 65, `${lang}: title too long`);
    assert.ok([...copy.description].length <= 170, `${lang}: description too long`);
    titles.add(copy.title);
    descriptions.add(copy.description);
    assert.ok(
      Object.values(copy.ui).every((text) => text.trim()),
      `${lang}: empty string`,
    );
  }
  assert.equal(titles.size, routes.length);
  assert.equal(descriptions.size, routes.length);
  assert.ok(routes.length >= 121);
});
