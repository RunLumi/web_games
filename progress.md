Original prompt: upgrade [web_games](web_games/) the whole repo into new strategy and double check everything until everything is done

## Work log

## 2027-01-01 — Binary Puzzle, game twenty-nine

- Added G013, Binary Puzzle (0 and 1), on 6 × 6, 8 × 8 and 10 × 10 cells, easy or hard: a daily puzzle with a run of days, hints that say why the next cell is certain, undo, and a link with the same puzzle and a time to beat.
- Easy puzzles need only neighbours and counting; hard ones also need a whole row or column. A search that tries everything finds one solution for each board it tries.
- It does not use the names Binairo, Takuzu or Binero, which are said to be trademarks.
- Gave it the Punch Tape design. Added machine-draft copy for 121 locale routes and the `binary-puzzle` MCP tool. It is the first game without Vietnamese (owner, 31 December 2026): `requiredGameLocaleIds` leaves `vi` out, and a test keeps new games from getting it.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-31 — Futoshiki, game twenty-eight

- Added G009, Futoshiki, on 4 × 4 to 7 × 7 cells, easy or hard: a daily puzzle with a run of days, small notes, hints that say why the next digit is certain, undo, and a link with the same puzzle and a time to beat.
- Easy puzzles need only one cell at a time; hard ones also need a whole row or column. A search that tries everything finds one solution for each board it tries.
- It is the fifth game on `use-solo-puzzle.ts`, which did not have to change.
- Gave it the Stepping Stones design. Added machine-draft copy for all 122 locale routes and the `futoshiki` MCP tool.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-25 — Star Battle, game twenty-seven

- Added G016, Star Battle, which people also call the queens puzzle: 6 × 6, 8 × 8 and 9 × 9 with one star and 10 × 10 with two, easy or hard, a daily puzzle with a run of days, hints that frame the cells to look at and say why, strokes that cross out several cells, and a link with the same puzzle and a time to beat.
- A solver without guessing decides whether a board is kept; a separate search in the tests finds exactly one solution for each board it tries.
- Gave it the Patchwork Quilt design: seams with stitches show the areas, so nobody has to tell colours apart. Added machine-draft copy for all 122 locale routes and the `star-battle` MCP tool.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-25 — Code Breaker, game twenty-six

- Added G300, the code breaking game, with bulls and cows (G301) as its digit level: 4 of 6 colours without and with repeats, 5 of 8 colours, or 4 different digits; a daily code with a run of days; the number of codes still possible after each guess; hints that judge a full row or show a code that fits; a link with the same code and the number of guesses to beat.
- A player can make a code for a friend. The game looks for a seed that gives this code, so the link has the same form as every other one.
- `use-solo-puzzle.ts` and `solo-saves.ts` can now count turns instead of time. Links and saves of the other games did not change.
- Gave it the Button Tin design, with a shape for every colour. Added machine-draft copy for all 122 locale routes and the `code-breaker` MCP tool, which also helps with a game played elsewhere.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-25 — Kakuro, game twenty-five

- Added G004, cross sums, on 6 × 6, 8 × 10 and 9 × 12 cells, easy or hard: a daily puzzle with a run of days, small notes, a list of the digits that can still make each sum, hints that say why the next digit is certain, undo, and a link with the same puzzle and a time to beat.
- Every puzzle can be solved one certain step at a time. A test that tries everything finds one solution for each.
- It is the second game on `use-solo-puzzle.ts`, which did not have to change.
- Gave it the Taxi Rank design. Added machine-draft copy for all 122 locale routes and the `kakuro` MCP tool.
- Moved the full-screen test of every game in every language to `tests/locale-fullscreen.spec.ts`. CI runs it in two jobs of its own, because one of the four browser jobs came close to its 15 minutes.
- The game directory shows 48 games on a page instead of 24. Otherwise this game would have been alone on a second page.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-25 — Hashi, game twenty-four

- Added G008, the bridges puzzle, on 7 × 7, 8 × 11 and 10 × 14 cells, easy or hard: a daily puzzle with a run of days, hints that say why the next bridge is certain, swipe or tap to build, undo, and a link with the same puzzle and a time to beat.
- Every puzzle can be solved from what is visible on the board, one certain step at a time. A test that tries everything finds one solution for each.
- Moved the save state, daily run, tabs and link challenge of a puzzle for one player into `src/lib/game/solo-saves.ts` and `use-solo-puzzle.ts`. Nonogram still has its own copy.
- Gave it the Pink Salt Lake design. Added machine-draft copy for all 122 locale routes and the `hashi` MCP tool.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-25 — Nonogram, game twenty-three

- Added G002 on 5 × 5, 10 × 10, 15 × 15 and 20 × 20 squares: a daily picture with a run of days, hints that mark one line and say why, drag to fill, undo, and a link with the same puzzle and a time to beat.
- The site draws its own pictures: twenty-four drawings that vary with the seed on the two large sizes, mostly hand-drawn ones on 10 × 10. A solver that looks at one line at a time checks each, so none needs a guess.
- Gave it the Tile Picture design: teal tiles on pale plaster, and the finished picture in five glazes.
- Added machine-draft copy for all 122 locale routes and the `nonogram` MCP tool.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-25 — Chinese Checkers, game twenty-two

- Added G297 for two, three, four or six players: against the computer at three levels, around one phone with the computer in any free place, or turn by turn through a link for two. Three rule sets: 10 marbles, a short game with 6, and long hops.
- A marble left in someone's goal cannot block the win for ever: after 30 turns each (20 in the short game) a full corner with at least one own marble wins.
- Gave it the Violet Star design: each player has a color and a sign, and a line shows the way of every hop.
- Added machine-draft copy for all 122 locale routes and the `chinese-checkers` MCP tool.
- Open: native review, five real-phone playtests, Safari and Firefox.

## 2026-12-24 — Perfect Circle, game twenty-one

- Added G207 as a five-stroke precision challenge with mouse, touch and keyboard drawing, geometric scoring for radial consistency, closure and full-circle coverage, fullscreen play, a local best and result-only sharing.
- Gave it the Ink Observatory visual system: vellum on deep plum, lime scoring, a crosshair drawing surface and responsive compact layouts. Its dedicated `DESIGN.md` is registry-checked against every published game's design document.
- Added machine-draft title, summary and control copy for all 122 locale routes and exposed bounded circle assessment through MCP and its example resource. The fullscreen design spec records safe-area, portrait, landscape and fallback behavior.
- Final checks: 329/329 Node tests; all 301 Playwright cases passed across the serial full run and one focused rerun after raising a locale-sweep timeout to 180 seconds; Astro check had 0 errors and 0 warnings (2 existing unused-variable hints); build emitted 3,417 pages and verified 3,416 canonical URLs across 122 locales; Wrangler dry run bundled 1,685.36 KiB (305.07 KiB gzip).

## 2026-12-24 — Mobile Aim Trainer, game twenty

- Added G202 as a 30-target touch aim run with seeded placement, hit and miss tracking, accuracy, average and total time, a local best, result sharing, keyboard reticle controls, and native or fallback full screen.
- Its Neon Cartography art direction has an original radar field, citron ring target, keyboard keycap cue, responsive landscape layout, reduced-motion behavior, and no audio or game-state network requests.
- Added concise machine-draft copy and translated controls for all 122 locale routes, including the adopted top 86 speaker-language targets. Its bounded scoring rules are exposed as an MCP tool and example.

## 2026-12-24 — Minesweeper without guessing, the nineteenth game

- Added `minesweeper` (G001 and G484): 9 × 9, 9 × 16, 16 × 16 or 16 × 30 at three levels, a daily board with a run of days, hints that give the reason for a step, a way back after a mine, and a link with the same board and a time to beat.
- The solver that gives the hints also makes the boards: mines that would force a guess are moved until logic clears the board. A test proves every step with a search that shares nothing with that solver.
- The first area is open from the start, so that a link and the daily board are the same for everyone.
- Changing how boards are made changes every link already sent and the board of the current day; `tests/fixtures/minesweeper.json` guards it.
- `solvedOn` and the streak type moved to `src/lib/game/days.ts`, because a second game uses them.
- Boards that are 16 wide are moved sideways on a phone. Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Sequence memory, the eighteenth game

- Added `sequence-memory` (G198): watch lights and repeat them on 2 × 2, 3 × 3 or 4 × 4 panes, forwards or backwards; two players on one phone repeat and add a light in turns; a link gives a friend the same sequence.
- A light never shows three times in a row, and never twice on 9 or 16 panes. The playback stays below three flashes a second at every length.
- Changing how sequences are made changes every link already sent; a fixture in `tests/fixtures/sequence-memory.json` guards it.
- Scores on a friend's sequence are not saved as a best, because the same link can be opened again. Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Sea battle solitaire, the seventeenth game

- Added `sea-battle-solitaire` (G021), the puzzle also known as Bimaru: 6 × 6, 8 × 8 or 10 × 10 at three levels, a daily puzzle with a run of days, hints that give the reason for a step, and a link with a time to beat.
- Every puzzle is made by the solver that gives the hints, so logic alone leads to its one answer. A test counts the answers with a search that shares nothing with that solver.
- The round clock and the day and streak helpers moved to `src/lib/game/`, because a second game uses them.
- Changing how puzzles are made changes every link already sent and the puzzle of the current day.
- Squares on 8 × 8 and 10 × 10 are under 44 px at 320 px. Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Backgammon, the sixteenth game

- Added `backgammon` (G294): classic, long nardy, plakoto or three checkers, against the computer (three levels) or for two on one phone. Pages in Russian, Ukrainian, Kazakh, Armenian and other languages where that is the usual game start with long nardy.
- One number fixes every roll before the first move, so the computer cannot bend the dice and a shared challenge repeats them. Challenge games do not count for the streak.
- Below 700 px the board is turned on its side: each point is a wide row instead of a strip of 24 px.
- Removed `@huggingface/transformers`: nothing imported it, and downloading its native part stopped two deploys.
- Not offered: the doubling cube, double wins, matches, Fevga, online rooms. Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Schulte table, the fifteenth game

- Added `schulte-table` (G219): find the shuffled numbers in order, 3 × 3 to 7 × 7, counting up, down, or red and black in turns (the Gorbov table).
- Every round is a race: against the saved best run for that size and order, or against a friend whose link holds the same table and the time of each step. The bars show progress only, never a place in the table.
- A run on a friend's table is not saved as a best time, because the link can be opened again.
- A 7 × 7 square is 44 px on a 320 px phone. Larger tables are left out for that reason.
- Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Sea battle, the fourteenth game

- Added `sea-battle` (G137 and G302): against the computer (three levels) or for two on one phone behind a privacy screen, with 5 ships, 10 ships that never touch, a salvo, or a small 8 × 8 sea. Pages in Russian, Ukrainian, Polish and other languages where that is the usual game start with 10 ships.
- The computer is given only what a player in its place can see. A test shows that two fleets the shots have missed look the same to it.
- There are no turn-by-turn links: a link would show the sender's ships. After a win a link carries the rules, the seed of the computer's fleet and the number of shots.
- On a 320 px phone a square of the 10 × 10 sea is about 31 px wide, below the 44 px target.
- Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Nine men's morris, the thirteenth game

- Added `nine-mens-morris` (G115 and G319): against the computer (three levels), on one phone, or turn by turn through links, with 9 pieces (with or without flying), 6 pieces on a small board, or 12 pieces with diagonal lines, as in Morabaraba. The Zulu page starts with 12 pieces.
- Making a mill and taking a piece are two steps by the same side, so links, undo and the computer needed no change in the shared turn game.
- A test compares the legal moves of 240 random games with the rules written a second time from the drawing of the board.
- In local matches hard scored 33 wins, 4 losses and 3 ties against medium, and medium beat easy 80 of 80 (all four sets of rules). Strength against people and speed on phones are not measured.
- Copy in all 122 locales is a machine draft; many names in smaller languages are descriptive, not traditional. No real-phone playtests yet.

## 2026-12-24 — Imposter word game: hint and no-word rounds, up to 12 players

- The game only gave the imposter a similar word without telling them. Google suggests “imposter word game with hint” and “imposter word game online with hint” (read 2026-12-24; wording, not volume), and the store and browser listings found that day describe an imposter who does not get the word, for groups of up to 12 or 20. The group now chooses: a similar word, a hint, or no word.
- The start setting is still the similar word, so the summaries and the names 谁是卧底 and ワードウルフ stay right. Seeds deal the same players and words as before.
- The limit is 12 players instead of 8. All 122 locales have the new labels and a second question on the page; they are machine drafts.
- The MCP tool takes `imposterMode`; without it the answers are unchanged.

## 2026-12-24 — Checkers, the twelfth game

- Added `checkers` (G110 and G296): against the computer (three levels), on one phone, or turn by turn through links, with American, international (10 × 10), Brazilian, Russian, Spanish or Turkish rules. Each language starts with its usual rules or the nearest set; the choice is remembered.
- Each jump of a longer capture is its own move in the list, so links, undo and the computer needed no new format. The shared turn game now offers a list of rules when a game has more than two, and passes the rules to side names, because dark opens only in the American game.
- The American move generator matches the published move counts for the first six moves (7, 49, 302, 1469, 7361, 36768). The counts of the other sets are kept in a test to guard against changes; they were not compared with a published source.
- In local matches hard beat medium 24 of 24 (four games per rule set) and medium beat easy 60 of 60 (American, international and Turkish). Strength against people and speed on phones are not measured.
- Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-24 — Mancala, the eleventh game

- Added `mancala` (G112 and G318): against the computer (three levels), on one phone, or turn by turn through links, with the usual capture rule or avalanche mode. Pointing at a pit, or holding a finger on it, outlines where the last stone will land, and every move is shown stone by stone.
- On a phone the stores lie above and below the pits, so all twelve pits are at least 44 px wide at 320 px. The player's own pits are always the near row; for that the shared turn game now tells a board which side holds the phone.
- In avalanche mode a deep search took 35 to 38 of the 48 stones before the other player had moved. Both upper levels therefore look only two moves ahead there and take at most 17 in 600 measured openings.
- In local matches medium beat easy 38 of 40 and hard beat medium 9 of 10 with captures, and 69% and 77% of 400 games in avalanche mode. A move took at most about 0.1 s on a desktop Mac. Strength against people and speed on phones are not measured.
- Copy in all 122 locales is a machine draft. No real-phone playtests yet.

## 2026-12-23 — Reversi, the tenth game

- Added `reversi` (G111 and G317): against the computer (three levels), on one phone, or turn by turn through links, on 8 × 8 or 6 × 6. Dots mark the playable squares; pointing at one, or holding a finger on it, outlines the discs it turns over.
- Squares are 39 px at 320 px, so a tap reaches the nearest playable square within 22 px of its center instead of making the board scroll. Two playable squares side by side still share that space.
- A side without a move misses its turn. The shared turn game already followed turns that do not alternate.
- The move generator matches the usual move counts for the first six moves (4, 12, 56, 244, 1396, 8200). The computer searches a fixed number of positions. In local matches on the 8 × 8 board medium beat easy 60 of 60 and hard beat medium 23 of 24, at most about 0.3 s a move on a desktop Mac. Its strength against people and its speed on phones are not measured.
- CI runs the browser suite in three parts beside the other checks, and a deploy needs all of them. One job had used up to 13 of its 15 minutes.
- Copy in all 122 locales is a machine draft, and a test keeps the brand name out. No real-phone playtests yet.

## 2026-12-23 — Dots and Boxes against the computer and by link

- The live game worked only for two people on one phone. On 2026-12-23 Google suggested “dots and boxes vs computer”, “dots and boxes against computer”, “dots and boxes online 2 player” and “dots and boxes online with friends”. These show wording, not volume.
- It now uses the shared turn game: the computer at three levels, one phone, or links, on 3 × 3 or 4 × 4 boxes. The computer is the default opponent. Hard plays the last 18 lines perfectly; a test compares it with a plain search through the real rules.
- `turns.ts` can now follow a game where a move keeps the turn (`turn` and `movers`). Gomoku, ultimate tic-tac-toe and four in a row do not set them and alternate as before. A link is offered only when the turn has passed.
- A result can be shared only after a round ends; before, an unfinished score could be shared.
- The new copy in all 122 locales joins sentences this game and four in a row already had. It is still a machine draft that needs native review.

## 2026-12-23 — playtest protocol covers the published catalog

- The playtest sheet now includes tasks for all nine published games and the required rotation, background/resume, reduced-motion, multi-touch and pass-and-play privacy checks.
- No real-phone sessions have been recorded; the five-player release bar remains open for each game.

## 2026-12-23 — nine-game mobile and production verification

- PR #59 merged as `8c1a633`. Four in a Row now keeps 44 px mobile targets: the standard board fits at 320 px, the large board scrolls inside its frame, and fullscreen keeps the target size on short screens.
- Local `npm run verify` passed on Node 24.22.2. All 11 Four-in-a-Row browser tests passed after the final layout fix.
- Hosted main run `51333519971` passed all 105 Playwright tests, deployed, and read back all 1,952 production pages across 122 locale routes. Local `npm run test:scale` passed with 509 games × 122 locale targets: 67,711 HTML files, 67,710 canonical URLs, 522 shared OG images, in 676.8 seconds.
- `npm run i18n:status` reports complete packs for all nine games across all 122 routes; every game and site pack remains `machine-draft`. Native translation and Vietnamese word-list review, plus five unassisted real-phone plays per game, remain open.

## 2026-12-23 — Hex Path Blocker becomes Trap the Cat Hex Puzzle

- Google suggests nothing for “hex path blocker”. On 2026-12-23 it suggested “trap the cat hexagon game”, “circle the cat game online”, “encierra al gato juego”, “cercar o gato jogo”, “поймай кота онлайн”, “vang de kat spel” and “고양이 가두기 게임”. These show wording, not volume. The rules were already this puzzle, so the runner is now a cat and every locale uses that name. The slug, seeds, rules and MCP input are unchanged.
- This replaces the earlier “no cat character” note in the G479 spec. “Trap the cat” describes the mechanic and unrelated sites use it; no trademark search beyond the web was made. The titles Chat Noir and 围住神经猫 belong to specific games and are not used.
- The old copy was a poor machine draft: several languages called a hexagon a hexadecimal number, some left “Quick hex path” in English, and 37 titles were over 65 characters. All 122 packs are rewritten, still as machine drafts that need native review.
- Unit tests cover title length, search terms, the hexadecimal mistake and borrowed titles.

## 2026-12-23 — Secret Word Party uses the words players search for

- No locale used the usual name of this game. Google suggestions read that day include “imposter word game online”, “juego del impostor palabras online gratis”, “谁是卧底线上玩”, “ワードウルフ ブラウザ” and “ai là gián điệp web”; they show wording, not volume. 40 locales now use that name, or the closest natural one where no suggestion was found, in the name, title and description. The slug is unchanged.
- 114 titles were the name plus the whole summary, and 110 were longer than 65 characters. Every title is now a name and a short phrase.
- In 19 languages the answer to “Do players need separate phones?” began with “Number” instead of “No”; others left “No.” in English or ran two sentences together. All are corrected, as are summaries that read “pass” as passing an exam or walking past.
- Unit tests cover title length, search terms and the “No” answers. All copy is still a machine draft that needs native review.

## 2026-12-23 — Production readback waits for new pages

- The deploy of Four in a Row published every page, but the readback saw 404 on 14 of its new pages within seconds and failed the run, so IndexNow was not told. All 122 pages answered 200 a few minutes later.
- `scripts/verify-live.mjs` now checks failed pages again after 15, 30 and 60 seconds. A page that is still wrong after that fails the deploy, as before.

## 2026-12-23 — Four in a row, the ninth game

- Added `four-in-a-row` (G108 and G316): drop discs against the computer (three levels), on one phone, or turn by turn through links. A pale disc shows where a move lands; a finger can slide to another column before letting go. A 9 × 7 board is optional.
- It uses the shared `turn-game.tsx`, whose Place button is now optional.
- In this game, Gomoku and Ultimate Tic-Tac-Toe, closing or reloading the page after five of your own moves against the computer now ends the streak, as the pages already said. Before, a reload saved it.
- The computer searches a fixed number of positions, so a move depends only on board, level and seed. The seed also varies moves of nearly equal value: without that, one winning game against it could be repeated move for move. In local matches medium beat easy 80 of 80 before that change, and after it hard beat medium 47 of 48, at most about 0.15 s a move on a desktop Mac. Its strength against people and its speed on phones are not measured.
- The name is generic in all 122 locales, and a test keeps brand names out. Copy is a machine draft. No real-phone playtests yet.

## 2026-12-23 — Ultimate tic-tac-toe, the eighth game

- Added `ultimate-tic-tac-toe` (G109): nine small boards against the computer (three levels), on one phone, or turn by turn through links. Aiming at a square shows the board it sends the opponent to. An optional rule lets the side with more boards win a tie; it is off by default.
- Turns, links, streaks, the worker and the controls moved from Gomoku to `src/lib/game/` (`turn-game.tsx` and the modules it uses). Gomoku keeps its storage key, link format and browser tests unchanged.
- The computer searches a fixed number of positions, so a move depends only on board, level and seed. In local matches medium beat easy 40 of 40 and hard beat medium 31 of 32 with one tie, at most about 0.15 s a move on a desktop Mac. Its strength against people and its speed on phones are not measured.
- Copy exists for all 122 locale routes as machine drafts. No real-phone playtests yet.

## 2026-12-23 — Gomoku, the seventh game

- Added `gomoku` (G106): five in a row on 15 × 15 against the computer (three levels), on one phone, or turn by turn through links. An optional rule ignores a five closed at both ends, as many Vietnamese caro players expect; it is on by default on Vietnamese pages.
- The computer counts positions, not time, so a move depends only on board, level and seed. In local matches medium beat easy 40 of 40 and hard beat medium 20 of 20. Its strength against people is not measured. It runs in a worker.
- Squares are about 21 px on a 320 px phone, so a finger aims first and then confirms with a second tap or the Place button. A mouse or key plays at once.
- Links hold the rule and the moves in the fragment. Opened links are replayed and ignored when a move is illegal.
- Copy exists for all 122 locale routes as machine drafts. No real-phone playtests yet.

## 2026-12-23 — other games offered when a round ends

- Every game page linked to other games only below its rules. All six games now also show up to two of those links inside the game when a round ends, in all 122 locales, using the existing "Related games" text.
- The links ignore taps for 0.7 s after they appear, because Mental Math Sprint can end while a player is still tapping answers. New drafts from `npm run new` include them.
- Vietnamese Daily Word Guess is offered this way only on Vietnamese pages (`playableIn` in its `meta.ts`); elsewhere most players could not finish it. The full list below the rules is unchanged.

## 2026-12-23 — every game links to the other games

- Dots and Boxes and Mental Math Sprint linked to no other game, and no game linked to them, because `relatedGames()` dropped games without a shared category or tag. The other four were linked mainly through the technical tag `no-backend`.
- Real matches still come first; other games now fill the free slots, up to six links. The build check and a 320 px browser test cover it.

## 2026-12-23 — merge and route-wide production readback

- PR #45 merged as `44bdc3cf1cabb6384cdbc6640dbe264c6c585b6d`. Its hosted `verify` job and all 51 Playwright tests passed, including all 122 directory/category routes at 320 px and the Greek narrow-header fix.
- PR #46 also merged, adding related-game links on all six games.
- The post-merge workflow deployed successfully. Its production smoke readback returned 200 for `/webgames` and `/webgames/sitemap.xml`, 404 for an unknown game route, and 405 for `/webgames/mcp`.
- This follow-up adds `npm run verify:live` to the deploy workflow. It derives all 1,586 canonical page URLs from the build catalogs and checks the production response, title, locale, direction, canonical, one analytics disclosure and 122 footer language links. Both validator tests pass, and the validator passed against all 1,586 local build pages.
- Main run `51237288605` then deployed and read back all 1,586 production pages successfully: HTTP 200, title, `lang`/`dir`, canonical URL, one analytics disclosure and 122 footer language links.
- The expanded local unit suite passed 97/98; the sole failure is the sandbox's `127.0.0.1` MCP HTTP bind restriction. Hosted CI will run that transport test.
- Native review of machine-draft copy and five unassisted phone playtests per pilot remain open.

## 2026-12-23 — full site locale packs and screenshot regression coverage

- Added full directory and category packs for all 122 routes, including a localized analytics disclosure used on every route. `npm run i18n:status` reports 122/122 site packs and 122/122 game packs for each of the six pilots; all remain marked `machine-draft` for tester review.
- Added checks for every site UI/category key, script-family text, distinct category summaries and descriptions, and unique localized game titles. The focused locale/core run passed all 14 tests.
- Against the current main base, `npm run check` passed with zero errors, warnings or hints. `npm run build` passed with 1,587 generated pages and 1,586 canonical URLs across 122 locales. `wrangler deploy --dry-run` passed at 1,466.32 KiB (253.62 KiB gzip).
- `npm run test:scale` passed for 506 games × 122 locale targets: 67,345 HTML pages, 67,344 canonical URLs and 519 shared OG images in 371.8 seconds. This is synthetic routing/build evidence, not translation-quality or production-capacity proof.
- Added browser coverage for one visible analytics disclosure and no horizontal overflow at the reported 1,787 × 406 desktop size and 320 × 640 phone size. The all-locale directory/category browser test now checks disclosure count and 320 px overflow for every route.
- The full local `npm test` run passed 95 of 96 tests. The MCP HTTP test's `127.0.0.1` listener/fetch is blocked in this sandbox; hosted CI must verify that transport.
- Local Playwright did not reach the app: Wrangler reported ready, but requests to its local port timed out. The new 122-locale and screenshot-size checks need the hosted browser job.
- A live production UI run has not started because TinyFish reports a wallet balance of -$2.63. Production state and mobile rendering therefore remain unverified in this turn.

## 2026-12-22 — expand the 86-language target

- Adopted the public 2026 CLDR/UN total-speaker estimate as the explicit ranking method. All 86 ranked entries map to registered routes; the prior URLs remain, producing 122 locale routes and 119 base language subtags.
- Added 36 machine-draft locale packs to each of six published games: 216 packs total. Added machine-draft directory and category UI packs for all 120 non-English/non-Vietnamese locale routes; `npm run i18n:status` reports 122/122 site packs and game packs.
- Added route and pack tests for the 86 ranked targets, BCP 47 tags, schemas, no exact English fallback strings, writing systems and word-pair counts. Fixed React hydration differences by pinning number systems for Sindhi, Bhojpuri, Assamese and Haryanvi.
- `npm run verify` passed after merging current main: Astro check, the full unit suite, an 867-page build, 866 canonical URLs across 122 locales, route/SEO checks and a Wrangler dry run (1,463.74 KiB upload).
- `npm run test:e2e` passed all 38 Playwright tests in installed Chrome. The suite checked all 122 locales for Vietnamese Daily Word Guess and the other five games at 320 px with fullscreen entry/exit, plus responsive layouts at 320, 375, 768 and 1440 px, phone touch, sharing, privacy and RTL.
- `npm run test:scale` passed for 506 games × 122 locales: 67,345 HTML files, 67,344 canonical URLs and 519 shared OG images in 293.4 seconds after incorporating the latest share-feature changes from `main`. This is synthetic scale evidence, not translation or production capacity proof.
- PR #38 merged as `88e0469` and the main verify/deploy workflow passed. Direct production readback checked the 122-locale sitemap index and all 732 game routes; each returned HTML 200 with the expected `lang`, `dir`, canonical URL and title.
- All machine-draft translations still need native tester review. Wu, Xiang, Min Nan, Hakka and Gan use written Chinese approximations; Arabic and other low-resource varieties need dialect review. Vietnamese Daily Word Guess still uses a Vietnamese answer bank in every UI locale. Five unassisted real-phone plays per game remain open.

- Read the attached distribution strategy brief before inspecting the repository.
- Read the second pasted distribution/backend brief; it repeats the five-channel plan and adds the four-level multiplayer backend model.
- Read the third growth brief; folded its four organic growth engines into the existing strategy and rechecked portal/search claims.
- Confirmed the repo currently has 500 scored ideas, zero published games, and eight inherited utility tools. The 500 count is not a built game catalog.
- Confirmed the strategy docs describe a platform adapter, but `src/lib/game/platform.ts` does not exist yet.
- Preserved the existing uncommitted edits in `scripts/verify.mjs` and `src/layouts/Site.astro`.
- Implemented the four-call platform adapter, made the scaffold use its lifecycle hooks, and added adapter tests.
- Added a five-group distribution plan with current official platform gates and explicit unknowns. Removed unsupported player-loss, NAT, and Cloudflare quota figures from strategy docs.
- Updated backend guidance: same-device and URL-state play remain the default; public-relay WebRTC is not self-hosted-backend-free; Durable Object hibernation resets in-memory state, so room recovery needs explicit persistence or reconstruction.
- Verified current public documentation for CrazyGames and Poki; corrected the CrazyGames basic/mobile size limits and removed the unsupported fixed Poki retention threshold. Reframed AI Overview effects and organic growth timelines as hypotheses.
- Checked Cloudflare Durable Objects and Trystero docs; updated the architecture notes to distinguish external signaling, hibernation and persistent room state, and to avoid universal cost claims.
- Reworked the catalog to use twelve game categories and EN/VI game-facing copy. Legacy utility manifests are excluded from the catalog and MCP; their source remains after auto-review rejected an irreversible deletion.
- Changed `published: true` to require complete site packs and game copy for all 86 target locale entries. The user authorized machine-generated copy to publish with `translationStatus: 'machine-draft'` for later tester review.
- The scaffold creates locale stubs for all 86 targets. It does not fill the stubs with translations; only English and Vietnamese site packs exist today. Both site packs are marked `machine-draft`; `i18n:status` reports 0 games and 2/86 site packs.
- Added per-game route ceilings of 500 KB initial JavaScript and 3 MB initial transfer.
- Verified Cloudflare's current Static Assets limits: 20,000 files per Worker version on Free and 100,000 on Paid. A synthetic 500-game × 86-locale run produced 46,871 HTML files and 513 shared OG images.
- Read the available installed MCP SDK source after Context7 returned a quota error; the zero-tool MCP response is covered by both local transports and Worker tests.
- Final verification passed after the 86-locale publication gate: `npm run verify` (14 unit tests, static build, route/SEO checks, Wrangler dry run) and `npm run test:e2e` (9 browser tests).
- Final `npm run test:scale` passed for 500 synthetic games × 86 locale targets: 46,871 canonical URLs, 46,871 HTML files, and 513 shared OG PNGs in 256.3 seconds. These are synthetic labels, not reviewed translations.
- Re-ran the 500 × 86 scale fixture after adding site-pack translation status: 46,870 canonical URLs, 46,871 HTML files, and 513 OG PNGs in 244 seconds.

## Current task

- G107 Dots and Boxes is a same-phone, pass-and-play game with a pure, tested rules engine. The browser and MCP tool use the same move rules.
- The game has a distinct Paper Arcade `DESIGN.md`, icon-led score/action UI, native full-screen mode, Escape exit and a CSS viewport fallback. The scaffold includes the shared full-screen hook and a per-game design template; the verifier rejects a published game without both.
- The game has explicit machine-draft copy in all 86 locale files, including the full-screen label. Full site UI packs remain EN/VI; the other locales get a small localized game index. Native language review is still pending.
- The landing privacy notice now appears once and stays centered. Captured and inspected desktop landing and 320 px game screenshots; the game board fits without horizontal overflow, and the rendered state matched one move.
- Captured and inspected the 1771 px landing view and the full-screen game view; full screen enlarges the grid without changing game state.
- Local Astro check/build plus pack and route verification passed with the installed Node 22 CLI wrapper. This machine's Node 24 binary cannot load the signed macOS Rollup binding; the supported Node 24 CI run remains the authoritative check.
- `npm test` passed all 20 tests under Node 24. `npm run test:e2e` passed all 11 browser tests under Node 24 with the installed Chrome browser. `scripts/verify.mjs` passed for 174 canonical URLs across all 86 locales.
- `npm run i18n:status` reports 1 game with 86/86 complete game locale packs and 2/86 full site UI packs.
- The Wrangler deployment dry-run passed: 573 files read, 1,427.26 KiB upload, 244.44 KiB gzip.
- PR #8 merged as `53d577a`. The clean Node 24 main workflow passed verify, E2E, deploy and production smoke tests.
- The synthetic scale workflow found duplicate descriptions on paginated category pages. The route builder now appends the localized page suffix. The rerun passed: 501 games including the real game, 46,956 canonical URLs, 46,957 HTML pages and 514 shared OG images in 192.2 seconds.
- Direct live readback confirmed `/webgames` returns 200 with exactly one landing privacy notice, and the English and Arabic game routes return 200 with full-screen controls. The local checkout is synced to merged `main`.

## Remaining

- Five unassisted real-phone playtests and native review of the 86 machine drafts remain open. Do not report either as complete from browser automation.
- The other first-wave games, portal exporter, vendor SDK adapters and external submissions are not implemented. Production status should be checked after the merge workflow.
- Legacy utility source and dependencies remain in the checkout. Their routes and MCP tools stay excluded; physical cleanup remains blocked by the earlier approval review.

## 2026-12-21 — G216 release and continuation

- Added G216 Mental Math Sprint with an original Pulse Club design, 86 machine-draft locale packs, seeded rules, a privacy-safe MCP tool, keyboard play, and full-screen support.
- Adjusted the phone layout after screenshot review: the Start button is visible at 320 × 640. Keyboard focus now survives answer changes and round restarts; correct and wrong answers use check/cross icons as well as color.
- PR #12 merged as `19ad8cf`. Main verification, browser tests, deploy, and production smoke test all passed.
- Local checks passed: `npm run verify`, 13 Playwright tests, and a 502-game × 86-locale scale run (47,043 HTML files and 47,042 canonical URLs).
- Production readback passed for all 174 directory/game routes, MCP `tools/list`, seeded question, explicit answer check, examples resource, and a full browser round at 320 × 640. The Start action was visible at 574.875 px.
- Next planned pilot: G482 custom word-group challenge by link. It tests the zero-backend async URL-state path from the strategy.
- PR #13 merged as `0172be1`. Main CI, deploy, and smoke test passed. Production readback passed for all 260 directory/game routes, MCP tools/list and examples, and a live synthetic puzzle creation/solve round; the answer remained out of active DOM state and network requests.
- Remaining across the project: native review of machine-draft translations, five unassisted phone playtests per pilot, three Phase 1 pilots (G151, G093, G479), and portal-specific exports/submissions.

## G482 — custom word-group link challenge

- Started `word-group-maker` from synced `main` to test the strategy's 0-backend async URL-state path. The creator supplies all words; there is no built-in word list or user database.
- Added a versioned, compressed URL-state codec with 8 KB uncompressed and 12,000-character fragment limits. Codec tests cover Unicode, malformed versions/base64/JSON, oversize input, and decompression bounds.
- Added seeded 4 × 4 grouping rules and tests for deterministic shuffle, correct groups, mistakes, win/loss, selection, and invalid author input.
- Wrote the English and Vietnamese copy and the distinct Puzzle Post design. Two workers completed the other 84 machine-draft locale packs in separate file ranges; the 86-pack test confirms exact UI-key coverage and no English name/summary fallbacks.
- Context7 quota was exhausted for `fflate`; inspected the pinned 0.8.4 package README and type declarations locally and verified the bounded decode API in Node 24.
- Implemented the creator form and solver, compressed fragment sharing, a clear answer-in-link disclosure, and MCP validation/guess checks. The active solver text state omits hidden group answers; terminal states reveal them.
- `npm run verify` passes with 37 unit/MCP tests, 350 canonical URLs across 86 locales and a 1,437.24 KiB Wrangler dry run. `npm run test:e2e` passes 15 tests, including share-link open in a fresh page, no answer in active DOM/state, clipboard fallback, 320 × 640 first input, full-screen and all 86 game routes.
- `npm run format` completed; unrelated formatting-only changes were restored. The final `npm run test:scale` passed with 500 synthetic games plus three real games: 47,128 canonical URLs, 47,129 HTML files and 516 shared OG images in 160.3 seconds.
- Inspected Puzzle Post screenshots at 320 × 640 for the maker, mixed board, selected tile, full-screen board and solved result. The full-screen 4 × 4 board and check button fit the viewport; no page errors were recorded.
- The `develop-web-game` Playwright client captured the seeded solver state; the state output showed one selected visible word and no errors. A temporary loader pointed the skill client to the project Playwright package and installed Chrome because the managed browser cache was incomplete.
- G482 production checks passed: all 260 routes, MCP validation/check/examples, first input at 320 × 640, and a live answer-safe shared-puzzle round.
- Next planned pilot: G151 pass-and-play hidden-word party game; keep role/card DOM private behind the handoff screen. Native word-pair review remains pending.
- Remaining: native translation review and five unassisted phone playtests per pilot, plus G151, G093, G479, portal exporter, and provider submissions.

## G151 — Secret Word Party release candidate

- Added G151 as a same-phone, 3–8 player hidden-word party game. It uses seeded pure rules, an explicit player-at-a-time privacy screen, a final reveal, no accounts, no game backend, and no URL or storage state.
- Added the distinct Lantern Room design and responsive full-screen UI. The pass screen now uses a closed-eye icon, current player number and one reveal action; private cards unmount on handoff and when the page is backgrounded.
- Added 86 locale packs, all marked machine-draft. A structural sweep found and corrected malformed or English fallback control labels in Finnish, German, Bengali, Malayalam, Kazakh, Estonian, Hungarian and Odia; removed unused split handoff fragments from all packs. Native review remains open.
- Added an MCP tool that prepares a bounded deal without assignments and reveals only a requested player card; both local transports and the public Worker test cover it.
- Updated the catalog, route, MCP, strategy and distribution docs for the fourth game. Browser coverage now checks the 3-player lower boundary, private handoff state, background hiding, final reveal, full-screen Escape, all 86 locale routes and 320/375/768/1440 px layouts.
- Hosted browser runs found the setup action at 805 px, then 726 px, on a 320 × 640 screen. Removed mobile setup centering and tightened spacing; the final run passed with the action inside the viewport.
- `npm test` passed all 41 tests. `tsc --noEmit --ignoreDeprecations 6.0` passed. `npm run i18n:status` reports four games with 86/86 packs each.
- Hosted verify passed with 438 canonical URLs across 86 locales, a 1,442.19 KiB Wrangler dry run and 17 browser tests. The hosted scale run passed with 500 synthetic games plus four real games: 47,214 canonical URLs, 47,215 HTML pages and 517 shared OG images in 271 seconds.
- Local Astro check/build and Playwright cannot run in this checkout: the installed Node 24 app runtime cannot load the local macOS Rolldown binding; the default Node 22 runtime is below Astro's supported version. Hosted CI provided the build and browser evidence.
- Real-phone playtests and native review of all machine drafts are still pending. G093, G479, portal exports and provider submissions remain after this release.

## G151 production readback

- PR #14 merged as `641a8b6`. Main verification, deploy and smoke checks passed.
- Live readback passed for the sitemap index, all 86 locale sitemaps and all 86 Secret Word Party routes.
- Live MCP listed four tools and passed synthetic G151 prepare, explicit player-card reveal and examples resource checks.

## G479 — Hex Path Blocker spec

- Player: one person on a phone; searches for a fast hex path puzzle and repeats a round when the runner escapes.
- Generic name/search term: Hex Path Blocker / hex path puzzle. No cat character, copied art or borrowed trade dress.
- Board: radius-3 axial hex grid (37 cells), giving each of seven cells across a 44 px touch target on a 320 px phone. Tap one open cell to block it; a deterministic, seeded shortest-path runner takes one step toward any open boundary cell.
- Win: every route to the boundary is closed. Loss: the runner reaches a boundary. No timer, account, network, storage or player data.
- Release tests: fixed-seed replay, legal neighbor movement, trapped and escape outcomes, input bounds, all 86 route packs, one complete browser round, full-screen/Escape, keyboard action and 320/375/768/1440 px overflow checks.
- G093 remains deferred pending data provenance. The main Vietnamese dictionary candidate is GPL-3 and aggregates several sources; the separate MIT `@vntk/dictionary` package does not document the underlying word-data provenance. Do not ship either as a word bank until exact dataset rights are clear.

## G479 — Hex Path Blocker implementation

- Implemented a 37-cell radius-3 hex board with 44 px cell targets, a seeded shortest-path runner, one-block-per-tap play, and trapped/escaped outcomes. The runner never takes a longer path while a shorter route remains open.
- Added the distinct Beacon Trace design, immediate playable board, full-screen/Escape control, reduced-motion rules and no backend, account, storage, timer or third-party game request.
- Added machine-draft packs for all 86 locales. A structural check confirms matching keys, no missing strings, no English fallback on the main action/result labels and no leaked batch delimiters. Native review remains open.
- Added MCP start/simulate support with bounds, an example and both local/public transport tests. Browser coverage checks 44 px cells, keyboard activation, a complete round, fullscreen, no game-state requests, all locale routes and mobile overflow.
- `npm test` passes 47 tests. `tsc --noEmit --ignoreDeprecations 6.0` and locale coverage pass; all five games have 86/86 packs.
- G093 stays deferred until the exact Vietnamese word data and extraction rights are clear. Public candidates include GPL-3 data with multiple sources and an MIT package without documented data provenance.
- Local Astro/browser runs remain blocked by this machine's macOS Rolldown binding. Hosted PR verification and the 500 × 86 scale workflow remain to run.

## G479 implementation status

- Added the seeded pathfinding rules and Beacon Trace UI. The 37-cell radius-3 board is playable immediately; cells keep 44 px targets at 320 px. A shortest-path runner moves after each tap; blocking all routes wins, reaching the boundary loses.
- Added fullscreen/Escape, reduced-motion support, a new-round action, a privacy-safe rules MCP tool and a distinct generic name. No cat art, external game assets, account, backend, storage or game-state network request is used.
- Added complete machine-draft content for all 86 locales. Corrected malformed batch delimiters, stale English names and several control labels; the locale test now rejects incomplete packs, English action fallbacks and leftover delimiters. Native review is still pending.
- `npm test` passes all 47 tests. The TypeScript check and `npm run i18n:status` pass; all five games have 86/86 packs.
- G479 is ready for hosted build/browser verification. Local Astro and Playwright remain blocked by the Mac Rolldown binding.

## Footer locale navigation

- Removed the header language dropdown and game-page language select. Both directory and game pages now render direct links to every available locale in the footer, using the matching page path and `hreflang` attributes.
- Added a shared server-rendered footer language nav and regression coverage that checks all 86 links and same-route switching. The static site header has no locale control.
- Hosted build, responsive browser, route and production readback checks remain pending for this change.

## G093 — Vietnamese Daily Word Guess

- Added the Cedar Grid design, Vietnamese six-grapheme rules, duplicate-letter scoring, fixed UTC daily order, local current-day save, full-screen/Escape and an explicit source/license link. The first action stays visible at 320 × 640; Vietnamese input and tiles stay left-to-right on RTL routes.
- Added the GPL-2.0 word bank from `duyet/vietnamese-wordlist`, pinned to `688b0953c8cdb21ee090ce80b83cefdb052fe2cd`: 87 answer candidates and 332 accepted guesses. The pool is not frequency-ranked and repeats after 87 days. A native reviewer must reject unfair or uncommon candidates before retention is evaluated.
- Added 86 complete machine-draft locale packs. All tester review remains open.
- Added stateless MCP start/guess/solve behavior. Active answers are omitted from the result; terminal rounds and explicit `solve` reveal them. The public answer bank is client data, so this is a casual puzzle rather than an anti-cheat boundary.
- Added source/license entries to `/notices.txt`, updated strategy, registry and MCP docs, and added rule, locale, MCP, route, storage, fullscreen, RTL and overflow coverage.
- Added `docs/PLAYTEST_PROTOCOL.md` and a per-answer review queue. Marking a candidate rejected and rebuilding removes it from the daily answer pool.
- Local Node 24 checks passed: `npm run check`, `npm test` (57 tests), `npm run build` (614 canonical URLs across 86 locales) and `npm run test:e2e` (26 browser tests). Captured and inspected 320 × 640 normal and full-screen screenshots for all six release-candidate games; no horizontal overflow or browser errors were recorded.
- The 86-locale mobile/fullscreen browser pass exposed a React hydration mismatch between locale-formatted dates from static HTML and browser ICU data. G093 now uses a stable UTC ISO date and hides it until hydration; a simulated future-day pass covers all 86 locales and fullscreen entry/exit without mismatched markup.
- PR #19 merged as `d2649f5`. Hosted verification and deploy smoke passed. Production readback passed for all 516 game routes (six games × 86 locales); public MCP listed all six tools, passed their rules checks, hid the active daily answer and returned it only for explicit `solve`. Native word-list review, native translation review and unassisted phone playtests remain open.
- `npm run test:scale` passed with 500 synthetic games plus six real pilots across 86 locales: 47,472 canonical URLs, 47,473 HTML pages and 519 shared OG images in 176.4 seconds.
- PR #20 merged the production readback record as `dffdc24`; the registry now records all six deployed game routes and MCP rules as read back.
- PR #23 merged as `3297803`. Hosted verification, all-locale browser checks and deploy smoke passed; production readback remained 516/516 game routes and all six MCP tools.
- PR #24 merged as `e6ab636`. Hosted verification and deployment passed; post-merge production readback again passed all 516 routes and the future-date fullscreen browser check.
- Cross-game locale QA found Node/Chrome numeral differences in `ps`, `ne` and `my`, plus fullscreen-button shrink in Secret Word and Hex. Added stable native-digit formatting and fixed flex sizing; all five games now pass 86-locale 320 px fullscreen/escape checks.
- PR #26 merged as `9b2f85a`. Main verification and deployment passed; production readback passed all 516 game routes and all six MCP tools.
- PR #27 merged as `e165784`. Main verification and deployment passed; production readback confirmed all 516 routes, all six MCP tools, and no Cloudflare beacon. It also found the Worker CSP blocked core Google Analytics collection requests.
- PR #28 merged as `54f77c6`. Main verification and deployment passed. Production readback passed all 516 routes and six MCP tools; 36 game/locale routes passed 320 × 640 full-screen, Escape, target-size and overflow checks. G093 passed a simulated future-date check. No unexpected browser errors appeared; the Cloudflare beacon stayed absent, and four optional Ads endpoint requests remained blocked by CSP.
- Closed stale PR #17 as a duplicate of merged PR #16. Production browser check at 1787 × 406 found one analytics disclosure and no horizontal overflow. Added all-six-game fullscreen/escape checks at 320, 375, 768 and 1440 px plus mobile touch actions for all six games; local Playwright now passes 33 tests.
- Corrected the English/Vietnamese footer badge to say “language options” for the 86 locale links; the UI does not claim 86 distinct languages while the top-speaker coverage decision is open.

## 2026-12-23 — 500-game quality strategy

- Made 500 distinct published games the explicit portfolio target and separated the live game count from the 500 scored idea records. Current source manifests publish ten games.
- Set portfolio gates at 10, 25, 100, 250 and 500 games. Each new game keeps a distinct player need and loop, original `DESIGN.md`, full-screen flow, visual-first controls, complete locale routes, MCP rules and route/UX tests.
- Confirmed all ten current games have machine-draft packs in all 122 registered locale routes, covering the ranked 86 language targets. The 122 footer anchors, same-page routes, per-page canonical and `hreflang` checks remain in place.
- Used `gh` to inspect RunLumi/web_games: main commit `2e0e715` passed verify, all three browser shards, deployment and production readback of all 2,074 canonical pages, including 122 footer language links on every page (run 51372580013).
- Expanded the manual playtest protocol with per-game route, viewport, fullscreen, touch, keyboard, RTL, reduced-motion, privacy and visual checks.
- Local `npm` is absent, so verification ran through GitHub Actions. Manual workflow run 51396332377 passed `npm run verify`, all three browser shards and the 500-game scale fixture with 510 games × 122 locale targets: 67,833 HTML files, 67,832 canonical URLs and 523 shared OG images in 604.6 seconds. The run on the preceding commit exposed a brittle Reversi assertion comparing gzip bytes with different timestamps; the test now validates decoded move state. Its other failed shard hit a transient `onnxruntime-node` download timeout; both issues were cleared by the fresh green run.
- Native review of the 122 locale packs and five unassisted phone sessions per game are still open. The portfolio is 10/500, not complete.
- 24 December: merged main into this change. The catalog had grown to eighteen games, so the current counts in the docs say eighteen (18/500). The entries above and the scale run describe the ten games of 23 December.
