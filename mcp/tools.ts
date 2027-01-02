import { chooseMove as chooseDomino } from '../src/apps/dominoes/computer.ts';
import { advise as adviseTrain } from '../src/apps/mexican-train/computer.ts';
import { challengeFragment as trainFragment } from '../src/apps/mexican-train/link.ts';
import {
  dealRound as dealTrains,
  DRAW as TRAIN_DRAW,
  endValue as trainEnd,
  handSize as trainHandSize,
  holds as trainHolds,
  isPlay as isTrainPlay,
  legalMoves as trainMoves,
  lowest as fewestPips,
  otherValue as trainOther,
  tileId as trainTileId,
  tileOf as trainTile,
  tiles as trainTiles,
  totalsOf as trainTotals,
  trainOf as trainIndex,
  type Round as TrainRound,
  type SetSize,
  type Train,
} from '../src/apps/mexican-train/rules.ts';
import { challengeFragment as dominoFragment } from '../src/apps/dominoes/link.ts';
import {
  dealRound as dealDominoes,
  DRAW as DOMINO_DRAW,
  emptyTable as emptyDominoTable,
  endOf as dominoEnd,
  ends as dominoEnds,
  endTotal as dominoTotal,
  handSize as dominoHandSize,
  isPlay as isDominoPlay,
  legalMoves as dominoMoves,
  openEnds as dominoOpenEnds,
  place as placeDomino,
  playPoints as dominoPoints,
  rules as dominoRules,
  tileOf as dominoTile,
  tiles as dominoTiles,
  type Table as DominoTable,
} from '../src/apps/dominoes/rules.ts';
import examples from './examples.json' with { type: 'json' };
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { cleanTitle as cleanBingoTitle, deckFragment as bingoFragment } from '../src/apps/bingo/link.ts';
import {
  callOrder as bingoOrder,
  cardFor as bingoCard,
  checkCard as checkBingoCard,
  isCode as isBingoCode,
  letterOf as bingoLetter,
  MAX_TITLE as MAX_BINGO_TITLE,
  MAX_WORD as MAX_BINGO_WORD,
  MAX_WORDS as MAX_BINGO_WORDS,
  readCode as readBingoCode,
  readWords as readBingoWords,
  type Deck as BingoDeck,
} from '../src/apps/bingo/rules.ts';
import {
  readPuzzle as readGuessPuzzle,
  wordFragment as guessFragment,
} from '../src/apps/word-guess-maker/link.ts';
import {
  cleanHint as cleanGuessHint,
  MAX_HINT as MAX_GUESS_HINT,
  MAX_LETTERS as MAX_GUESS_LETTERS,
  MAX_TRIES as MAX_GUESS_TRIES,
  MAX_TYPED as MAX_GUESS_TYPED,
  readWord as readGuessWord,
  replay as replayGuesses,
} from '../src/apps/word-guess-maker/rules.ts';
import { requiredGameLocaleIds } from '../src/lib/model.ts';
import friendQuizCopy from '../src/apps/friend-quiz/locales/en.json' with { type: 'json' };
import {
  quizFragment as friendQuizFragment,
  fitsInLink as friendQuizFits,
  readQuiz as readFriendQuiz,
} from '../src/apps/friend-quiz/link.ts';
import {
  BANK_OPTIONS as FRIEND_BANK_OPTIONS,
  BANK_SIZE as FRIEND_BANK_SIZE,
  checkAnswers as checkFriendAnswers,
  checkItems as checkFriendItems,
  cleanName as cleanFriendName,
  countRight as countFriendRight,
  MAX_OPTION as MAX_FRIEND_OPTION,
  MAX_OPTIONS as MAX_FRIEND_OPTIONS,
  MAX_QUESTIONS as MAX_FRIEND_QUESTIONS,
  MAX_TEXT as MAX_FRIEND_TEXT,
  readOwn as readFriendOwn,
  verdict as friendVerdict,
  type Item as FriendItem,
} from '../src/apps/friend-quiz/rules.ts';
import { applyMove, createGame, type Edge } from '../src/apps/dots-and-boxes/rules.ts';
import {
  checkQuestionAnswer,
  generateQuestion,
  visibleQuestion,
} from '../src/apps/mental-math-sprint/rules.ts';
import { checkGroupGuess, createPuzzle } from '../src/apps/word-group-maker/rules.ts';
import {
  createDeal,
  getPlayerCard,
  imposterModes,
  MAX_PLAYERS,
  MIN_PLAYERS,
} from '../src/apps/secret-word-party/rules.ts';
import {
  applyBlock as applyHexBlock,
  createGame as createHexGame,
  getBoardCells as getHexBoardCells,
} from '../src/apps/hex-path-blocker/rules.ts';
import { chooseMove as chooseGomokuMove } from '../src/apps/gomoku/computer.ts';
import { CELLS as GOMOKU_CELLS, replay as replayGomoku } from '../src/apps/gomoku/rules.ts';
import { chooseMove as chooseUltimateMove } from '../src/apps/ultimate-tic-tac-toe/computer.ts';
import {
  CELLS as ULTIMATE_CELLS,
  replay as replayUltimate,
} from '../src/apps/ultimate-tic-tac-toe/rules.ts';
import { chooseMove as chooseFourInARowMove } from '../src/apps/four-in-a-row/computer.ts';
import {
  MAX_CELLS as FOUR_IN_A_ROW_CELLS,
  replay as replayFourInARow,
  sizes as fourInARowSizes,
} from '../src/apps/four-in-a-row/rules.ts';
import { chooseMove as chooseReversiMove } from '../src/apps/reversi/computer.ts';
import {
  legalMoves as reversiMoves,
  replay as replayReversi,
  scoreOf as reversiScores,
  sizes as reversiSizes,
  winnerOf as reversiWinner,
} from '../src/apps/reversi/rules.ts';
import { chooseMove as chooseMancalaMove } from '../src/apps/mancala/computer.ts';
import { MAX_LINK_MOVES as MAX_MANCALA_MOVES } from '../src/apps/mancala/link.ts';
import {
  legalMoves as mancalaMoves,
  replay as replayMancala,
  scoreOf as mancalaScores,
  winnerOf as mancalaWinner,
} from '../src/apps/mancala/rules.ts';
import { chooseMove as chooseCheckersMove } from '../src/apps/checkers/computer.ts';
import { MAX_LINK_MOVES as MAX_CHECKERS_MOVES } from '../src/apps/checkers/link.ts';
import {
  legalMoves as checkersMoves,
  mustCapture as mustCaptureInCheckers,
  readStep as readCheckersStep,
  replay as replayCheckers,
  rules as checkersRules,
  ruleSets as checkersRuleSets,
  scoreOf as checkersPieces,
  stepOf as checkersStep,
  winnerOf as checkersWinner,
} from '../src/apps/checkers/rules.ts';
import { chooseMove as chooseMorrisMove } from '../src/apps/nine-mens-morris/computer.ts';
import { MAX_LINK_MOVES as MAX_MORRIS_MOVES } from '../src/apps/nine-mens-morris/link.ts';
import {
  layouts as morrisLayouts,
  legalMoves as morrisMoves,
  ownerOf as morrisOwner,
  phaseOf as morrisPhase,
  readStep as readMorrisStep,
  replay as replayMorris,
  rules as morrisRules,
  scoreOf as morrisPieces,
  stepOf as morrisStep,
  winnerOf as morrisWinner,
} from '../src/apps/nine-mens-morris/rules.ts';
import { chances as seaChances, chooseShot } from '../src/apps/sea-battle/computer.ts';
import {
  randomFleet,
  ruleSets as seaRuleSets,
  rules as seaRules,
  viewFrom as seaViewFrom,
} from '../src/apps/sea-battle/rules.ts';
import {
  createRound as createSchulteRound,
  createTable as createSchulteTable,
  isFinished as isSchulteFinished,
  labelOf as schulteLabel,
  orders as schulteOrders,
  tapSquare as tapSchulteSquare,
} from '../src/apps/schulte-table/rules.ts';
import { chooseMove as chooseBackgammonMove } from '../src/apps/backgammon/computer.ts';
import {
  replay as replayBackgammon,
  rules as backgammonRules,
  stepsLeft as backgammonStepsLeft,
  stepsOf as backgammonSteps,
} from '../src/apps/backgammon/rules.ts';
import { packMarks, unpackMarks } from '../src/apps/sea-battle-solitaire/saved.ts';
import {
  createPuzzle as createFleetPuzzle,
  hintFor as fleetHint,
  isSolved as isFleetSolved,
  levels as fleetLevels,
  mark as markFleet,
  startMarks as startFleet,
} from '../src/apps/sea-battle-solitaire/rules.ts';
import {
  MAX_STEPS as MAX_MEMORY_STEPS,
  orders as memoryOrders,
  sequenceOf,
  type Board as MemoryBoard,
} from '../src/apps/sequence-memory/rules.ts';
import {
  applyHint as applyPictureHint,
  createPuzzle as createPicture,
  hintFor as pictureHint,
  isSolved as isPictureSolved,
  sizes as pictureSizes,
  startMarks as startPicture,
} from '../src/apps/nonogram/rules.ts';
import { packMarks as packTiles, unpackMarks as unpackTiles } from '../src/apps/nonogram/saved.ts';
import { packBridges, unpackBridges } from '../src/apps/hashi/puzzle.ts';
import {
  applyHint as applyBridgeHint,
  createPuzzle as createIslands,
  hintFor as bridgeHint,
  isApart as areIslandsApart,
  isSolved as areBridgesDone,
  kindOf as bridgeKindOf,
  mostOn as mostBridgesOn,
  startBridges,
  type Hint as BridgeHint,
} from '../src/apps/hashi/rules.ts';
import {
  packMarks as packSums,
  readyHint,
  unpackMarks as unpackSums,
} from '../src/apps/kakuro/puzzle.ts';
import {
  createPuzzle as createSums,
  isSolved as areSumsDone,
  kindOf as sumsKindOf,
  startMarks as startSums,
  stateOf as sumStateOf,
  waysOf as sumWaysOf,
} from '../src/apps/kakuro/rules.ts';
import { digitsIn } from '../src/lib/game/digit-sets.ts';
import {
  readyHint as readyPieceHint,
  unpackMarks as unpackPieces,
} from '../src/apps/jigsaw-sudoku/puzzle.ts';
import {
  clashesOf as pieceClashesOf,
  createPuzzle as createJigsaw,
  isSolved as isJigsawSolved,
  kindOf as jigsawKindOf,
  startMarks as startJigsaw,
} from '../src/apps/jigsaw-sudoku/rules.ts';
import { packMarks as packCamp, unpackMarks as unpackCamp } from '../src/apps/tents-and-trees/puzzle.ts';
import {
  applyHint as applyCampHint,
  clashesOf as campClashesOf,
  createPuzzle as createCamp,
  hintFor as campHintFor,
  isSolved as isCampSolved,
  kindOf as campKindOf,
  startMarks as startCamp,
  TENT,
  tentsOf,
} from '../src/apps/tents-and-trees/rules.ts';
import {
  packMarks as packPlates,
  unpackMarks as unpackPlates,
} from '../src/apps/sliding-puzzle/puzzle.ts';
import {
  applyHint as applyPlateHint,
  createPuzzle as createPlates,
  fewestMoves,
  hintFor as plateHintFor,
  isSolved as arePlatesSolved,
  kindOf as plateKindOf,
  slide as slidePlate,
  startMarks as startPlates,
} from '../src/apps/sliding-puzzle/rules.ts';
import {
  boardFragment as climbFragment,
  canHoldNote as canHoldClimbNote,
  isLine as isClimbLine,
} from '../src/apps/snakes-and-ladders/board-link.ts';
import {
  averageThrows,
  createJumps,
  isSize as isClimbSize,
  MAX_ANSWER as MAX_CLIMB_ANSWER,
  MAX_JUMPS,
  MAX_NOTE,
  MAX_NOTES,
  MAX_TITLE as MAX_CLIMB_TITLE,
  moveFrom as climbFrom,
  problemWith as problemWithJumps,
  type Jump as ClimbJump,
  type Size as ClimbSize,
} from '../src/apps/snakes-and-ladders/rules.ts';
import {
  createPuzzle as createBasin,
  levels as basinLevels,
  packMarks as packBasin,
  unpackMarks as unpackBasin,
} from '../src/apps/sliding-block-puzzle/puzzle.ts';
import {
  boatsIn,
  hintFor as basinHintFor,
  isSolved as isBasinSolved,
  movesOf as basinMovesOf,
  SIZE as BASIN_SIZE,
  slide as slideBoat,
  startMarks as startBasin,
} from '../src/apps/sliding-block-puzzle/rules.ts';
import { cellsOf as pathCellsOf } from '../src/apps/number-path/grid.ts';
import {
  applyHint as applyPathHint,
  clashesOf as pathClashesOf,
  createPuzzle as createPath,
  hintFor as pathHintFor,
  isSolved as isPathSolved,
  kindOf as pathKindOf,
  linesAlong,
  noLines,
  packLines,
  reached as pathReached,
  unpackLines,
} from '../src/apps/number-path/rules.ts';
import { ownFragment as crosswordFragment } from '../src/apps/crossword-maker/puzzle.ts';
import {
  createOwn as createCrossword,
  isSolved as isCrosswordSolved,
  MAX_CLUE,
  MAX_TEXT as MAX_WORD_TEXT,
  MAX_WORDS as MAX_CROSSED,
  unpackMarks as unpackCrossword,
} from '../src/apps/crossword-maker/rules.ts';
import { squaresOf } from '../src/lib/game/squares.ts';
import { ownFragment } from '../src/apps/word-search/puzzle.ts';
import {
  createOwn,
  MAX_TEXT,
  MAX_WORDS,
  shapes as searchShapes,
  wordAt,
} from '../src/apps/word-search/rules.ts';
import {
  readyHint as readyCageHint,
  unpackMarks as unpackCages,
} from '../src/apps/killer-sudoku/puzzle.ts';
import {
  clashesOf as cageClashesOf,
  createPuzzle as createKiller,
  isSolved as isKillerSolved,
  kindOf as killerKindOf,
  startMarks as startKiller,
  stateOf as cageStateOf,
  waysOf as cageWaysOf,
} from '../src/apps/killer-sudoku/rules.ts';
import {
  binaryPuzzle,
  packMarks as packBits,
  unpackMarks as unpackBits,
} from '../src/apps/binary-puzzle/puzzle.ts';
import {
  clashesOf as bitClashesOf,
  createPuzzle as createBinaryPuzzle,
  kindOf as bitsKindOf,
} from '../src/apps/binary-puzzle/rules.ts';
import {
  packMarks as packStones,
  readyHint as readyStoneHint,
  unpackMarks as unpackStones,
} from '../src/apps/futoshiki/puzzle.ts';
import {
  clashesOf as stoneClashesOf,
  createPuzzle as createFutoshiki,
  isSolved as areStonesDone,
  kindOf as stonesKindOf,
  startMarks as startStones,
} from '../src/apps/futoshiki/rules.ts';
import { packMarks as packQuilt, unpackMarks as unpackQuilt } from '../src/apps/star-battle/puzzle.ts';
import {
  applyHint as applyStarHint,
  clashesOf,
  createPuzzle as createStarBattle,
  hintFor as starHint,
  isSolved as areStarsDone,
  kindOf as starKindOf,
  startMarks as startQuilt,
  type Hint as StarHint,
} from '../src/apps/star-battle/rules.ts';
import {
  answerTo as answerToCode,
  createPuzzle as createSecretCode,
  isCode,
  kindOf as codeKindOf,
  kinds as codeKinds,
  MAX_GUESSES as MAX_CODE_GUESSES,
  possibleCodes,
  suggestFrom as suggestCode,
} from '../src/apps/code-breaker/rules.ts';
import { packSeen, unpackSeen } from '../src/apps/minesweeper/saved.ts';
import {
  applyHint as applySweepHint,
  createPuzzle as createMinefield,
  hintFor as sweepHint,
  isCleared as isFieldCleared,
  levels as sweepLevels,
  sizes as sweepSizes,
  startSeen as startSweep,
} from '../src/apps/minesweeper/rules.ts';
import {
  accuracyOf as aimAccuracy,
  createRun as createAimRun,
  isFinished as isAimFinished,
  TARGET_COUNT as AIM_TARGET_COUNT,
  tapTarget as tapAimTarget,
} from '../src/apps/mobile-aim-trainer/rules.ts';
import { assessCircle, MAX_POINTS as MAX_CIRCLE_POINTS } from '../src/apps/perfect-circle/rules.ts';
import { chooseMove as chooseStarMove } from '../src/apps/chinese-checkers/computer.ts';
import { goalOf as starGoal, homeOf as starHome } from '../src/apps/chinese-checkers/layout.ts';
import {
  layouts as starLayouts,
  legalMoves as starMoves,
  MAX_TURNS as MAX_STAR_TURNS,
  moveOf as starMove,
  readMove as readStarMove,
  replay as replayStar,
  ruleFor as starRule,
  scoreOf as starScores,
  styles as starStyles,
} from '../src/apps/chinese-checkers/rules.ts';
import dailyWordBank from '../src/apps/vietnamese-daily-word-guess/content/word-bank.json' with { type: 'json' };
import {
  createDailyGame,
  revealAnswer as revealDailyAnswer,
  submitGuess as submitDailyGuess,
  visibleGameState as visibleDailyGameState,
  type WordBank,
} from '../src/apps/vietnamese-daily-word-guess/rules.ts';

/** Retained so preserved legacy MCP helpers continue to type-check. */
export type ImageArgs = { base64: string; format: 'jpeg' | 'webp'; edge: number; quality: number };

export function createServer(remote = false) {
  const notice = remote
    ? 'Remote processing on Cloudflare. Send only non-sensitive data. Use local MCP for private inputs. '
    : '';
  const server = new McpServer(
    { name: 'lumi-web-games', version: '1.0.0' },
    {
      instructions:
        notice +
        'Use game tools to run the same pure rules as the browser games. Inputs are bounded and never stored. Read lumi://web-games/examples for examples.',
    },
  );
  server.server.registerCapabilities({ tools: { listChanged: false } });
  server.registerTool(
    'dots-and-boxes',
    {
      title: 'Dots and Boxes rules',
      description:
        'Replay a bounded list of legal Dots and Boxes moves and return the board, scores and next player. This tool does not connect players or save game state.',
      inputSchema: {
        rows: z.number().int().min(1).max(6).default(3),
        cols: z.number().int().min(1).max(6).default(3),
        moves: z
          .array(
            z.object({
              orientation: z.enum(['horizontal', 'vertical']),
              row: z.number().int().min(0).max(6),
              col: z.number().int().min(0).max(6),
            }),
          )
          .max(84)
          .default([]),
      },
    },
    ({ rows, cols, moves }) => {
      try {
        let state = createGame(rows, cols);
        for (const edge of moves as Edge[]) state = applyMove(state, edge).state;
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({
                coordinateSystem:
                  'row and column start at 0; row 0 is at the top; columns increase left to right',
                status: state.status,
                turn: state.turn + 1,
                scores: state.scores,
                moves: state.moves,
                horizontal: state.horizontal,
                vertical: state.vertical,
                boxes: state.boxes,
              }),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid game state.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'mental-math-sprint',
    {
      title: 'Mental math sprint rules',
      description:
        'Generate a seeded arithmetic question without revealing its answer, or check an explicitly supplied answer against the same pure sprint rules used in the browser. The tool does not run a timer or save results.',
      inputSchema: {
        action: z.enum(['question', 'check']).default('question'),
        seed: z.number().int().min(0).max(0xffff_ffff),
        index: z.number().int().min(0).max(1_000_000).default(0),
        level: z.number().int().min(0).max(100).default(0),
        answer: z.number().int().min(0).max(1_000_000).optional(),
      },
    },
    ({ action, seed, index, level, answer }) => {
      try {
        const question = generateQuestion(seed, index, level);
        if (action === 'question') {
          return {
            content: [{ type: 'text', text: JSON.stringify({ question: visibleQuestion(question) }) }],
          };
        }
        if (answer === undefined) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'An answer is required for the check action.' }],
          };
        }
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ correct: checkQuestionAnswer(seed, index, level, answer) }),
            },
          ],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid question request.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'word-group-maker',
    {
      title: 'Custom word group puzzle rules',
      description:
        'Validate a user-created 4 × 4 word grouping puzzle or check an explicitly supplied four-word guess. The tool does not create links, store puzzle content, or return the puzzle answer unless the caller supplies the guess to check.',
      inputSchema: {
        action: z.enum(['validate', 'check']).default('validate'),
        groups: z
          .array(
            z.object({
              label: z.string().min(1).max(40),
              words: z.array(z.string().min(1).max(48)).length(4),
            }),
          )
          .length(4),
        guess: z.array(z.string().min(1).max(48)).length(4).optional(),
      },
    },
    ({ action, groups, guess }) => {
      try {
        const puzzle = createPuzzle(0, groups);
        if (action === 'validate') {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({ valid: true, groupCount: 4, wordCount: 16 }),
              },
            ],
          };
        }
        if (!guess) {
          return {
            isError: true,
            content: [{ type: 'text', text: 'Four guess words are required for the check action.' }],
          };
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ correct: checkGroupGuess(puzzle, guess) }) }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid word group puzzle.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'secret-word-party',
    {
      title: 'Secret word party deal rules',
      description:
        'Prepare a bounded same-phone party round without revealing its assignments, or explicitly reveal one requested player card when given a word pair. imposterMode sets what the undercover player gets: a similar word without being told (default), a hint, or no word, which returns an empty word. In a similar round, do not show the returned role to that player. The tool never stores words or connects phones.',
      inputSchema: {
        action: z.enum(['prepare', 'reveal-player']).default('prepare'),
        seed: z.number().int().min(0).max(0xffff_ffff),
        playerCount: z.number().int().min(MIN_PLAYERS).max(MAX_PLAYERS),
        imposterMode: z.enum(imposterModes).default('similar'),
        pairCount: z.number().int().min(1).max(1_000).default(1),
        playerNumber: z.number().int().min(1).max(MAX_PLAYERS).optional(),
        wordPair: z.array(z.string().min(1).max(48)).length(2).optional(),
      },
    },
    ({ action, seed, playerCount, imposterMode, pairCount, playerNumber, wordPair }) => {
      try {
        const deal = createDeal(
          seed,
          playerCount,
          action === 'prepare' ? pairCount : 1,
          [],
          imposterMode,
        );
        if (action === 'prepare') {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({ ready: true, playerCount, privateCards: playerCount }),
              },
            ],
          };
        }
        if (playerNumber === undefined || !wordPair) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'An explicit player number and two words are required to reveal a card.',
              },
            ],
          };
        }
        const card = getPlayerCard(deal, playerNumber, [wordPair as [string, string]]);
        return { content: [{ type: 'text', text: JSON.stringify(card) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid party deal.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'hex-path-blocker',
    {
      title: 'Trap the cat hex puzzle rules',
      description:
        'Trap the cat on a hex board. Create the seeded board, whose starting walls always leave a winning play, or replay a bounded list of player blocks through the same shortest-path rules as the browser game. In the result, state.runner is the cell of the cat. The tool does not store a board or connect players.',
      inputSchema: {
        action: z.enum(['start', 'simulate']).default('start'),
        seed: z.number().int().min(0).max(0xffff_ffff),
        radius: z.number().int().min(3).max(5).default(3),
        moves: z.array(z.number().int().min(0).max(90)).max(90).default([]),
      },
    },
    ({ action, seed, radius, moves }) => {
      try {
        let state = createHexGame(seed, radius);
        if (action === 'simulate') {
          for (const move of moves) state = applyHexBlock(state, move);
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ state, cells: getHexBoardCells(radius) }) }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid hex path request.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'vietnamese-daily-word-guess',
    {
      title: 'Vietnamese daily word guess rules',
      description:
        'Start or replay one UTC daily Vietnamese word round using the same local word bank as the browser. Ongoing guesses do not reveal the answer; a terminal result or an explicit solve action does. This tool does not save rounds or connect players.',
      inputSchema: {
        action: z.enum(['start', 'guess', 'solve']).default('start'),
        dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
        guesses: z.array(z.string().max(32)).max(6).default([]),
        guess: z.string().max(32).optional(),
      },
    },
    ({ action, dateKey, guesses, guess }) => {
      try {
        let state = createDailyGame(dateKey, dailyWordBank as WordBank);
        for (const priorGuess of guesses) {
          const next = submitDailyGuess(state, priorGuess, dailyWordBank as WordBank);
          if (typeof next === 'string') throw new RangeError(`Invalid prior guess: ${next}.`);
          state = next;
        }
        if (action === 'solve') {
          return {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  state: visibleDailyGameState(state),
                  answer: revealDailyAnswer(state),
                }),
              },
            ],
          };
        }
        if (action === 'guess') {
          if (guess === undefined) {
            return {
              isError: true,
              content: [{ type: 'text', text: 'A six-letter Vietnamese guess is required.' }],
            };
          }
          const next = submitDailyGuess(state, guess, dailyWordBank as WordBank);
          if (typeof next === 'string') {
            return { isError: true, content: [{ type: 'text', text: next }] };
          }
          state = next;
        }
        return {
          content: [{ type: 'text', text: JSON.stringify({ state: visibleDailyGameState(state) }) }],
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid daily word request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'gomoku',
    {
      title: 'Gomoku five in a row rules',
      description:
        'Replay a bounded list of moves on a 15 × 15 five-in-a-row board and return the board, turn and result, or suggest one move for the side to move at the easy or medium level. X moves first. The blocked rule means exactly five closed at both ends by the opponent does not win. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        rule: z.enum(['free', 'blocked']).default('free'),
        moves: z
          .array(
            z
              .number()
              .int()
              .min(0)
              .max(GOMOKU_CELLS - 1),
          )
          .max(GOMOKU_CELLS)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, moves, level, seed }) => {
      try {
        const state = replayGomoku(rule, moves);
        const marks = state.board.map((square) => '.XO'[square]).join('');
        const result = {
          coordinateSystem: 'square = row × 15 + column, both from 0; row 0 is at the top',
          status: state.status,
          turn: state.status === 'playing' ? (moves.length % 2 === 0 ? 'X' : 'O') : null,
          moves: moves.length,
          line: state.line,
          board: marks.match(/.{15}/g),
          ...(action === 'suggest' ? { suggestion: chooseGomokuMove(state, level, seed) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid gomoku request.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'ultimate-tic-tac-toe',
    {
      title: 'Ultimate tic-tac-toe rules',
      description:
        'Replay a bounded list of moves on nine small tic-tac-toe boards and return the boards, the board the next move must go to and the result, or suggest one move for the side to move at the easy or medium level. X moves first. The majority rule gives a game without three boards in a row to the side that won more boards. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        rule: z.enum(['classic', 'majority']).default('classic'),
        moves: z
          .array(
            z
              .number()
              .int()
              .min(0)
              .max(ULTIMATE_CELLS - 1),
          )
          .max(ULTIMATE_CELLS)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, moves, level, seed }) => {
      try {
        const state = replayUltimate(rule, moves);
        const marks = state.squares.map((square) => '.XO'[square]).join('');
        const result = {
          coordinateSystem:
            'square = small board × 9 + place, both from 0 at the top left, row by row; a place sends the other side to the small board with the same number',
          status: state.status,
          turn: state.status === 'playing' ? (moves.length % 2 === 0 ? 'X' : 'O') : null,
          winner: state.winner ? ' XO'[state.winner] : null,
          moves: moves.length,
          nextBoard: state.nextBoard,
          boards: marks.match(/.{9}/g)!.map((squares, board) => ({
            squares,
            result: ['open', 'X', 'O', 'tied'][state.boards[board]],
          })),
          line: state.line,
          ...(action === 'suggest' ? { suggestion: chooseUltimateMove(state, level, seed) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid ultimate tic-tac-toe request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'four-in-a-row',
    {
      title: 'Four in a row rules',
      description:
        'Replay a bounded list of columns in a drop-disc four-in-a-row game and return the board and the result, or suggest one column for the side to move at the easy or medium level. X moves first. The standard board has 7 columns and 6 rows, the large one 9 columns and 7 rows. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        board: z.enum(['standard', 'large']).default('standard'),
        moves: z
          .array(
            z
              .number()
              .int()
              .min(0)
              .max(fourInARowSizes.large.columns - 1),
          )
          .max(FOUR_IN_A_ROW_CELLS)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, board, moves, level, seed }) => {
      try {
        const state = replayFourInARow(board, moves);
        const { columns, rows } = fourInARowSizes[board];
        const marks = state.board.map((space) => '.XO'[space]).join('');
        const result = {
          coordinateSystem:
            'moves and suggestion are columns from 0 at the left; board lists the rows from the top; line holds row × columns + column, from 0 at the top left',
          columns,
          rows,
          status: state.status,
          turn: state.status === 'playing' ? (moves.length % 2 === 0 ? 'X' : 'O') : null,
          winner: state.status === 'won' ? (moves.length % 2 === 0 ? 'O' : 'X') : null,
          moves: moves.length,
          board: Array.from({ length: rows }, (_, row) =>
            marks.slice(row * columns, (row + 1) * columns),
          ),
          line: state.line,
          ...(action === 'suggest' ? { suggestion: chooseFourInARowMove(state, level, seed) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid four-in-a-row request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'reversi',
    {
      title: 'Reversi rules',
      description:
        'Replay a bounded list of squares in a reversi game and return the board, the scores, the legal moves and the result, or suggest one square for the side to move at the easy or medium level. Dark (D) moves first and light is L. A side without a move misses its turn and is not in the list. The standard board is 8 by 8, the small one 6 by 6. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        board: z.enum(['standard', 'small']).default('standard'),
        moves: z
          .array(
            z
              .number()
              .int()
              .min(0)
              .max(reversiSizes.standard ** 2 - 1),
          )
          .max(reversiSizes.standard ** 2 - 4)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, board, moves, level, seed }) => {
      try {
        const state = replayReversi(board, moves);
        const size = reversiSizes[board];
        const letters = state.board.map((square) => '.DL'[square]).join('');
        const [dark, light] = reversiScores(state);
        const result = {
          coordinateSystem:
            'moves, legalMoves, flipped and suggestion are row × size + column, both from 0 at the top left; board lists the rows from the top',
          size,
          status: state.status,
          turn: state.status === 'playing' ? 'DL'[state.turn - 1] : null,
          winner: state.status === 'won' ? 'DL'[reversiWinner(state) - 1] : null,
          missedTurn: state.passed ? 'DL'[state.passed - 1] : null,
          scores: { dark, light },
          moves: moves.length,
          board: Array.from({ length: size }, (_, row) => letters.slice(row * size, (row + 1) * size)),
          flipped: state.flipped,
          legalMoves: reversiMoves(state),
          ...(action === 'suggest' ? { suggestion: chooseReversiMove(state, level, seed) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid reversi request.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'mancala',
    {
      title: 'Mancala rules',
      description:
        'Replay a bounded list of pits in a mancala game and return the stones in every pit, both stores, the legal moves and the result, or suggest one pit for the side to move at the easy or medium level. Six pits a side, four stones in each. Player 1 owns pits 0 to 5 and store 6, player 2 owns pits 7 to 12 and store 13. A last stone in your own store gives another turn. With the capture rule a last stone in an empty pit of your own goes into your store together with the stones opposite, if there are any; with the avalanche rule a last stone in a filled pit picks that pit up and carries on. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        rule: z.enum(['capture', 'avalanche']).default('capture'),
        moves: z.array(z.number().int().min(0).max(12)).max(MAX_MANCALA_MOVES).default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, moves, level, seed }) => {
      try {
        const state = replayMancala(rule, moves);
        const [player1, player2] = mancalaScores(state);
        const result = {
          coordinateSystem:
            'moves, legalMoves, landed and suggestion are places in the direction of play: pits 0 to 5 and store 6 of player 1, then pits 7 to 12 and store 13 of player 2',
          rule,
          status: state.status,
          turn: state.status === 'playing' ? state.turn : null,
          winner: state.status === 'won' ? mancalaWinner(state) : null,
          anotherTurn: state.again,
          scores: { player1, player2 },
          moves: moves.length,
          player1Pits: state.board.slice(0, 6),
          player2Pits: state.board.slice(7, 13),
          landed: state.landed,
          legalMoves: mancalaMoves(state),
          ...(action === 'suggest' ? { suggestion: chooseMancalaMove(state, level, seed) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid mancala request.' },
          ],
        };
      }
    },
  );

  server.registerTool(
    'checkers',
    {
      title: 'Checkers rules',
      description:
        'Replay a bounded list of moves in a checkers (draughts) game and return the board, the pieces left, the legal moves and the result, or suggest one move for the side to move at the easy or medium level. Six rule sets: american, international (10 x 10), brazilian, russian, spanish and turkish. Squares count from 0 at the top left, row by row; player 1 starts at the bottom and moves first. A capture must be made when there is one. Each jump of a longer capture is its own move, and the same player then moves again. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        rule: z.enum(checkersRules).default('american'),
        moves: z
          .array(
            z.object({ from: z.number().int().min(0).max(99), to: z.number().int().min(0).max(99) }),
          )
          .max(MAX_CHECKERS_MOVES)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, moves, level, seed }) => {
      try {
        const { size } = checkersRuleSets[rule];
        if (moves.some(({ from, to }) => from >= size ** 2 || to >= size ** 2)) {
          throw new RangeError(`Squares go from 0 to ${size ** 2 - 1} on this board.`);
        }
        const state = replayCheckers(
          rule,
          moves.map(({ from, to }) => checkersStep(rule, from, to)),
        );
        const [player1, player2] = checkersPieces(state);
        const result = {
          coordinateSystem:
            'squares count from 0 at the top left, row by row; in rows, 1 and 2 are the plain pieces of each player and 3 and 4 their kings',
          rule,
          status: state.status,
          turn: state.status === 'playing' ? state.turn : null,
          winner: state.status === 'won' ? checkersWinner(state) : null,
          mustCapture: mustCaptureInCheckers(state),
          pieces: { player1, player2 },
          moves: moves.length,
          rows: Array.from({ length: size }, (_, row) =>
            state.board.slice(row * size, (row + 1) * size).join(''),
          ),
          legalMoves: checkersMoves(state).map((step) => readCheckersStep(rule, step)),
          ...(action === 'suggest'
            ? { suggestion: readCheckersStep(rule, chooseCheckersMove(state, level, seed)) }
            : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid checkers request.' },
          ],
        };
      }
    },
  );

  const morrisPoint = z.number().int().min(0).max(23).nullable().default(null);
  server.registerTool(
    'nine-mens-morris',
    {
      title: "Nine men's morris rules",
      description:
        "Replay a bounded list of moves in nine men's morris (mill, merels) and return the points, the pieces left, the legal moves and the result, or suggest one move for the side to move at the easy or medium level. Four rule sets: nine (9 pieces, a side with three flies), grounded (9 pieces, no flying), six (6 pieces, 16 points, no flying) and twelve (12 pieces with diagonal lines, as in Morabaraba, with flying). Points are numbered ring by ring from the outside, clockwise from the top left. A move with only `to` places a piece, one with `from` and `to` moves it, and one with only `from` takes a piece of the other side, which the same player must do right after making a mill. This tool does not connect players or save games.",
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        rule: z.enum(morrisRules).default('nine'),
        moves: z
          .array(z.object({ from: morrisPoint, to: morrisPoint }))
          .max(MAX_MORRIS_MOVES)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, moves, level, seed }) => {
      try {
        const state = replayMorris(rule, moves.map(morrisStep));
        const [player1, player2] = morrisPieces(state);
        const result = {
          coordinateSystem:
            'points are numbered ring by ring from the outside, clockwise from the top left; owners lists who stands on each point, 0 for nobody',
          rule,
          status: state.status,
          turn: state.status === 'playing' ? state.turn : null,
          phase: state.status === 'playing' ? morrisPhase(state) : null,
          winner: state.status === 'won' ? morrisWinner(state) : null,
          pieces: { player1, player2 },
          inHand: { player1: state.hand[1], player2: state.hand[2] },
          moves: moves.length,
          owners: morrisLayouts[rule].points.map((_, point) => morrisOwner(state, point) ?? 0).join(''),
          lines: morrisLayouts[rule].lines,
          legalMoves: morrisMoves(state).map(readMorrisStep),
          ...(action === 'suggest'
            ? { suggestion: readMorrisStep(chooseMorrisMove(state, level, seed)) }
            : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : "Invalid nine men's morris request.",
            },
          ],
        };
      }
    },
  );

  const seaSquare = z.number().int().min(0).max(99);
  server.registerTool(
    'sea-battle',
    {
      title: 'Sea battle rules',
      description:
        'For the paper game of hidden ships: suggest the next shot from what a player has seen (misses, open hits and sunk ships), with the best squares, or make a random legal fleet to copy onto paper. Four rule sets: classic (10 × 10; ships 5, 4, 3, 3, 2; one shot), again (10 × 10; ten ships 4, 3, 3, 2, 2, 2, 1, 1, 1, 1 that never touch; a hit shoots again), salvo (as classic, one shot for each own ship afloat) and small (8 × 8; ships 4, 3, 3, 2; a hit shoots again). Squares are numbered row by row from the top left, from 0. It never asks for, reads or returns the hidden ships of a running game, and saves nothing.',
      inputSchema: {
        action: z.enum(['suggest', 'fleet']).default('suggest'),
        rule: z.enum(seaRules).default('classic'),
        misses: z.array(seaSquare).max(100).default([]),
        hits: z.array(seaSquare).max(20).default([]),
        sunk: z.array(z.array(seaSquare).min(1).max(5)).max(10).default([]),
        level: z.enum(['easy', 'medium', 'hard']).default('hard'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, misses, hits, sunk, level, seed }) => {
      try {
        const { size, ships } = seaRuleSets[rule];
        const coordinateSystem = `squares are numbered row by row from the top left; square = row × ${size} + column, both from 0`;
        if (action === 'fleet') {
          const result = { coordinateSystem, rule, size, ships, fleet: randomFleet(rule, seed) };
          return { content: [{ type: 'text', text: JSON.stringify(result) }] };
        }
        const view = seaViewFrom(rule, { misses, hits, sunk });
        const best = seaChances(view)
          .map((weight, square) => ({ square, weight }))
          .filter(({ weight }) => weight > 0)
          .sort((a, b) => b.weight - a.weight || a.square - b.square)
          .slice(0, 5)
          .map(({ square }) => square);
        if (!best.length) throw new RangeError('No ship that is still afloat fits these marks.');
        const result = {
          coordinateSystem,
          rule,
          size,
          afloat: view.afloat,
          best,
          suggestion: chooseShot(view, level, seed),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid sea battle request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'schulte-table',
    {
      title: 'Schulte table rules',
      description:
        'Make a Schulte table (a grid of shuffled numbers to find in order) from a seed, for example to print, or check a list of tapped squares on it. Sizes 3 to 7. Three orders: up (1 to the last number), down (from the last number to 1) and redBlack (black goes up from 1 and red comes down from its highest number, in turns; a red number is written with an r, such as r4). Squares are numbered row by row from the top left, from 0. Set solve to true to get the square of every step. The same seed gives the same table as a game link. It measures no time and saves nothing.',
      inputSchema: {
        size: z.number().int().min(3).max(7).default(5),
        order: z.enum(schulteOrders).default('up'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        taps: z.array(z.number().int().min(0).max(48)).max(200).default([]),
        solve: z.boolean().default(false),
      },
    },
    ({ size, order, seed, taps, solve }) => {
      try {
        const table = createSchulteTable({ size: size as 3 | 4 | 5 | 6 | 7, order }, seed);
        const written = (step: number) => {
          const { value, red } = schulteLabel(table, step);
          return `${red ? 'r' : ''}${value}`;
        };
        const round = taps.reduce(
          (current, square) => tapSchulteSquare(current, square, 0).round,
          createSchulteRound(table),
        );
        const isFinished = isSchulteFinished(round);
        const result = {
          coordinateSystem: `squares are numbered row by row from the top left; square = row × ${size} + column, both from 0`,
          size,
          order,
          seed,
          rows: Array.from({ length: size }, (_, row) =>
            table.steps.slice(row * size, (row + 1) * size).map(written),
          ),
          found: round.splits.length,
          misses: round.misses,
          finished: isFinished,
          next: isFinished ? null : written(round.splits.length),
          ...(solve ? { path: table.steps.map((_, step) => table.steps.indexOf(step)) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Schulte table request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'backgammon',
    {
      title: 'Backgammon rules',
      description:
        'Replay a backgammon game from its seed and moves, list the legal steps for the roll on the table, and suggest the next one. Four rule sets: classic, long (long nardy: no hitting, one checker blocks a point, one checker leaves the start per turn), pin (plakoto: a lone checker is pinned) and quick (classic with 3 checkers). The seed fixes every roll of the game, as in a shared challenge. A move is from × 10 + die, counted by the side to move: 24 is its furthest point, 1 to 6 its home, 25 the bar; 0 ends the turn once no step is left. Rolls to come are never returned. It saves nothing.',
      inputSchema: {
        rule: z.enum(backgammonRules).default('classic'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        moves: z.array(z.number().int().min(0).max(256)).max(1_000).default([]),
        level: z.enum(['easy', 'medium', 'hard']).default('hard'),
      },
    },
    ({ rule, seed, moves, level }) => {
      try {
        const game = replayBackgammon(rule, seed, moves);
        const isPlaying = game.status === 'playing';
        const row = (side: number) => game.board.slice((side - 1) * 26, side * 26);
        const result = {
          coordinateSystem:
            'places are counted by each side from its own end: 0 is off the board, 1 to 6 home, 24 the furthest point, 25 the bar; pinned lists, by the point numbers of side 1, the side whose checker is held',
          rule,
          seed,
          status: game.status,
          winner: game.winner,
          turn: game.turn,
          dice: game.dice,
          left: game.left,
          checkers: { side1: row(1), side2: row(2) },
          pinned: game.board.slice(52),
          stepsLeft: [backgammonStepsLeft(game.board, 1), backgammonStepsLeft(game.board, 2)],
          steps: backgammonSteps(game).map(({ from, die, to, code }) => ({ from, die, to, code })),
          suggestion: isPlaying ? chooseBackgammonMove(game, level, seed) : null,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid backgammon request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'sea-battle-solitaire',
    {
      title: 'Sea battle solitaire (Bimaru) rules',
      description:
        'Make a one-player ship puzzle from a seed, for example to print, check marks on it, or get the next deduction with its reason. Sizes 6, 8 and 10; levels easy, medium and hard. Each puzzle has exactly one answer, and ships never touch, not even at a corner. Squares are numbered row by row from the top left, from 0. marks is one digit for each square in that order: 0 unknown, 1 water, 2 ship; leave it out for an untouched puzzle. The answer is returned only when solve is true. The same seed gives the same puzzle as a game link. It saves nothing.',
      inputSchema: {
        size: z.union([z.literal(6), z.literal(8), z.literal(10)]).default(6),
        level: z.enum(fleetLevels).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        marks: z.string().max(100).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, marks, solve }) => {
      try {
        const puzzle = createFleetPuzzle({ size, level }, seed);
        const read = marks === undefined ? startFleet(puzzle) : unpackMarks(marks, size * size);
        if (!read) throw new RangeError(`marks needs ${size * size} digits from 0 to 2.`);
        for (const { cell, piece } of puzzle.givens) {
          if (read[cell] !== (piece === 'water' ? 1 : 2) && read[cell] !== 0) {
            throw new RangeError(`Square ${cell} is shown from the start and cannot be changed.`);
          }
        }
        const current = puzzle.givens.reduce(
          (known, { cell, piece }) => known.with(cell, piece === 'water' ? 1 : 2),
          read,
        );
        const hint = fleetHint(puzzle, current);
        const result = {
          coordinateSystem: `squares are numbered row by row from the top left; square = row × ${size} + column, both from 0`,
          size,
          level,
          seed,
          fleet: puzzle.fleet,
          rows: puzzle.rows,
          columns: puzzle.columns,
          shown: puzzle.givens,
          marks: packMarks(current),
          solved: isFleetSolved(puzzle, current),
          next: hint && {
            reason: hint.reason,
            squares: hint.cells,
            mark: hint.mark,
            because: hint.because,
            marks: packMarks(markFleet(puzzle, current, hint.cells, hint.mark)),
          },
          ...(solve ? { answer: packMarks(puzzle.answer) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid ship puzzle request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'sequence-memory',
    {
      title: 'Sequence memory rules',
      description:
        'Make a sequence of lights from a seed, for example to play a repeat-the-pattern game in another medium, or check taps against it. board is the number of lights: 4 (2 × 2), 9 (3 × 3) or 16 (4 × 4). Lights are numbered row by row from the top left, from 0. order is forward (repeat as shown) or backward (last light first). length is how many steps are shown. The sequence itself is returned only when solve is true. The same seed gives the same sequence as a game link, and a longer sequence starts with the shorter one. It measures no time and saves nothing.',
      inputSchema: {
        board: z.union([z.literal(4), z.literal(9), z.literal(16)]).default(9),
        order: z.enum(memoryOrders).default('forward'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        length: z.number().int().min(1).max(MAX_MEMORY_STEPS).default(4),
        taps: z.array(z.number().int().min(0).max(15)).max(MAX_MEMORY_STEPS).default([]),
        solve: z.boolean().default(false),
      },
    },
    ({ board, order, seed, length, taps, solve }) => {
      try {
        if (taps.some((tap) => tap >= board)) throw new RangeError(`Lights go from 0 to ${board - 1}.`);
        if (taps.length > length) throw new RangeError(`There are more taps than ${length} steps.`);
        const sequence = sequenceOf(board as MemoryBoard, seed, length);
        const answer = order === 'forward' ? sequence : sequence.toReversed();
        const wrongAt = taps.findIndex((tap, at) => tap !== answer[at]);
        const result = {
          coordinateSystem: `lights are numbered row by row from the top left; light = row × ${Math.sqrt(board)} + column, both from 0`,
          board,
          order,
          seed,
          length,
          correct: wrongAt < 0 ? taps.length : wrongAt,
          mistakeAt: wrongAt < 0 ? null : wrongAt,
          complete: wrongAt < 0 && taps.length === length,
          ...(solve ? { sequence, answer } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid sequence memory request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'nonogram',
    {
      title: 'Nonogram rules, without guessing',
      description:
        'Make a nonogram (picture logic puzzle) from a seed that looking at one line at a time can solve, and get the next deduction with its reason. size is 5, 10, 15 or 20 squares a side. rows and columns hold the clues: the lengths of the groups of filled squares in order, 0 for an empty line. Squares are numbered row by row from the top left, from 0. marks is one digit for each square in that order: 0 open, 1 filled, 2 crossed out; leave it out for a new puzzle. A wrong mark is the first thing pointed out. In board, # is filled, x crossed out and . open. The picture is returned only when solve is true. The same seed gives the same puzzle as a game link. It measures no time and saves nothing.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => (pictureSizes as readonly number[]).includes(size), 'Use 5, 10, 15 or 20.')
          .default(10),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        marks: z.string().max(400).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size: side, seed, marks: sent, solve }) => {
      try {
        const size = side as (typeof pictureSizes)[number];
        const puzzle = createPicture(size, seed);
        const marks = sent === undefined ? startPicture(puzzle) : unpackTiles(size, sent);
        if (!marks) throw new RangeError(`marks needs ${size * size} digits from 0 to 2.`);
        const draw = (signs: readonly string[]) =>
          Array.from({ length: size }, (_, row) => signs.slice(row * size, (row + 1) * size).join(''));
        const hint = pictureHint(puzzle, marks);
        const result = {
          coordinateSystem: `squares are numbered row by row from the top left; square = row × ${size} + column, both from 0`,
          size,
          seed,
          ...puzzle.clues,
          board: draw(marks.map((mark) => '.#x'[mark])),
          marks: packTiles(marks),
          solved: isPictureSolved(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            line: hint.line && { [hint.line.isRow ? 'row' : 'column']: hint.line.index },
            mark: hint.reason === 'wrong' ? 'open' : hint.isFilled ? 'filled' : 'crossed',
            at: hint.cells,
            marks: packTiles(applyPictureHint(marks, hint)),
          },
          ...(solve ? { picture: draw(puzzle.picture.map((colour) => (colour ? '#' : '.'))) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid nonogram request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'hashi',
    {
      title: 'Hashi (bridges) rules, without guessing',
      description:
        'Make a Hashi puzzle (islands joined by bridges) from a seed that never needs a guess, and get the next deduction with its reason. width chooses the board: 7 (7 × 7), 8 (8 × 11) or 10 (10 × 14 cells); level is easy or hard. islands lists each island with its row and column from 0 and need, the number of bridges it must get. links lists every pair of islands that see each other, as places for 0, 1 or 2 bridges; most is the largest number that the two islands allow and crosses lists the links that may not be used together with it. bridges is one digit for each link in that order; leave it out for a new puzzle. All islands must be joined at the end. A wrong bridge is the first thing the hint names. solution is included only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        width: z
          .number()
          .int()
          .refine((width) => bridgeKindOf(width, 'easy') >= 0, 'Use 7, 8 or 10.')
          .default(7),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        bridges: z.string().max(200).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ width, level, seed, bridges: sent, solve }) => {
      try {
        const puzzle = createIslands(bridgeKindOf(width, level), seed);
        const bridges = sent === undefined ? startBridges(puzzle) : unpackBridges(puzzle, sent);
        if (!bridges) {
          throw new RangeError(
            `bridges needs ${puzzle.links.length} digits from 0 to 2, at most as many as each link allows, and none that cross.`,
          );
        }
        const hint: BridgeHint | null = bridgeHint(puzzle, bridges);
        const result = {
          coordinateSystem:
            'row and column start at 0 in the top left corner; links use positions in islands',
          width,
          height: puzzle.height,
          level,
          seed,
          islands: puzzle.islands,
          links: puzzle.links.map(({ from, to }, link) => ({
            from,
            to,
            most: mostBridgesOn(puzzle, link),
            crosses: puzzle.crossings[link],
          })),
          bridges: packBridges(bridges),
          solved: areBridgesDone(puzzle, bridges),
          numbersRightButApart: areIslandsApart(puzzle, bridges),
          next: hint && {
            reason: hint.reason,
            islands: hint.islands,
            adds: hint.adds,
            bridges: packBridges(applyBridgeHint(bridges, hint)),
          },
          ...(solve ? { solution: packBridges(puzzle.solution) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid Hashi request.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'kakuro',
    {
      title: 'Kakuro (cross sums) rules, without guessing',
      description:
        'Make a Kakuro puzzle (cross sums) from a seed that never needs a guess, and get the next deduction with its reason. width chooses the board, clues at the edge included: 6 (6 × 6), 8 (8 × 10) or 9 (9 × 12); level is easy or hard. cells lists the cells to fill in with row and column from 0. runs lists every sum with its cells as positions in that list, whether it goes across, its state (open, done or wrong) and ways, the sets of digits that can still fill its empty cells. digits is one digit for each cell in that order, 0 for an empty one; leave it out for a new puzzle. Digits go from 1 to 9 and none appears twice in a sum. A wrong digit is the first thing the hint names, with digit 0. solution is included only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        width: z
          .number()
          .int()
          .refine((width) => sumsKindOf(width, 'easy') >= 0, 'Use 6, 8 or 9.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        digits: z.string().max(100).regex(/^\d*$/).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ width, level, seed, digits: sent, solve }) => {
      try {
        const puzzle = createSums(sumsKindOf(width, level), seed);
        const marks = sent === undefined ? startSums(puzzle) : unpackSums(puzzle, sent);
        if (!marks) {
          throw new RangeError(`digits needs ${puzzle.cells.length} digits, 0 for an empty cell.`);
        }
        const hint = readyHint(puzzle, marks);
        const result = {
          coordinateSystem:
            'row and column start at 0 in the top left corner; runs use positions in cells',
          width,
          height: puzzle.height,
          level,
          seed,
          cells: puzzle.cells,
          runs: puzzle.runs.map(({ cells, sum, isRow }, run) => ({
            cells,
            sum,
            across: isRow,
            state: sumStateOf(puzzle, marks, run),
            ways: sumWaysOf(puzzle, marks, run).map((ways) => ways.join('')),
          })),
          digits: marks.digits.join(''),
          solved: areSumsDone(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            cell: hint.cell,
            digit: hint.digit,
            run: hint.run,
            digits: packSums(hint.after),
          },
          ...(solve ? { solution: puzzle.solution.join('') } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid Kakuro request.' },
          ],
        };
      }
    },
  );
  server.registerTool(
    'code-breaker',
    {
      title: 'Code breaking game rules (also bulls and cows)',
      description:
        'Play or solve a code breaking game. A seed hides a code; each guess is answered with placed (right symbol, right place) and misplaced (right symbol, another place). Levels: easy is 4 places and 6 symbols, each once at most; medium is the same with repeats; hard is 5 places and 8 symbols with repeats; digits is 4 different digits from 0 to 9, known as bulls and cows. A code is written as digits, one for each place; in the colour levels 0 to 7 are red, blue, yellow, green, purple, orange, white, black. Send guesses to have them answered against the code of the seed. To get help with a game played elsewhere, send clues instead: guesses with the answers they got. The result says how many codes still fit and suggests one that fits and splits the others well; it is found from the answers only. The code itself is returned only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        level: z.enum(['easy', 'medium', 'hard', 'digits']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        guesses: z.array(z.string().max(5).regex(/^\d+$/)).max(MAX_CODE_GUESSES).default([]),
        clues: z
          .array(
            z.object({
              guess: z.string().max(5).regex(/^\d+$/),
              placed: z.number().int().min(0).max(5),
              misplaced: z.number().int().min(0).max(5),
            }),
          )
          .max(MAX_CODE_GUESSES)
          .optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ level, seed, guesses, clues: sent, solve }) => {
      try {
        const kind = codeKindOf(level);
        const { places, symbols, repeats } = codeKinds[kind];
        if (sent && (guesses.length || solve)) {
          throw new RangeError('Send either clues, or guesses and solve for the code of a seed.');
        }
        const read = (text: string) => {
          const guess = [...text].map(Number);
          if (isCode(kind, guess)) return guess;
          throw new RangeError(
            `A guess needs ${places}${repeats ? '' : ' different'} digits from 0 to ${symbols - 1}.`,
          );
        };
        const { code } = createSecretCode(kind, seed);
        const clues = sent
          ? sent.map(({ guess, placed, misplaced }) => ({
              guess: read(guess),
              answer: { placed, misplaced },
            }))
          : guesses.map((text) => {
              const guess = read(text);
              return { guess, answer: answerToCode(code, guess) };
            });
        // The same clue many times would only cost time.
        const different = [...new Map(clues.map((clue) => [JSON.stringify(clue), clue])).values()];
        const possible = possibleCodes(kind, different);
        const result = {
          level,
          places,
          symbols,
          repeats,
          ...(sent ? {} : { seed }),
          clues: clues.map(({ guess, answer }) => ({ guess: guess.join(''), ...answer })),
          solved: clues.at(-1)?.answer.placed === places,
          possible: possible.length,
          suggestion: suggestCode(possible)?.join('') ?? null,
          ...(solve ? { code: code.join('') } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid code breaker request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'star-battle',
    {
      title: 'Star Battle (queens puzzle) rules, without guessing',
      description:
        'Make a Star Battle puzzle from a seed that never needs a guess, and get the next deduction with its reason. Every row, column and area gets the same number of stars, and no two stars touch, not even at a corner; with one star it is also known as the queens puzzle. size chooses the board: 6, 8 or 9 (one star) or 10 (two stars); level is easy or hard. Cells are numbered row by row from 0. areas has one letter for each cell, one string for each row. marks is one digit for each cell: 0 for nothing, 1 for a cross (no star here), 2 for a star; leave it out for a new puzzle. clashes lists stars that break a rule. A wrong mark is the first thing the hint names. solution is included only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => starKindOf(size, 'easy') >= 0, 'Use 6, 8, 9 or 10.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        marks: z.string().max(100).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, marks: sent, solve }) => {
      try {
        const puzzle = createStarBattle(starKindOf(size, level), seed);
        const marks = sent === undefined ? startQuilt(puzzle) : unpackQuilt(puzzle, sent);
        if (!marks) throw new RangeError(`marks needs ${size * size} digits from 0 to 2.`);
        const hint: StarHint | null = starHint(puzzle, marks);
        const letters = puzzle.areas.map((area) => 'ABCDEFGHIJ'[area]).join('');
        const result = {
          size,
          level,
          seed,
          starsEach: puzzle.stars,
          areas: Array.from({ length: size }, (_, row) => letters.slice(row * size, (row + 1) * size)),
          marks: packQuilt(marks),
          clashes: [...clashesOf(puzzle, marks)],
          solved: areStarsDone(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            because: hint.cells,
            cells: hint.adds,
            mark: hint.reason === 'wrong' ? 0 : hint.isStar ? 2 : 1,
            marks: packQuilt(applyStarHint(marks, hint)),
          },
          ...(solve ? { solution: puzzle.solution } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Star Battle request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'futoshiki',
    {
      title: 'Futoshiki (unequal) rules, without guessing',
      description:
        'Make a Futoshiki puzzle from a seed that never needs a guess, and get the next deduction with its reason. Every row and column has each digit from 1 to size once, and every sign between two neighbouring cells must be true. size chooses the board: 4, 5, 6 or 7; level is easy or hard. Cells are numbered row by row from 0. givens has the digits of the puzzle, 0 for an empty cell; signs lists pairs [low, high]: the digit in cell low is smaller than the one in cell high. digits is one digit for each cell, the givens included, 0 for an empty one; leave it out for a new puzzle. clashes names cells whose digit is twice in a line and signs, as positions in signs, that cannot be true. The reason of the next step is last (the row and column have all other digits), sign (the signs leave one digit), place (the digit fits nowhere else in a row or column) or pair (two cells share the same two digits). A wrong digit is the first thing the hint names, with digit 0. solution is included only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => stonesKindOf(size, 'easy') >= 0, 'Use 4, 5, 6 or 7.')
          .default(5),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        digits: z.string().max(49).regex(/^\d*$/).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, digits: sent, solve }) => {
      try {
        const puzzle = createFutoshiki(stonesKindOf(size, level), seed);
        const marks = sent === undefined ? startStones(puzzle) : unpackStones(puzzle, sent);
        if (!marks) {
          throw new RangeError(
            `digits needs ${size * size} digits from 0 to ${size} and must keep the givens.`,
          );
        }
        const hint = readyStoneHint(puzzle, marks);
        const clashes = stoneClashesOf(puzzle, marks);
        const result = {
          size,
          level,
          seed,
          givens: puzzle.givens.join(''),
          signs: puzzle.signs.map(({ low, high }) => [low, high]),
          digits: marks.digits.join(''),
          clashes: { cells: [...clashes.cells], signs: [...clashes.signs] },
          solved: areStonesDone(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            cell: hint.cell,
            digit: hint.digit,
            because: hint.cells,
            digits: packStones(hint.after),
          },
          ...(solve ? { solution: puzzle.solution.join('') } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Futoshiki request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'killer-sudoku',
    {
      title: 'Killer Sudoku rules, without guessing',
      description:
        'Make a Killer Sudoku from a seed that never needs a guess, and get the next deduction with its reason. size is 6 (digits 1 to 6, boxes of 2 rows and 3 columns) or 9 (digits 1 to 9, boxes of 3 by 3); level is easy or hard. Cells count from 0, row by row from the top left. cages lists every cage with its cells, its sum, its state (open, done or wrong) and ways, the sets of digits that can still fill its empty cells. digits is one digit for each cell, 0 for an empty one; leave it out for a new puzzle. No digit appears twice in a row, column, box or cage; clashes lists the cells that break this. A wrong digit is the first thing the hint names, with digit 0. because lists the cells that show the reason. solution is included only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => killerKindOf(size, 'easy') >= 0, 'Use 6 or 9.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        digits: z.string().max(81).regex(/^\d*$/).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, digits: sent, solve }) => {
      try {
        const puzzle = createKiller(killerKindOf(size, level), seed);
        const marks = sent === undefined ? startKiller(puzzle) : unpackCages(puzzle, sent);
        if (!marks) {
          throw new RangeError(
            `digits needs ${size * size} digits from 0 to ${size}, 0 for an empty cell.`,
          );
        }
        const hint = readyCageHint(puzzle, marks);
        const result = {
          size,
          level,
          seed,
          cages: puzzle.cages.map(({ cells, sum }, cage) => ({
            cells,
            sum,
            state: cageStateOf(puzzle, marks, cage),
            ways: cageWaysOf(puzzle, marks, cage).map((ways) => ways.join('')),
          })),
          digits: marks.digits.join(''),
          clashes: [...cageClashesOf(puzzle, marks)].toSorted((one, two) => one - two),
          solved: isKillerSolved(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            cell: hint.cell,
            digit: hint.digit,
            because: [...new Set(hint.because)],
            digits: hint.after.digits.join(''),
          },
          ...(solve ? { solution: puzzle.solution.join('') } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Killer Sudoku request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'jigsaw-sudoku',
    {
      title: 'Jigsaw Sudoku rules, without guessing',
      description:
        'Make a Jigsaw Sudoku (irregular Sudoku) from a seed that never needs a guess, and get the next deduction with its reason. size is 6, 7 or 9; level is easy or hard. Cells count from 0, row by row from the top left. areas gives the number of the area of each cell, one digit for each cell; every row, column and area has each digit from 1 to size once. givens and digits have one digit for each cell, 0 for an empty one; leave digits out for a new puzzle, and keep the given digits in it. clashes lists the cells whose digit is there twice. A wrong digit is the first thing the hint names, with digit 0. because lists the cells that show why a digit is certain; keeps lists cells that need the named digits for themselves; twin is a cell that must have the same digit. next.digits is the board after the hint. Set solve to true to get the solution too.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => jigsawKindOf(size, 'easy') >= 0, 'Use 6, 7 or 9.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        digits: z.string().max(81).regex(/^\d*$/).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, digits: sent, solve }) => {
      try {
        const puzzle = createJigsaw(jigsawKindOf(size, level), seed);
        const marks = sent === undefined ? startJigsaw(puzzle) : unpackPieces(puzzle, sent);
        if (!marks) {
          throw new RangeError(
            `digits needs ${size * size} digits from 0 to ${size}, 0 for an empty cell, with every given digit in its place.`,
          );
        }
        const hint = readyPieceHint(puzzle, marks);
        const result = {
          size,
          level,
          seed,
          areas: puzzle.areas.join(''),
          givens: puzzle.givens.join(''),
          digits: marks.digits.join(''),
          clashes: [...pieceClashesOf(puzzle, marks)].toSorted((one, two) => one - two),
          solved: isJigsawSolved(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            cell: hint.cell,
            digit: hint.digit,
            because: hint.because,
            ...(hint.reason === 'twin' ? { twin: hint.twin } : {}),
            ...(hint.reason !== 'wrong' && hint.keeps
              ? {
                  keeps: [...hint.keeps].map(([cell, mask]) => ({ cell, digits: digitsIn(mask) })),
                }
              : {}),
            digits: hint.after.digits.join(''),
          },
          ...(solve ? { solution: puzzle.solution.join('') } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Jigsaw Sudoku request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'number-path',
    {
      title: 'Number path rules, without guessing',
      description:
        'Make a number path puzzle from a seed that never needs a guess, and get the next deduction with its reason. One line goes through every cell once, only up, down, left or right, starts at 1, meets the numbers in order and ends at the highest. size is 6, 7 or 8; level is easy or hard. Cells count from 0, row by row from the top left. numbers has the number of each cell, 0 for none. walls lists pairs of cells that the line may not cross between. lines has one digit for each cell: 1 for a line to the cell on the right, 2 for a line to the cell below, 3 for both, 0 for neither; leave it out for a new puzzle. reached counts the cells with a line. clashes lists cells with numbers out of order. next is a certain step: reason is ways (walls, the edge and finished cells leave no other way), early (another way would make a ring or join both ends too soon), order (another way would break the order), trap (another way would leave a cell in because stuck) or wrong (this line must go); cell is the cell it is about, steps the pairs of cells to join or, for wrong, to part, and lines the board after it. Set solve to true to get the whole path too.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => pathKindOf(size, 'easy') >= 0, 'Use 6, 7 or 8.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        lines: z
          .string()
          .max(64)
          .regex(/^[0-3]*$/)
          .optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, lines: sent, solve }) => {
      try {
        const puzzle = createPath(pathKindOf(size, level), seed);
        const lines = sent === undefined ? noLines(puzzle) : unpackLines(puzzle, sent);
        if (!lines) {
          throw new RangeError(
            `lines needs ${size * size} digits from 0 to 3, without a line through a wall or off the board, a ring, or more lines in a cell than can meet there.`,
          );
        }
        const pairsOf = (edges: Iterable<number>) =>
          [...edges].toSorted((one, two) => one - two).map((edge) => pathCellsOf(size, edge));
        const hint = pathHintFor(puzzle, lines);
        const result = {
          size,
          level,
          seed,
          numbers: puzzle.numbers,
          walls: pairsOf(puzzle.walls),
          lines: packLines(lines),
          reached: pathReached(puzzle, lines),
          clashes: [...pathClashesOf(puzzle, lines)].toSorted((one, two) => one - two),
          solved: isPathSolved(puzzle, lines),
          next: hint && {
            reason: hint.reason,
            cell: hint.cell,
            steps: pairsOf(hint.edges),
            because: hint.because,
            lines: packLines(applyPathHint(lines, hint)),
          },
          ...(solve ? { solution: packLines(linesAlong(size, puzzle.path)), path: puzzle.path } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid number path request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'tents-and-trees',
    {
      title: 'Tents and Trees rules, without guessing',
      description:
        'Make a Tents and Trees puzzle from a seed that never needs a guess, and get the next deduction with its reason. Every tree has a tent of its own directly above, below, left or right of it, no two tents touch, not even at a corner, and rowCounts and columnCounts say how many tents each row and column has. size is 6, 8 or 10; level is easy or hard. Cells count from 0, row by row from the top left. trees lists the cells with a tree. marks has one digit for each cell: 0 for nothing, 1 for grass (no tent here), 2 for a tent; trees stay 0; leave it out for a new puzzle. clashes lists tents that touch, tents in a row or column with too many, and tents without a tree of their own. The reason of the next step is tree (one place is left beside it), rest (the line needs all its free cells), taken (the trees beside these cells have their tents), corner (a tent here would take every place of a tree), must or room (a tent here is needed, or leaves too little room, in a row or column). A wrong mark is the first thing the hint names. solution is included only when solve is true. Pure computation: nothing is stored.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => campKindOf(size, 'easy') >= 0, 'Use 6, 8 or 10.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        marks: z
          .string()
          .max(100)
          .regex(/^[0-2]*$/)
          .optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, marks: sent, solve }) => {
      try {
        const puzzle = createCamp(campKindOf(size, level), seed);
        const marks = sent === undefined ? startCamp(puzzle) : unpackCamp(puzzle, sent);
        if (!marks) {
          throw new RangeError(`marks needs ${size * size} digits from 0 to 2, with 0 on every tree.`);
        }
        const hint = campHintFor(puzzle, marks);
        const result = {
          size,
          level,
          seed,
          trees: puzzle.trees,
          rowCounts: puzzle.counts.slice(0, size),
          columnCounts: puzzle.counts.slice(size),
          marks: packCamp(marks),
          tents: tentsOf(marks).length,
          clashes: [...campClashesOf(puzzle, marks)].toSorted((one, two) => one - two),
          solved: isCampSolved(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            because: hint.cells,
            cells: hint.adds,
            mark: hint.reason === 'wrong' ? 0 : hint.isTent ? TENT : 1,
            marks: packCamp(applyCampHint(marks, hint)),
          },
          ...(solve ? { solution: puzzle.solution } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Tents and Trees request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'sliding-puzzle',
    {
      title: 'Sliding number puzzle (15 puzzle) rules',
      description:
        'Make a 15 puzzle from a seed that can always be solved, slide tiles, and get the next tiles to bring home with the slides that do it. size is 3, 4 or 5. Cells count from 0, row by row from the top left. tiles lists the tile in each cell and 0 for the gap, which ends in the last cell. marks is the board as text: one sign for each cell (0 for the gap, 1 to 9, then a for 10 to o for 24), a dot and the number of moves so far; leave it out for a new puzzle. press lists cells whose tile is pressed, one after the other: it slides into the gap with all tiles between, and each tile counts as one move; a cell that is not in the row or column of the gap is refused. next says which tiles come next, where they belong, why (tile: one goes home; pair: two only fit together; end: the last three turn in a circle), the cells to press and the board after them. It is a safe way, not the shortest for the whole puzzle. For size 3, fewestMoves is the exact least number of moves from this board; for larger boards it is null.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => plateKindOf(size) >= 0, 'Use 3, 4 or 5.')
          .default(3),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        marks: z
          .string()
          .max(31)
          .regex(/^[0-9a-o]+\.\d{1,5}$/)
          .optional(),
        press: z.array(z.number().int().min(0).max(24)).max(200).default([]),
      },
    },
    ({ size, seed, marks: sent, press }) => {
      try {
        const puzzle = createPlates(plateKindOf(size), seed);
        const before = sent === undefined ? startPlates(puzzle) : unpackPlates(puzzle, sent);
        if (!before) {
          throw new RangeError('marks is no board of this size that can be solved.');
        }
        const marks = press.reduce((now, cell) => {
          const after = slidePlate(size, now, cell);
          if (after === now) throw new RangeError(`The tile in cell ${cell} cannot slide.`);
          return after;
        }, before);
        const hint = plateHintFor(puzzle, marks);
        const result = {
          size,
          seed,
          tiles: marks.tiles,
          marks: packPlates(marks),
          moves: marks.moves,
          solved: arePlatesSolved(puzzle, marks),
          fewestMoves: fewestMoves(size, marks.tiles),
          next: hint && {
            reason: hint.reason,
            tiles: hint.tiles,
            goals: hint.goals,
            press: hint.path,
            marks: packPlates(applyPlateHint(size, marks, hint)),
          },
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid sliding puzzle request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'snakes-and-ladders',
    {
      title: 'Snakes and ladders board maker',
      description:
        'Make a snakes and ladders board and get a link that opens it in the browser, to play or print. Squares count from 1, bottom left, in rows that turn at each end; size 6, 8 or 10 gives 36, 64 or 100 squares. jumps are pairs of squares [from, to]: up is a ladder, down is a snake. Leave jumps out for a ready set made from seed. questions put a question or task, and if wanted its answer, on squares where no ladder or snake starts and not on the last square. averageThrows is the average number of throws that one player needs. With from (0 is the start) and roll the result also has the move: the squares passed, where it lands and where it ends. exact: a throw that is too high bounces back from the last square. The link holds the questions and answers, so anyone who has it can read them.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => isClimbSize(size), 'Use 6, 8 or 10.')
          .default(10),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        jumps: z
          .array(z.tuple([z.number().int().min(1).max(100), z.number().int().min(1).max(100)]))
          .max(MAX_JUMPS)
          .optional(),
        title: z.string().trim().max(MAX_CLIMB_TITLE).default(''),
        questions: z
          .array(
            z.object({
              square: z.number().int().min(1).max(99),
              text: z.string().trim().min(1).max(MAX_NOTE),
              answer: z.string().trim().max(MAX_CLIMB_ANSWER).default(''),
            }),
          )
          .max(MAX_NOTES)
          .default([]),
        exact: z.boolean().default(true),
        from: z.number().int().min(0).max(99).optional(),
        roll: z.number().int().min(1).max(6).optional(),
      },
    },
    ({ size: given, seed, jumps: own, title, questions, exact, from, roll }) => {
      try {
        const size = given as ClimbSize;
        const jumps: ClimbJump[] = own ?? createJumps(size, seed);
        const problem = problemWithJumps(size, jumps);
        if (problem?.reason === 'stuck') throw new RangeError('Nobody can reach the last square.');
        if (problem) throw new RangeError(`This ladder or snake does not fit: ${problem.at}.`);
        const squares = new Set<number>();
        for (const { square, text, answer } of questions) {
          if (!isClimbLine(text, answer)) {
            throw new RangeError('A question is one line without the sign |.');
          }
          if (!canHoldClimbNote(size, jumps, square) || squares.has(square)) {
            throw new RangeError(`Square ${square} cannot hold this question.`);
          }
          squares.add(square);
        }
        if ((from === undefined) !== (roll === undefined)) throw new RangeError('Send from and roll.');
        const board = { size, jumps, title, notes: questions };
        const result = {
          size,
          jumps,
          title,
          questions,
          averageThrows: Math.round(averageThrows(board, exact)! * 10) / 10,
          ...(from === undefined ? {} : { move: climbFrom(board, from, roll!, exact) }),
          url: `https://runlumi.app/webgames/snakes-and-ladders${climbFragment(board)}`,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid snakes and ladders request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'bingo',
    {
      title: 'Bingo cards and card check',
      description:
        'Make bingo cards, draw calls and check a card. kind 75 is the 5 x 5 card with the letters B I N G O, kind 90 the ticket of 3 rows and 9 columns, kind words a card of your own words (9 to 75 of them; 9 or more give 3 x 3, 16 or more 4 x 4, 25 or more 5 x 5). id names the set of cards. The url opens the set in the browser, where every phone draws its own card. cards makes the cards of the given codes, five letters or digits without I, O, 0 and 1: the same kind, id, words and code always give the same card. Each card lists its rows; null is a blank or the free middle. called lists what has been called, numbers or words, and then every card also says how many lines are complete and whether it is full. draw gives that many calls of a round in the order set by seed. The link holds the title and the words, so anyone who has it can read them.',
      inputSchema: {
        kind: z.enum(['75', '90', 'words']).default('75'),
        id: z.number().int().min(0).max(0xffff_ffff).default(1),
        title: z.string().max(MAX_BINGO_TITLE).default(''),
        words: z
          .array(z.string().max(MAX_BINGO_WORD * 2))
          .max(MAX_BINGO_WORDS)
          .default([]),
        cards: z.array(z.string().max(12)).max(100).default([]),
        called: z
          .array(z.union([z.number().int(), z.string().max(MAX_BINGO_WORD)]))
          .max(90)
          .optional(),
        draw: z.number().int().min(0).max(90).default(0),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ kind, id, title: given, words: typed, cards, called, draw, seed }) => {
      try {
        const title = cleanBingoTitle(given.trim());
        if (title === null) throw new RangeError('The title has characters that cannot be used.');
        let words: string[] = [];
        if (kind === 'words') {
          const read = readBingoWords(typed.join('\n'));
          if (read.problem) throw new RangeError('Send 9 to 75 different words, one in each entry.');
          words = read.words;
        } else if (typed.length) {
          throw new RangeError('words go with kind words.');
        }
        const deck: BingoDeck = { kind, id, title, words };
        const name = (value: number) => (kind === 'words' ? words[value] : value);
        const calls = called?.map((entry) => {
          // Calls of 1 to 75 leave this tool with their letter, such as "G 55".
          const lettered = kind === '75' ? /^\s*([BINGO])[\s-]*(\d+)\s*$/i.exec(String(entry)) : null;
          const number =
            lettered && bingoLetter(Number(lettered[2])) !== lettered[1].toUpperCase()
              ? NaN
              : Number(lettered ? lettered[2] : entry);
          const value =
            kind === 'words'
              ? words.findIndex(
                  (word) => word.toLocaleLowerCase() === String(entry).trim().toLocaleLowerCase(),
                )
              : number;
          const isThere =
            kind === 'words'
              ? value >= 0
              : Number.isInteger(value) && value >= 1 && value <= Number(kind);
          if (!isThere) throw new RangeError(`This was never in the game: ${entry}.`);
          return value;
        });
        const result = {
          kind,
          id,
          title,
          url: `https://runlumi.app/webgames/bingo${bingoFragment(deck)}`,
          cards: cards.map((text) => {
            const code = readBingoCode(text);
            if (!isBingoCode(code)) throw new RangeError(`Not a card code: ${text}.`);
            const card = bingoCard(deck, code);
            const found = calls && checkBingoCard(card, calls);
            return {
              code,
              rows: Array.from({ length: card.rows }, (_, row) =>
                card.cells
                  .slice(row * card.columns, (row + 1) * card.columns)
                  .map((value) => (value === null ? null : name(value))),
              ),
              ...(found ? { lines: found.lines, full: found.isFull, toGo: found.toGo } : {}),
            };
          }),
          calls: bingoOrder(deck, seed)
            .slice(0, draw)
            .map((value) => (kind === '75' ? `${bingoLetter(value)} ${value}` : name(value))),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            { type: 'text', text: error instanceof Error ? error.message : 'Invalid bingo request.' },
          ],
        };
      }
    },
  );

  server.registerTool(
    'sliding-block-puzzle',
    {
      title: 'Sliding block puzzle rules',
      description:
        'Open one of 500 boards of a level of a sliding block puzzle on 6 x 6 cells, slide boats, and get the next move of a shortest solution with its reason. Boats only move along their own line. Boat 0 is the red one; it lies across in the third row and the puzzle is solved when it reaches the right wall. seed names the board (seed modulo 500). board shows six rows from the top: a dot is water and a sign is the number of a boat in base 36. Each boat has its line (the row of a boat that lies across, else the column), its length and its place, the first cell along that line; rows, columns and places count from 0. slides lists boats and their new places, one after the other; a slide through another boat is refused. Slides of one boat without another in between count as one move. marks is the game as text; leave it out for a new puzzle. fewestMoves is the least from the start of the board. next says which boat to move, where to, why (out: the red boat can leave, way: it blocks the red boat, room: the boat in helps needs the room, pass: it must go by before another boat comes between), how many moves are left at least, and the marks after it.',
      inputSchema: {
        level: z.enum(basinLevels).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(0),
        marks: z
          .string()
          .max(420)
          .regex(/^[0-4]+\.\d{1,5}\.(?:[0-9a-z][0-4])*$/)
          .optional(),
        slides: z
          .array(z.object({ boat: z.number().int().min(0).max(35), to: z.number().int().min(0).max(4) }))
          .max(200)
          .default([]),
      },
    },
    ({ level, seed, marks: sent, slides }) => {
      try {
        const puzzle = createBasin(basinLevels.indexOf(level), seed);
        const { boats } = puzzle;
        const before = sent === undefined ? startBasin(puzzle) : unpackBasin(puzzle, sent);
        if (!before) throw new RangeError('marks does not fit this board.');
        const marks = slides.reduce((now, { boat, to }) => {
          const after = slideBoat(boats, now, boat, to);
          if (after === now) throw new RangeError(`Boat ${boat} cannot slide to place ${to}.`);
          return after;
        }, before);
        const signs = [...boatsIn(boats, marks.places)!].map((boat) =>
          boat < 0 ? '.' : boat.toString(36),
        );
        const hint = basinHintFor(puzzle, marks);
        const result = {
          level,
          seed,
          board: Array.from({ length: BASIN_SIZE }, (_, row) =>
            signs.slice(row * BASIN_SIZE, (row + 1) * BASIN_SIZE).join(''),
          ),
          boats: boats.map((boat, index) => ({ ...boat, place: marks.places[index] })),
          marks: packBasin(marks),
          moves: basinMovesOf(marks),
          fewestMoves: puzzle.fewest,
          solved: isBasinSolved(puzzle, marks),
          next: hint && {
            boat: hint.boat,
            to: hint.to,
            reason: hint.reason,
            helps: hint.reason === 'room' ? hint.helps : null,
            movesLeft: hint.left,
            marks: packBasin(hint.after),
          },
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid sliding block request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'word-search',
    {
      title: 'Word search from your own words',
      description:
        'Make a word search from 2 to 20 words in any language, each with 2 to 15 letters, and get a link that opens it in the browser. level easy runs across and down, medium also diagonally, hard in all eight directions. The same input gives the same board. rows has the letters of each row in reading order, separated by spaces; in Arabic and Hebrew the reading order starts at the right. Cells count from 0, row by row. line checks the two end cells of a line: found is the word that stands there, or null. answers is there only with solve. The link holds the words and where they lie, so anyone who has it can read them.',
      inputSchema: {
        words: z.array(z.string().max(MAX_TEXT)).min(2).max(MAX_WORDS),
        title: z.string().trim().max(60).default(''),
        level: z.enum(['easy', 'medium', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        language: z
          .string()
          .regex(/^[a-z]{2,3}$/)
          .default('en')
          .describe('Only Turkish (tr) and Azerbaijani (az) write their capitals in another way.'),
        line: z.tuple([z.number().int().min(0).max(255), z.number().int().min(0).max(255)]).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ words, title, level, seed, language, line, solve }) => {
      try {
        const shape = searchShapes.findIndex((one) => one.level === level);
        const puzzle = createOwn(words, shape, seed, language);
        const { size, cells, entries } = puzzle;
        const found = line && wordAt(puzzle, line);
        const result = {
          title,
          size,
          level,
          seed,
          words: entries.map(({ text }) => text),
          rows: Array.from({ length: size }, (_, row) =>
            cells.slice(row * size, (row + 1) * size).join(' '),
          ),
          ...(found === undefined ? {} : { found: entries[found]?.text ?? null }),
          ...(solve ? { answers: entries.map(({ text, line: at }) => ({ word: text, line: at })) } : {}),
          url: `https://runlumi.app/webgames/word-search${ownFragment({ title, puzzle })}`,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid word search request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'crossword-maker',
    {
      title: 'Crossword from your own words and clues',
      description:
        'Make a crossword from 2 to 20 words with clues in any language, each word with 2 to 15 letters, and get a link that opens it in the browser to play or print. Every word is used; one that shares no letter with the others lies beside them. The same input gives the same board. Cells count from 0, row by row; in Arabic and Hebrew the rows start at the right. rows shows the shape: # is a square for a letter and . is none. across and down have the number, the clue, the number of letters and the cells of each word. marks checks an attempt: one sign or joined letter for each cell, separated by spaces, with a dot where there is none; wrong names the cells that are filled but not right. The words themselves are returned only with solve: true, but the link holds them, so anyone who has it can read them.',
      inputSchema: {
        words: z
          .array(z.object({ word: z.string().max(MAX_WORD_TEXT), clue: z.string().max(MAX_CLUE) }))
          .min(2)
          .max(MAX_CROSSED),
        title: z.string().trim().max(60).default(''),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        language: z
          .string()
          .regex(/^[a-z]{2,3}(-[a-z]{2})?$/)
          .default('en')
          .describe(
            'Decides how letters fill squares: without accents in English, French or Spanish, but not in German.',
          ),
        marks: z.string().max(4_000).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ words, title, seed, language, marks, solve }) => {
      try {
        const puzzle = createCrossword(words, seed, language);
        const { width, height, cells, entries } = puzzle;
        // Small letters and accents count as the letters that the board has.
        const asTyped = (text: string) =>
          text
            .split(' ')
            .map((mark) => {
              const letters = squaresOf(mark, language);
              return letters.length === 1 ? letters[0] : mark;
            })
            .join(' ');
        const tried = marks === undefined ? undefined : unpackCrossword(puzzle, asTyped(marks));
        if (tried === null) throw new RangeError('marks does not fit this board.');
        const listOf = (isDown: boolean) =>
          entries
            .filter((entry) => entry.isDown === isDown)
            .map(({ number, clue, letters, cells: at, text }) => ({
              number,
              clue,
              length: letters.length,
              cells: at,
              ...(solve ? { answer: text } : {}),
            }));
        const rowsOf = (show: (letter: string) => string) =>
          Array.from({ length: height }, (_, row) =>
            cells
              .slice(row * width, (row + 1) * width)
              .map((letter) => (letter === null ? '.' : show(letter)))
              .join(' '),
          );
        const result = {
          title,
          seed,
          width,
          height,
          rows: rowsOf(() => '#'),
          across: listOf(false),
          down: listOf(true),
          ...(tried
            ? {
                solved: isCrosswordSolved(puzzle, tried),
                wrong: tried.flatMap((letter, cell) => (letter && letter !== cells[cell] ? [cell] : [])),
              }
            : {}),
          ...(solve ? { solution: rowsOf((letter) => letter) } : {}),
          url: `https://runlumi.app/webgames/crossword-maker${crosswordFragment({ title, lang: language, puzzle })}`,
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid crossword request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'friend-quiz',
    {
      title: 'How well do you know me: friend quiz links and scores',
      description:
        'A quiz about one person that friends answer by link. action questions lists the ready questions with their numbers and answers, in English. action make returns the url of a quiz of 3 to 10 questions: each item is a ready question as bank (0 to 19) with answer (0 to 3), the one that is true for the quiz maker, or a question of your own as text with 2 to 4 options and answer. action score takes the quiz url as link and a friend’s answers, one number per question, and returns how many are right, not which. The url holds the name, the questions and the true answers, so anyone who has it can read them: put no secrets in it.',
      inputSchema: {
        action: z.enum(['questions', 'make', 'score']).default('make'),
        name: z.string().max(60).default(''),
        items: z
          .array(
            z.object({
              bank: z
                .number()
                .int()
                .min(0)
                .max(FRIEND_BANK_SIZE - 1)
                .optional(),
              text: z
                .string()
                .max(MAX_FRIEND_TEXT * 2)
                .optional(),
              options: z
                .array(z.string().max(MAX_FRIEND_OPTION * 2))
                .max(MAX_FRIEND_OPTIONS)
                .optional(),
              answer: z
                .number()
                .int()
                .min(0)
                .max(MAX_FRIEND_OPTIONS - 1),
            }),
          )
          .max(MAX_FRIEND_QUESTIONS)
          .default([]),
        link: z.string().max(12_200).default(''),
        answers: z
          .array(
            z
              .number()
              .int()
              .min(0)
              .max(MAX_FRIEND_OPTIONS - 1),
          )
          .max(MAX_FRIEND_QUESTIONS)
          .default([]),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, name: given, items: wanted, link, answers, seed }) => {
      try {
        const reply = (result: unknown) => ({
          content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        });
        const copy: Record<string, string> = friendQuizCopy.ui;
        if (action === 'questions') {
          return reply({
            questions: Array.from({ length: FRIEND_BANK_SIZE }, (_, bank) => ({
              bank,
              text: copy[`q${bank}`],
              options: ['a', 'b', 'c', 'd']
                .slice(0, FRIEND_BANK_OPTIONS)
                .map((letter) => copy[`q${bank}${letter}`]),
            })),
          });
        }
        if (action === 'score') {
          const quiz = readFriendQuiz(link.includes('#') ? link.slice(link.indexOf('#')) : '');
          if (!quiz) throw new RangeError('Send the url of a quiz, as action make returns it.');
          const checked = checkFriendAnswers(quiz.items, answers);
          if (!checked) {
            throw new RangeError(`Send one answer for each of the ${quiz.items.length} questions.`);
          }
          const right = countFriendRight(quiz.items, checked);
          const total = quiz.items.length;
          return reply({ name: quiz.name, right, total, verdict: friendVerdict(right, total) });
        }
        const name = cleanFriendName(given.trim());
        if (name === null) throw new RangeError('The name is too long or cannot be kept.');
        const built = wanted.map(({ bank, text, options, answer }): FriendItem => {
          if (bank !== undefined) {
            if (text !== undefined || options !== undefined) {
              throw new RangeError('An item is a ready question (bank) or your own, not both.');
            }
            return { bank, answer };
          }
          const read = readFriendOwn(text ?? '', options ?? [], answer);
          if (!('item' in read))
            throw new RangeError(`A question of your own has a bad ${read.problem}.`);
          return read.item;
        });
        const items = checkFriendItems(built);
        if (!items) {
          throw new RangeError('A quiz has 3 to 10 questions, and no ready question twice.');
        }
        if (!friendQuizFits(seed, items)) throw new RangeError('That is too long for a link.');
        const quiz = { id: seed, name, items };
        return reply({
          url: `https://runlumi.app/webgames/friend-quiz${friendQuizFragment(quiz)}`,
          questions: items.length,
        });
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid friend quiz request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'word-guess-maker',
    {
      title: 'Word guess maker: make a secret word link and mark guesses',
      description:
        'A game in which one person sets a secret word and a friend has six tries to guess it. action make takes a word of 2 to 12 letters in the language lang, and an optional hint, and returns the url to send. action guess takes that url as link and the guesses made so far, and returns each guess with correct, present or absent for every letter; it never returns the word. The url holds the word and hint, packed and not encrypted, so put no secrets in it.',
      inputSchema: {
        action: z.enum(['make', 'guess']).default('make'),
        lang: z.string().max(12).default('en'),
        word: z
          .string()
          .max(MAX_GUESS_TYPED * 2)
          .default(''),
        hint: z
          .string()
          .max(MAX_GUESS_HINT * 2)
          .default(''),
        link: z.string().max(12_200).default(''),
        guesses: z
          .array(z.string().max(MAX_GUESS_TYPED * 2))
          .max(MAX_GUESS_TRIES)
          .default([]),
      },
    },
    ({ action, lang, word, hint, link, guesses }) => {
      try {
        const reply = (result: unknown) => ({
          content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        });
        if (action === 'guess') {
          const puzzle = readGuessPuzzle(link.includes('#') ? link.slice(link.indexOf('#')) : '');
          if (!puzzle) throw new RangeError('Send the url of a word, as action make returns it.');
          const size = puzzle.letters.length;
          const wrong = guesses.find(
            (guess) => readGuessWord(guess, puzzle.lang)?.letters.length !== size,
          );
          if (wrong !== undefined) throw new RangeError(`Every guess needs ${size} letters.`);
          const { rows, status } = replayGuesses(puzzle, guesses, puzzle.lang);
          return reply({ letters: size, hint: puzzle.hint, status, rows });
        }
        if (!requiredGameLocaleIds.some((id) => id === lang)) {
          throw new RangeError('The game has no pages in that language.');
        }
        const secret = readGuessWord(word, lang);
        const clean = cleanGuessHint(hint.trim());
        if (!secret) throw new RangeError(`A word has 2 to ${MAX_GUESS_LETTERS} letters.`);
        if (clean === null) throw new RangeError('The hint is too long or cannot be kept.');
        const path = lang === 'en' ? '' : `/${lang}`;
        const fragment = guessFragment({ lang, word: secret.word, hint: clean });
        return reply({
          url: `https://runlumi.app/webgames${path}/word-guess-maker${fragment}`,
          letters: secret.letters.length,
        });
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid word guess request.',
            },
          ],
        };
      }
    },
  );

  server.registerTool(
    'binary-puzzle',
    {
      title: 'Binary puzzle (0 and 1) rules, without guessing',
      description:
        'Make a binary puzzle from a seed that never needs a guess, and get the next deduction with its reason. Every row and column has as many 0s as 1s, never three of the same side by side, and no two rows and no two columns are the same. size chooses the board: 6, 8 or 10; level is easy or hard. Cells are numbered row by row from 0. givens and cells have one sign for each cell: 0, 1, or a dot for an empty one. Send cells to go on from there, the givens included; leave it out for a new puzzle. clashes names the cells that break a rule. next is the next certain cell: reason is pair (two of the same beside it), gap (between two of the same), full (the line has all of that digit), line (the other digit would leave no way to finish the line), twin (the other digit would make two lines the same) or wrong (this cell must be emptied; its bit is then -1), because lists the cells that show it, and cells is the board after it. The solution is returned only with solve: true.',
      inputSchema: {
        size: z
          .number()
          .int()
          .refine((size) => bitsKindOf(size, 'easy') >= 0, 'Use 6, 8 or 10.')
          .default(6),
        level: z.enum(['easy', 'hard']).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        cells: z
          .string()
          .max(100)
          .regex(/^[01.]*$/)
          .optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, cells: sent, solve }) => {
      try {
        const puzzle = createBinaryPuzzle(bitsKindOf(size, level), seed);
        const marks = sent === undefined ? puzzle.givens : unpackBits(puzzle, sent);
        if (!marks) {
          throw new RangeError(
            `cells needs ${size * size} signs, each 0, 1 or a dot, and must keep the givens.`,
          );
        }
        const hint = binaryPuzzle.hintFor(puzzle, marks);
        const result = {
          size,
          level,
          seed,
          givens: packBits(puzzle.givens),
          cells: packBits(marks),
          clashes: [...bitClashesOf(puzzle, marks)],
          solved: binaryPuzzle.isSolved(puzzle, marks),
          next: hint && {
            reason: hint.reason,
            cell: hint.cell,
            bit: hint.bit,
            because: hint.cells,
            cells: packBits(binaryPuzzle.applyHint(marks, hint)),
          },
          ...(solve ? { solution: packBits(puzzle.solution) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid binary puzzle request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'minesweeper',
    {
      title: 'Minesweeper rules, without guessing',
      description:
        'Make a minesweeper board from a seed that logic alone can clear, show what the player sees, and get the next deduction with its reason. size is columns x rows: 9x9, 9x16, 16x16 or 16x30; levels are easy, medium and hard. Squares are numbered row by row from the top left, from 0. squares is one digit for each square in that order: 0 closed, 1 open, 2 flag; leave it out for a new board, whose first area is already open. An open square with a mine is refused. In board, a digit is an open square, # a closed one and F a flag. The mines are returned only when solve is true. The same seed gives the same board as a game link. It measures no time and saves nothing.',
      inputSchema: {
        size: z.enum(sweepSizes).default('9x9'),
        level: z.enum(sweepLevels).default('easy'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        squares: z.string().max(480).optional(),
        solve: z.boolean().default(false),
      },
    },
    ({ size, level, seed, squares, solve }) => {
      try {
        const puzzle = createMinefield({ size, level }, seed);
        const { rows, columns, mines, isMine } = puzzle;
        if (squares && isMine.some((mine, cell) => mine && squares[cell] === '1')) {
          throw new RangeError('One of the open squares holds a mine.');
        }
        const seen = squares === undefined ? startSweep(puzzle) : unpackSeen(puzzle, squares);
        if (!seen) throw new RangeError(`squares needs ${rows * columns} digits from 0 to 2.`);
        const signs = seen.map((value) => (value >= 0 ? String(value) : value === -2 ? 'F' : '#'));
        const hint = sweepHint(puzzle, seen);
        const result = {
          coordinateSystem: `squares are numbered row by row from the top left; square = row × ${columns} + column, both from 0`,
          size,
          level,
          seed,
          mines,
          board: Array.from({ length: rows }, (_, row) =>
            signs.slice(row * columns, (row + 1) * columns).join(''),
          ),
          squares: packSeen(seen),
          cleared: isFieldCleared(puzzle, seen),
          next: hint && {
            reason: hint.reason,
            safe: hint.isSafe,
            at: hint.cells,
            because: hint.because,
            squares: packSeen(applySweepHint(puzzle, seen, hint)),
          },
          ...(solve ? { minesAt: isMine.flatMap((mine, cell) => (mine ? [cell] : [])) } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid minesweeper request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'mobile-aim-trainer',
    {
      title: 'Mobile aim trainer rules',
      description:
        'Generate a seeded 30-target practice layout or replay normalized taps against it. x and y range from 0 to 1 with the top-left as (0, 0); each tap time is milliseconds since the round began. A hit is a tap within 25 pixels of the target center, so it depends on fieldSize, the width of the square field in pixels (320 by default; the game uses the width on screen). Results include hits, misses, accuracy, elapsed time and completion. Target locations are returned only when solve is explicitly true. No score is saved.',
      inputSchema: {
        action: z.enum(['generate', 'replay']).default('replay'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        fieldSize: z.number().min(120).max(2_000).default(320),
        taps: z
          .array(
            z
              .object({
                x: z.number().min(0).max(1),
                y: z.number().min(0).max(1),
                at: z.number().int().min(0).max(3_600_000),
              })
              .strict(),
          )
          .max(1_000)
          .default([]),
        solve: z.boolean().default(false),
      },
    },
    ({ action, seed, fieldSize, taps, solve }) => {
      try {
        const initial = createAimRun(seed);
        if (action === 'generate') {
          const result = {
            seed,
            targetCount: AIM_TARGET_COUNT,
            coordinateSystem: 'normalized square; top-left is (0, 0), bottom-right is (1, 1)',
            ...(solve ? { targets: initial.targets } : {}),
          };
          return { content: [{ type: 'text', text: JSON.stringify(result) }] };
        }
        const run = taps.reduce(
          (current, tap) => tapAimTarget(current, { x: tap.x, y: tap.y }, tap.at, fieldSize).run,
          initial,
        );
        const result = {
          seed,
          targetCount: AIM_TARGET_COUNT,
          hits: run.hits,
          misses: run.misses,
          accuracy: aimAccuracy(run),
          elapsedMs: run.elapsedMs,
          finished: isAimFinished(run),
          ...(solve ? { targets: run.targets } : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid aim trainer request.',
            },
          ],
        };
      }
    },
  );
  server.registerTool(
    'perfect-circle',
    {
      title: 'Perfect circle drawing score',
      description:
        'Score one bounded drawing stroke using radial consistency, loop closure and angular coverage. Coordinates are normalized from 0 to 1 with the top-left as (0, 0). Partial arcs, tiny marks and open paths are rejected. The tool does not store a stroke or a score.',
      inputSchema: {
        points: z
          .array(
            z
              .object({
                x: z.number().min(0).max(1),
                y: z.number().min(0).max(1),
              })
              .strict(),
          )
          .max(MAX_CIRCLE_POINTS)
          .default([]),
      },
    },
    ({ points }) => ({
      content: [{ type: 'text', text: JSON.stringify(assessCircle(points)) }],
    }),
  );
  const starHole = z.number().int().min(0).max(120);
  server.registerTool(
    'chinese-checkers',
    {
      title: 'Chinese checkers rules',
      description:
        'Replay a bounded list of moves in Chinese checkers (star halma) for 2, 3, 4 or 6 players and return the board, the marbles home, the legal moves and the result, or suggest one move for the player to move at the easy or medium level. Three rule sets: standard (10 marbles, 121 holes), quick (6 marbles, 73 holes) and leap (10 marbles, a hop may cross empty holes if the marble is halfway). Holes are numbered row by row from the top, left to right. A marble takes one step to a neighbouring hole or any number of hops in one turn; give only its first and last hole. The first player to fill the opposite corner wins. After 30 turns each (20 in quick) a full corner with at least one own marble also wins. After 200 turns each without a winner the game is a draw. This tool does not connect players or save games.',
      inputSchema: {
        action: z.enum(['replay', 'suggest']).default('replay'),
        rule: z.enum(starStyles).default('standard'),
        players: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]).default(2),
        moves: z
          .array(z.object({ from: starHole, to: starHole }).strict())
          .max(MAX_STAR_TURNS * 6)
          .default([]),
        level: z.enum(['easy', 'medium']).default('medium'),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
      },
    },
    ({ action, rule, players, moves, level, seed }) => {
      try {
        const state = replayStar(starRule(rule, players), moves.map(starMove));
        const { corners } = starLayouts[rule];
        const result = {
          coordinateSystem:
            'holes are numbered row by row from the top, left to right; owners lists the player in each hole, 0 for an empty one',
          rule,
          status: state.status,
          turn: state.status === 'playing' ? state.turn : null,
          winner: state.winner,
          moves: moves.length,
          owners: state.holes.join(''),
          players: starScores(state).map((marblesHome, index) => {
            const player = (index + 1) as typeof state.turn;
            return {
              player,
              start: corners[starHome(players, player)],
              goal: corners[starGoal(players, player)],
              marblesHome,
            };
          }),
          legalMoves: starMoves(state).map(readStarMove),
          ...(action === 'suggest'
            ? { suggestion: readStarMove(chooseStarMove(state, level, seed)) }
            : {}),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Chinese checkers request.',
            },
          ],
        };
      }
    },
  );
  const dominoText = z
    .string()
    .regex(/^[0-6]-[0-6]$/, 'A tile is two numbers from 0 to 6, such as 2-5.');
  const dominoId = (text: string) => {
    const [a, b] = text.split('-').map(Number);
    return dominoTiles.findIndex(([low, high]) => low === Math.min(a, b) && high === Math.max(a, b));
  };
  const dominoName = (tile: number) => dominoTiles[tile].join('-');
  server.registerTool(
    'dominoes',
    {
      title: 'Dominoes rules',
      description:
        'For dominoes with a double-six set, in three rule sets: draw, block and fives (All Fives). deal: your tiles from a seed (seven, or five when three or four play draw or fives), the size of the boneyard and a link that deals a friend the same tiles. advise: from what one player can see (their hand, the tiles laid so far in order with the end each went to, and how many tiles the others hold), the open ends, every legal play, what each scores in All Fives and a suggested move. It never returns another player’s tiles or the boneyard, and saves nothing.',
      inputSchema: {
        action: z.enum(['deal', 'advise']).default('deal'),
        rule: z.enum(dominoRules).default('draw'),
        players: z.number().int().min(2).max(4).default(2),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        hand: z.array(dominoText).max(28).default([]),
        line: z
          .array(z.object({ tile: dominoText, end: z.enum(dominoEnds).default('right') }))
          .max(28)
          .default([]),
        others: z.array(z.number().int().min(0).max(21)).max(3).default([]),
        level: z.enum(['easy', 'medium', 'hard']).optional(),
      },
    },
    ({ action, rule, players, seed, hand, line, others, level }) => {
      try {
        if (action === 'deal') {
          const round = dealDominoes(rule, players, seed);
          const fragment = dominoFragment({
            rule,
            players,
            starter: 0,
            level: level ?? 'medium',
            seed,
            points: 0,
          });
          const result = {
            rule,
            players,
            seed,
            hand: round.hands[0].map(dominoName),
            boneyard: round.boneyard.length,
            url: `https://runlumi.app/webgames/dominoes${fragment}`,
          };
          return { content: [{ type: 'text', text: JSON.stringify(result) }] };
        }
        let table: DominoTable = emptyDominoTable;
        const seen = new Set<number>();
        const see = (tile: number) => {
          if (seen.has(tile)) throw new RangeError(`${dominoName(tile)} is listed twice.`);
          seen.add(tile);
        };
        for (const step of line) {
          const tile = dominoId(step.tile);
          see(tile);
          const open = dominoOpenEnds(table).find(({ end }) => end === step.end);
          if (table.main.length && !(open && dominoTiles[tile].includes(open.value))) {
            throw new RangeError(`${step.tile} does not fit at the ${step.end} end.`);
          }
          table = placeDomino(table, tile, step.end, rule);
        }
        const held = hand.map(dominoId);
        held.forEach(see);
        if (!held.length) throw new RangeError('Give the tiles in your hand.');
        const unseen = dominoTiles.length - seen.size;
        // Before the first tile everyone holds a full deal; after it only the caller knows.
        const counts =
          others.length || line.length
            ? others
            : Array.from({ length: players - 1 }, () => dominoHandSize(rule, players));
        if (counts.length !== players - 1) {
          throw new RangeError('Give one tile count for each other player.');
        }
        if (counts.includes(0)) throw new RangeError('The round is over: a player has no tiles.');
        const stock = unseen - counts.reduce((sum, count) => sum + count, 0);
        if (stock < 0) throw new RangeError('The others cannot hold that many tiles.');
        const moves = dominoMoves(held, table, stock, rule);
        const read = (move: number) =>
          isDominoPlay(move)
            ? {
                tile: dominoName(dominoTile(move)),
                end: dominoEnd(move),
                points: dominoPoints(table, move, rule),
              }
            : move === DOMINO_DRAW
              ? 'draw'
              : 'pass';
        const view = {
          rule,
          players,
          seat: 0,
          hand: held,
          table,
          counts: [held.length, ...counts],
          stock,
          voids: Array.from({ length: players }, () => []),
        };
        const result = {
          openEnds: dominoOpenEnds(table),
          ...(rule === 'fives' ? { endTotal: dominoTotal(table) } : {}),
          boneyard: stock,
          legalMoves: moves.map(read),
          suggestion: read(chooseDomino(view, level ?? 'hard', seed)),
        };
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid dominoes request.',
            },
          ],
        };
      }
    },
  );
  const trainText = z
    .string()
    .regex(/^(1[0-2]|[0-9])-(1[0-2]|[0-9])$/, 'A tile is two numbers, such as 12-5.');
  const trainPair = (text: string) => text.split('-').map(Number) as [number, number];
  const trainName = (tile: number) => trainTiles[tile].join('-');
  server.registerTool(
    'mexican-train',
    {
      title: 'Mexican Train dominoes',
      description:
        'Mexican Train dominoes with a double-nine or double-twelve set. deal: your tiles from a seed, the station double, the size of the boneyard and a link that deals a friend the same tiles. advise: from what one player can see (their hand, each train from the station outwards with its marker, then the Mexican train last, how many tiles each other player holds), every legal play and a suggested move with its reason. score: the totals and winners of a score sheet, from the pips left in each hand after every round. It never returns another player’s tiles or the boneyard, and saves nothing.',
      inputSchema: {
        action: z.enum(['deal', 'advise', 'score']).default('deal'),
        set: z.union([z.literal(9), z.literal(12)]).default(12),
        players: z.number().int().min(2).max(4).default(4),
        station: z.number().int().min(0).max(12).optional(),
        seed: z.number().int().min(0).max(0xffff_ffff).default(1),
        level: z.enum(['easy', 'medium', 'hard']).optional(),
        hand: z.array(trainText).max(91).default([]),
        trains: z
          .array(
            z.object({
              tiles: z.array(trainText).max(91).default([]),
              open: z.boolean().default(false),
            }),
          )
          .max(5)
          .default([]),
        others: z.array(z.number().int().min(1).max(91)).max(3).default([]),
        double: z.number().int().min(0).max(4).optional(),
        drawn: z.boolean().default(false),
        rounds: z
          .array(z.array(z.number().int().min(0).max(999)).min(2).max(8))
          .max(13)
          .default([]),
      },
    },
    ({ action, set, players, station, seed, level, hand, trains, others, double, drawn, rounds }) => {
      try {
        const answer = (result: unknown) => ({
          content: [{ type: 'text' as const, text: JSON.stringify(result) }],
        });
        if (action === 'score') {
          const count = rounds[0]?.length;
          if (!count) throw new RangeError('Give the pips left in each hand, one list for each round.');
          if (rounds.some((round) => round.length !== count)) {
            throw new RangeError('Every round needs one number for each player.');
          }
          const totals = trainTotals(rounds, count);
          return answer({ rounds: rounds.length, totals, winners: fewestPips(totals) });
        }
        const size = set as SetSize;
        const engine = station ?? size;
        if (engine > size) throw new RangeError('The station is a double of the set.');
        if (action === 'deal') {
          const round = dealTrains(size, players, engine, seed);
          const fragment = trainFragment({
            set: size,
            players,
            engine,
            starter: 0,
            level: level ?? 'medium',
            seed,
            points: 0,
          });
          return answer({
            set: size,
            players,
            station: engine,
            seed,
            hand: round.hands[0].map(trainName),
            boneyard: round.boneyard.length,
            url: `https://runlumi.app/webgames/mexican-train${fragment}`,
          });
        }
        const seen = new Set<number>([trainTileId(engine, engine)]);
        const tileFrom = (text: string) => {
          const [a, b] = trainPair(text);
          if (a > size || b > size) throw new RangeError(`${text} is not in a double ${size} set.`);
          const tile = trainTileId(a, b);
          if (seen.has(tile)) throw new RangeError(`${text} is listed twice or is the station.`);
          seen.add(tile);
          return tile;
        };
        const given: { tiles: string[]; open: boolean }[] = trains.length
          ? trains
          : Array.from({ length: players + 1 }, () => ({ tiles: [], open: false }));
        if (given.length !== players + 1) {
          throw new RangeError('Give one train for each player, then the Mexican train.');
        }
        const laid: Train[] = given.map(({ tiles, open }, index) => {
          let end = engine;
          return {
            isOpen: index === players || open,
            tiles: tiles.map((text) => {
              const tile = tileFrom(text);
              if (!trainHolds(tile, end)) throw new RangeError(`${text} does not follow a ${end}.`);
              const a = end;
              end = trainOther(tile, end);
              return { tile, a, b: end };
            }),
          };
        });
        const held = hand.map(tileFrom);
        if (!held.length) throw new RangeError('Give the tiles in your hand.');
        // A train that ends in a double still needs cover while a tile with that number is not laid.
        const onTrains = new Set(laid.flatMap((train) => train.tiles.map(({ tile }) => tile)));
        const waiting = laid.flatMap(({ tiles: line }, index) => {
          const last = line.at(-1);
          if (!last || last.a !== last.b) return [];
          const isCoverable = trainTiles.some(
            (pair, tile) =>
              pair[1] <= size &&
              pair.includes(last.b) &&
              tile !== trainTileId(engine, engine) &&
              !onTrains.has(tile),
          );
          return isCoverable ? [index] : [];
        });
        if (waiting.length > 1) throw new RangeError('Only one double can be waiting for cover.');
        if (double !== undefined && double !== waiting[0]) {
          throw new RangeError('That train has no double waiting for cover.');
        }
        const covered = waiting[0] ?? null;
        const unseen = trainTiles.filter(([, high]) => high <= size).length - seen.size;
        // Before the first tile everyone holds a full deal; after it only the caller knows.
        const isDeal = !onTrains.size && held.length === trainHandSize(size, players);
        if (others.length ? others.length !== players - 1 : !isDeal) {
          throw new RangeError('Give one tile count for each other player.');
        }
        const counts = others.length ? others : Array.from({ length: players - 1 }, () => held.length);
        const inOthers = counts.reduce((sum, count) => sum + count, 0);
        if (inOthers > unseen) throw new RangeError('The others cannot hold that many tiles.');
        const stock = unseen - inOthers;
        const round: TrainRound = {
          set: size,
          players,
          engine,
          seed,
          starter: 0,
          hands: [held, ...Array.from({ length: players - 1 }, () => [] as number[])],
          boneyard: Array.from({ length: stock }, () => -1),
          trains: laid,
          double: covered,
          turn: 0,
          hasDrawn: drawn,
          passes: 0,
          last: null,
          result: null,
        };
        const read = (move: number) =>
          isTrainPlay(move)
            ? { tile: trainName(trainTile(move)), train: trainIndex(move) }
            : move === TRAIN_DRAW
              ? 'draw'
              : 'pass';
        const view = {
          set: size,
          players,
          seat: 0,
          hand: held,
          engine,
          trains: laid,
          double: covered,
          hasDrawn: drawn,
          counts: [held.length, ...counts],
          stock,
        };
        const advice = adviseTrain(view);
        return answer({
          ends: laid.map((_, train) => trainEnd(round, train)),
          boneyard: stock,
          legalMoves: trainMoves(round).map(read),
          suggestion: read(advice.move),
          why: advice.why,
        });
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: error instanceof Error ? error.message : 'Invalid Mexican Train request.',
            },
          ],
        };
      }
    },
  );
  server.registerResource(
    'examples',
    'lumi://web-games/examples',
    {
      description: 'Runnable tools/call arguments keyed by published game name.',
      mimeType: 'application/json',
    },
    (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(examples) }],
    }),
  );
  return server;
}
