# Game registry

A planning inventory of published games and the 500 scored ideas in [idea_registry.csv](idea_registry.csv). This document creates no routes. The manifests in `src/apps/*/meta.ts` remain the source of truth for what is published.

## Snapshot

| Measure                                                      | Count |
| ------------------------------------------------------------ | ----: |
| Games enabled for static builds                              |    21 |
| Legacy utility source folders excluded from the game catalog |     8 |
| Scored ideas                                                 |   500 |
| Tier S ideas                                                 |    72 |
| Tier A ideas                                                 |   174 |
| Tier B ideas                                                 |   196 |
| Tier C ideas                                                 |    58 |
| Ideas needing no backend (static or state in the link)       |   494 |
| Ideas with an optional room server                           |     6 |
| Ideas still in the queue                                     |   472 |
| Ideas merged into another published game                     |     7 |

## How to read and maintain the registry

- **The CSV is the idea source.** Keep `ID` stable (`G001`–`G500`). Add new ideas with new IDs. `Rank` is a sort order and may change.
- **Scores are planning estimates.** `Total_Score_100` weights search intent 25%, low competition 20%, retention 20%, organic sharing 15%, build simplicity 10% and zero maintenance 10%, each scored 1–5. Nobody has measured them. Tiers: S ≥ 90 (build first), A 85–89, B 78–84, C < 78. `Est_Build_Days` excludes localization and review.
- **Names are references, not product names.** Many titles cite well-known games, some of them trademarks (Wordle, Connections, Boggle, Codenames, Heads Up!, Scattergories, Wavelength, Battleship, Rush Hour, Mastermind, Spyfall, Kahoot and others). Ship under a descriptive name that targets the generic search term, with original art and presentation. Record the chosen name here when work starts.
- **Chance games ship without stakes.** Bầu cua, Xóc đĩa, Lô tô and similar ideas are entertainment only: no wagering, currency or payouts. Check portal policies on gambling themes.
- **Local ideas need local sources.** Vietnamese word, proverb, province and licence-plate games need licensed or original word lists and fact-checked data. Record the source and licence beside the game.
- **Status values:** _Idea_ (nothing built), _Pilot_ (selected for [the first wave](ROADMAP.md#phase-1--first-wave-one-game-per-growth-engine)), _Draft_ (a manifest exists, unpublished), _Published_ (`published: true`, all 122 registered locale routes have complete copy and `translationStatus` is recorded), _Retired_ (redirected). Published means included in static builds; it does not prove a production deploy or real-phone playtests. Machine-draft translations remain marked for tester review.

## Ideas by category and tier

Planned production category slugs are in [the architecture](ARCHITECTURE.md#2-game-taxonomy).

| Category                       |   S |   A |   B |   C | Total |
| ------------------------------ | --: | --: | --: | --: | ----: |
| Logic & Grid Puzzles           |   1 |   1 |  20 |  39 |    61 |
| 2-Player Same-Screen           |  10 |  15 |  18 |   2 |    45 |
| Skill Benchmarks & Micro-Tests |  11 |  26 |   8 |   0 |    45 |
| Word, Language & Trivia        |   8 |  21 |  16 |   0 |    45 |
| Party & Pass-and-Play          |  13 |  18 |  13 |   1 |    45 |
| 1-Tap Casual & Arcade          |   4 |  16 |  22 |   3 |    45 |
| Daily Niche Puzzles            |   4 |  13 |  28 |   0 |    45 |
| Classic Card & Tile Solitaire  |   1 |  12 |  23 |   9 |    45 |
| Micro-Incremental & Simulators |   4 |  18 |  12 |   0 |    34 |
| Sorting, Cozy & Low-Stress     |   5 |  14 |  16 |   0 |    35 |
| Board & Tabletop vs AI         |   2 |  11 |  18 |   4 |    35 |
| Async URL Challenges & Niche   |   9 |   9 |   2 |   0 |    20 |

## Ideas by growth engine and localization

| Growth engine       | Ideas |
| ------------------- | ----: |
| Evergreen SEO       |   185 |
| HTML5 Portal        |   115 |
| Zero-Install Social |    90 |
| Tool-Game Hybrid    |    54 |
| Niche Daily Habit   |    45 |
| Async URL Viral     |    11 |

| Localization potential | Ideas |
| ---------------------- | ----: |
| Very High (Zero-Text)  |   271 |
| High (Minimal UI)      |   117 |
| Medium (Word/Culture)  |    99 |
| Low (Local VN)         |    12 |
| Low (US Focus)         |     1 |

## Published games

The 23 December main deployment after PR #63 passed production readback for all 2,074 canonical pages across 122 locales, including the ten game routes of that time ([run 51372580013](https://github.com/RunLumi/web_games/actions/runs/51372580013)).

| Registry ID | Generic name                                                                                                                                                                                            | Manifest                                                                       | Design                                                          | Locales | Copy status                                    | Content source                                                                                                                                                                                                                                                                                           | Production deploy                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------- | ------: | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| G107        | Dots and boxes, against the computer, on one phone or by link                                                                                                                                           | [dots-and-boxes](../src/apps/dots-and-boxes/meta.ts)                           | [Paper Arcade](../src/apps/dots-and-boxes/DESIGN.md)            |     122 | Machine-draft; tester review pending           | Original rules in [rules.ts](../src/apps/dots-and-boxes/rules.ts) and computer in [computer.ts](../src/apps/dots-and-boxes/computer.ts); no external content                                                                                                                                             | Deployed; 122 locale routes read back; MCP rules previously verified       |
| G216        | 60-second mental math sprint                                                                                                                                                                            | [mental-math-sprint](../src/apps/mental-math-sprint/meta.ts)                   | [Pulse Club](../src/apps/mental-math-sprint/DESIGN.md)          |     122 | Machine-draft; tester review pending           | Seeded arithmetic in [rules.ts](../src/apps/mental-math-sprint/rules.ts); no external question bank                                                                                                                                                                                                      | Deployed; 122 locale routes read back; MCP rules previously verified       |
| G482        | Word grouping game, with a daily puzzle in ten locales, ready puzzles and a puzzle maker                                                                                                                | [word-group-maker](../src/apps/word-group-maker/meta.ts)                       | [Puzzle Post](../src/apps/word-group-maker/DESIGN.md)           |     122 | Machine-draft; tester review pending           | Ready puzzles from project-written machine-draft word packs (eight everyday groups per locale; finished puzzles with decoys in en, es, pt, de and tr; 30 more per language for the daily puzzle in en, de, es, pt, fr, it, tr and nl); creator-authored words and answers in the URL fragment; no server | Deployed; 122 locale routes read back; MCP rules previously verified       |
| G151        | Imposter word game (Ai là gián điệp, 谁是卧底), same-phone hidden-word game                                                                                                                             | [secret-word-party](../src/apps/secret-word-party/meta.ts)                     | [Lantern Room](../src/apps/secret-word-party/DESIGN.md)         |     122 | Machine-draft; tester review pending           | 3 to 12 players; the imposter gets a similar word, a hint or no word; 24 word pairs in 47 locales and four in the other 75; no pair returns until all are played; seeded client-side deal; no account or server                                                                                          | Deployed; 122 locale routes read back; MCP rules previously verified       |
| G479        | Trap the cat, one-player hexagon puzzle                                                                                                                                                                 | [hex-path-blocker](../src/apps/hex-path-blocker/meta.ts)                       | [Beacon Trace](../src/apps/hex-path-blocker/DESIGN.md)          |     122 | Machine-draft; tester review pending           | Original seeded pathfinding rules; no external board or word data                                                                                                                                                                                                                                        | Deployed; 122 locale routes read back; MCP rules previously verified       |
| G093        | Vietnamese daily word guess, six Vietnamese letters                                                                                                                                                     | [vietnamese-daily-word-guess](../src/apps/vietnamese-daily-word-guess/meta.ts) | [Cedar Grid](../src/apps/vietnamese-daily-word-guess/DESIGN.md) |     122 | Machine-draft; native word-list review pending | GPL-2.0 source pinned in `content/SOURCES.md`; 87 daily answer candidates                                                                                                                                                                                                                                | Deployed; 122 locale routes read back; Vietnamese word-list review pending |
| G106        | Gomoku (five in a row, cờ caro): computer, one phone or link                                                                                                                                            | [gomoku](../src/apps/gomoku/meta.ts)                                           | [Jade Court](../src/apps/gomoku/DESIGN.md)                      |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/gomoku/rules.ts) and [computer.ts](../src/apps/gomoku/computer.ts); no external content                                                                                                                                                   | Deployed; 122 locale routes                                                |
| G109        | Ultimate tic-tac-toe (super tic-tac-toe, nine boards): computer, one phone or link                                                                                                                      | [ultimate-tic-tac-toe](../src/apps/ultimate-tic-tac-toe/meta.ts)               | [Nine Courtyards](../src/apps/ultimate-tic-tac-toe/DESIGN.md)   |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/ultimate-tic-tac-toe/rules.ts) and [computer.ts](../src/apps/ultimate-tic-tac-toe/computer.ts); no external content                                                                                                                       | Deployed; 122 locale routes                                                |
| G108, G316  | Four in a row (drop discs, 7 × 6 or 9 × 7): computer, one phone or link                                                                                                                                 | [four-in-a-row](../src/apps/four-in-a-row/meta.ts)                             | [Biscuit Tray](../src/apps/four-in-a-row/DESIGN.md)             |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/four-in-a-row/rules.ts) and [computer.ts](../src/apps/four-in-a-row/computer.ts); no external content; brand names are kept out by a test                                                                                                 | Deployed; 122 locale routes                                                |
| G111, G317  | Reversi (8 × 8 or 6 × 6): computer, one phone or link                                                                                                                                                   | [reversi](../src/apps/reversi/meta.ts)                                         | [Night and Day](../src/apps/reversi/DESIGN.md)                  |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/reversi/rules.ts) and [computer.ts](../src/apps/reversi/computer.ts); no external content; the brand name is kept out by a test                                                                                                           | Deployed; 122 locale routes                                                |
| G112, G318  | Mancala (six pits a side, four stones; capture or avalanche): computer, one phone or link                                                                                                               | [mancala](../src/apps/mancala/meta.ts)                                         | [Moss Garden](../src/apps/mancala/DESIGN.md)                    |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/mancala/rules.ts) and [computer.ts](../src/apps/mancala/computer.ts); no external content                                                                                                                                                 | Deployed; 122 locale routes                                                |
| G110, G296  | Checkers (American, international 10 × 10, Brazilian, Russian, Spanish or Turkish rules): computer, one phone or link                                                                                   | [checkers](../src/apps/checkers/meta.ts)                                       | [Picnic Cloth](../src/apps/checkers/DESIGN.md)                  |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/checkers/rules.ts) and [computer.ts](../src/apps/checkers/computer.ts); no external content                                                                                                                                               | Deployed; 122 locale routes                                                |
| G115, G319  | Nine men's morris (9 pieces with or without flying, 6 pieces, or 12 with diagonals): computer, one phone or link                                                                                        | [nine-mens-morris](../src/apps/nine-mens-morris/meta.ts)                       | [Mill Yard](../src/apps/nine-mens-morris/DESIGN.md)             |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/nine-mens-morris/rules.ts) and [computer.ts](../src/apps/nine-mens-morris/computer.ts); no external content                                                                                                                               | Deployed; 122 locale routes                                                |
| G137, G302  | Sea battle (5 ships, 10 ships that never touch, salvo, or a small sea): computer, or two on one phone; challenge link                                                                                   | [sea-battle](../src/apps/sea-battle/meta.ts)                                   | [Squared Paper](../src/apps/sea-battle/DESIGN.md)               |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/sea-battle/rules.ts) and [computer.ts](../src/apps/sea-battle/computer.ts); no external content                                                                                                                                           | Deployed; 122 locale routes                                                |
| G219        | Schulte table (3 × 3 to 7 × 7; counting up, down, or red and black): against the clock, your best run or a friend's run on the same table                                                               | [schulte-table](../src/apps/schulte-table/meta.ts)                             | [Light Box](../src/apps/schulte-table/DESIGN.md)                |     122 | Machine-draft; tester review pending           | Original rules in [rules.ts](../src/apps/schulte-table/rules.ts); no external content                                                                                                                                                                                                                    | Deployed; 122 locale routes                                                |
| G294        | Backgammon (classic, long nardy, plakoto, or three checkers): computer, or two on one phone; challenge link with the same dice                                                                          | [backgammon](../src/apps/backgammon/meta.ts)                                   | [Evening Inlay](../src/apps/backgammon/DESIGN.md)               |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/backgammon/rules.ts) and [computer.ts](../src/apps/backgammon/computer.ts); no external content                                                                                                                                           | Deployed; 122 locale routes                                                |
| G021        | Sea battle solitaire, or Bimaru (6 × 6, 8 × 8 or 10 × 10, three levels): daily puzzle, hints with reasons, challenge link with a time to beat                                                           | [sea-battle-solitaire](../src/apps/sea-battle-solitaire/meta.ts)               | [Lantern Harbour](../src/apps/sea-battle-solitaire/DESIGN.md)   |     122 | Machine-draft; tester review pending           | Original rules, puzzle maker and solver in [rules.ts](../src/apps/sea-battle-solitaire/rules.ts) and [solver.ts](../src/apps/sea-battle-solitaire/solver.ts); no external content                                                                                                                        | Deployed; 122 locale routes                                                |
| G198        | Sequence memory (2 × 2, 3 × 3 or 4 × 4 lights; forwards or backwards): alone, or two on one phone adding a light in turns; challenge link with the same sequence                                        | [sequence-memory](../src/apps/sequence-memory/meta.ts)                         | [Stained Glass](../src/apps/sequence-memory/DESIGN.md)          |     122 | Machine-draft; tester review pending           | Original rules in [rules.ts](../src/apps/sequence-memory/rules.ts); no external content                                                                                                                                                                                                                  | Deployed; 122 locale routes                                                |
| G001, G484  | Minesweeper that never needs a guess (9 × 9, 9 × 16, 16 × 16 or 16 × 30, three levels): daily board, hints with reasons, a way back after a mine, challenge link with the same board and a time to beat | [minesweeper](../src/apps/minesweeper/meta.ts)                                 | [Leaf Fall](../src/apps/minesweeper/DESIGN.md)                  |     122 | Machine-draft; tester review pending           | Original rules, board maker and solver in [rules.ts](../src/apps/minesweeper/rules.ts) and [solver.ts](../src/apps/minesweeper/solver.ts); no external content                                                                                                                                           | Deployed; 122 locale routes                                                |
| G202        | Mobile aim trainer (30 targets; touch, mouse or keyboard; speed and accuracy)                                                                                                                           | [mobile-aim-trainer](../src/apps/mobile-aim-trainer/meta.ts)                   | [Neon Cartography](../src/apps/mobile-aim-trainer/DESIGN.md)    |     122 | Machine-draft; tester review pending           | Seeded target layouts and hit rules in [rules.ts](../src/apps/mobile-aim-trainer/rules.ts); no external content or backend                                                                                                                                                                               | Deployed; 122 locale routes                                                |
| G207        | Perfect circle drawing (five strokes; score from the best-fitting circle, closure and coverage)                                                                                                         | [perfect-circle](../src/apps/perfect-circle/meta.ts)                           | [Ink Observatory](../src/apps/perfect-circle/DESIGN.md)         |     122 | Machine-draft; tester review pending           | Original geometric scoring in [rules.ts](../src/apps/perfect-circle/rules.ts); local best only; no external content or backend                                                                                                                                                                           | Deployed; 122 locale routes                                                |
| G297        | Chinese checkers (10 marbles, a short game with 6, or long hops): two players against the computer, on one phone or by link; three, four or six around one phone with the computer in any free place    | [chinese-checkers](../src/apps/chinese-checkers/meta.ts)                       | [Violet Star](../src/apps/chinese-checkers/DESIGN.md)           |     122 | Machine-draft; tester review pending           | Original rules and computer opponent in [rules.ts](../src/apps/chinese-checkers/rules.ts) and [computer.ts](../src/apps/chinese-checkers/computer.ts); no external content                                                                                                                               | In source; deploys when merged                                             |
| G002        | Nonogram that never needs a guess (5 × 5, 10 × 10, 15 × 15 or 20 × 20): daily picture, hints with reasons, drag to fill, challenge link with the same puzzle and a time to beat                         | [nonogram](../src/apps/nonogram/meta.ts)                                       | [Tile Picture](../src/apps/nonogram/DESIGN.md)                  |     122 | Machine-draft; tester review pending           | Original pictures in [pictures.ts](../src/apps/nonogram/pictures.ts) and [small-pictures.ts](../src/apps/nonogram/small-pictures.ts), original solver in [solver.ts](../src/apps/nonogram/solver.ts); no external content                                                                                | In source; deploys when merged                                             |
| G008        | Hashi (bridges) that never needs a guess (7 × 7, 8 × 11 or 10 × 14; easy or hard): daily puzzle, hints with reasons, swipe or tap, challenge link with the same puzzle and a time to beat               | [hashi](../src/apps/hashi/meta.ts)                                             | [Pink Salt Lake](../src/apps/hashi/DESIGN.md)                   |     122 | Machine-draft; tester review pending           | Original generator in [rules.ts](../src/apps/hashi/rules.ts) and original solver in [solver.ts](../src/apps/hashi/solver.ts); no external content                                                                                                                                                        | In source; deploys when merged                                             |
| G004        | Kakuro (cross sums) that never needs a guess (6 × 6, 8 × 10 or 9 × 12; easy or hard): daily puzzle, notes, possible digits for each sum, hints with reasons, challenge link with a time to beat         | [kakuro](../src/apps/kakuro/meta.ts)                                           | [Taxi Rank](../src/apps/kakuro/DESIGN.md)                       |     122 | Machine-draft; tester review pending           | Original generator in [rules.ts](../src/apps/kakuro/rules.ts) and original solver in [solver.ts](../src/apps/kakuro/solver.ts); no external content                                                                                                                                                      | In source; deploys when merged                                             |

## Legacy utility source

These folders were copied from `web_apps`, where their routes remain live at `runlumi.app/webapps`. Their manifests lack `kind: 'game'`, so the game catalog excludes them. The source is retained locally for reversible migration work and does not create `/webgames` routes.

| Tool             | Manifest                                                 |
| ---------------- | -------------------------------------------------------- |
| Image compressor | [image-compressor](../src/apps/image-compressor/meta.ts) |
| JSON to CSV      | [json-to-csv](../src/apps/json-to-csv/meta.ts)           |
| Focus timer      | [focus-timer](../src/apps/focus-timer/meta.ts)           |
| Pour-over coffee | [pour-over-coffee](../src/apps/pour-over-coffee/meta.ts) |
| Subtitle shifter | [subtitle-shifter](../src/apps/subtitle-shifter/meta.ts) |
| CSS box shadow   | [css-box-shadow](../src/apps/css-box-shadow/meta.ts)     |
| Random teams     | [team-generator](../src/apps/team-generator/meta.ts)     |
| Running pace     | [running-pace](../src/apps/running-pace/meta.ts)         |

## Tier S ideas (build first)

All 72 ideas scoring 90 or more, in registry rank order. The full list of 500, with keywords and rationale, is in the CSV.

| Rank | ID   | Idea (reference name)                  | Category                       | Growth engine       | Backend       | Localization  | Score | Days | Status    |
| ---: | ---- | -------------------------------------- | ------------------------------ | ------------------- | ------------- | ------------- | ----: | ---- | --------- |
|    1 | G482 | Custom Connections Maker (URL)         | Async URL Challenges & Niche   | Async URL Viral     | State in link | Medium        |    96 | 1-2  | Published |
|    2 | G107 | Dots and Boxes (2 Player)              | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    96 | 1-2  | Published |
|    3 | G216 | Mental Math 60-Second Sprint           | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    93 | 1-2  | Published |
|    4 | G202 | Mobile Aim / Target Tap Trainer        | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    93 | 1-2  | Published |
|    5 | G331 | Nối Từ Tiếng Việt vs AI                | Word, Language & Trivia        | Evergreen SEO       | None          | Low (VN only) |    93 | 1-2  | Idea      |
|    6 | G335 | Quordle / Octordle Unlimited           | Word, Language & Trivia        | Evergreen SEO       | None          | Medium        |    93 | 1-2  | Idea      |
|    7 | G219 | Schulte Table Focus Grid               | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    93 | 1-2  | Published |
|    8 | G198 | Sequence Memory (Simon Says)           | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    93 | 1-2  | Published |
|    9 | G479 | Trap the Cat (Hex Surround)            | Logic & Grid Puzzles           | HTML5 Portal        | None          | Very High     |    93 | 1-2  | Published |
|   10 | G486 | Shared-Seed Boggle 3-Min Battle        | Async URL Challenges & Niche   | Async URL Viral     | State in link | Medium        |    93 | 2-3  | Idea      |
|   11 | G490 | Turn-by-Turn Chess via Link            | Async URL Challenges & Niche   | Async URL Viral     | State in link | Very High     |    93 | 2-3  | Idea      |
|   12 | G416 | Arrow Escape (Tap Away Arrows)         | Sorting, Cozy & Low-Stress     | HTML5 Portal        | None          | Very High     |    92 | 2-3  | Idea      |
|   13 | G420 | Hexa Sort Stack Merge                  | Sorting, Cozy & Low-Stress     | HTML5 Portal        | None          | Very High     |    92 | 2-3  | Idea      |
|   14 | G197 | Chimp Test (Working Memory)            | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    92 | 1-2  | Idea      |
|   15 | G203 | Color Vision Odd-One-Out               | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    92 | 1-2  | Idea      |
|   16 | G481 | Custom Wordle Maker (URL Link)         | Async URL Challenges & Niche   | Async URL Viral     | State in link | Medium        |    92 | 1-2  | Idea      |
|   17 | G152 | Imposter Word Game                     | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    92 | 1-2  | Idea      |
|   18 | G154 | Mini Werewolf / Ma Sói 1 Máy           | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    92 | 1-2  | Idea      |
|   19 | G205 | Mobile Thumb Typing Speed              | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Medium        |    92 | 1-2  | Idea      |
|   20 | G207 | Perfect Circle Drawing Game            | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    92 | 1-2  | Published |
|   21 | G166 | Scattergories Generator + Timer        | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    92 | 1-2  | Idea      |
|   22 | G151 | Undercover / Ai Là Gián Điệp           | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    92 | 1-2  | Published |
|   23 | G106 | Gomoku (Cờ Caro 2 Người)               | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    92 | 1-2  | Published |
|   24 | G426 | Loopover (2D Flat Rubik's)             | Sorting, Cozy & Low-Stress     | HTML5 Portal        | None          | Very High     |    92 | 1-2  | Idea      |
|   25 | G460 | 1-Minute Stock Market Sim              | Micro-Incremental & Simulators | HTML5 Portal        | None          | High          |    91 | 2-3  | Idea      |
|   26 | G394 | 2D Mini Golf Putting (1-Drag)          | 1-Tap Casual & Arcade          | HTML5 Portal        | None          | Very High     |    91 | 2-3  | Idea      |
|   27 | G395 | Basketball Arc Flick                   | 1-Tap Casual & Arcade          | HTML5 Portal        | None          | Very High     |    91 | 2-3  | Idea      |
|   28 | G328 | Boggle 4x4 Solo (3-Minute)             | Word, Language & Trivia        | Evergreen SEO       | None          | Medium        |    91 | 2-3  | Idea      |
|   29 | G333 | Letter Swap Waffle (6x6 Grid)          | Word, Language & Trivia        | Evergreen SEO       | None          | Medium        |    91 | 2-3  | Idea      |
|   30 | G210 | 10-Second Blind Time Test              | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    91 | 1-2  | Idea      |
|   31 | G168 | Chameleon (Tắc Kè Hoa 1 Máy)           | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    91 | 1-2  | Idea      |
|   32 | G177 | Fishbowl / Celebrity 3-Round           | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    91 | 1-2  | Idea      |
|   33 | G165 | Hot Potato Bomb Word (Quả Bom Từ)      | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    91 | 1-2  | Idea      |
|   34 | G134 | Split-Screen Math Speed Duel           | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    91 | 1-2  | Idea      |
|   35 | G129 | Split-Screen Reaction Duel             | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    91 | 1-2  | Idea      |
|   36 | G130 | Split-Screen Tug-of-War Tap            | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    91 | 1-2  | Idea      |
|   37 | G140 | Split-Screen Word Chain Duel           | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    91 | 1-2  | Idea      |
|   38 | G208 | Straight Line Drawing Score            | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    91 | 1-2  | Idea      |
|   39 | G175 | Trivia 4-Corner Buzzer                 | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    91 | 1-2  | Idea      |
|   40 | G090 | Đoán Biển Số Xe Việt Nam Daily         | Daily Niche Puzzles            | Niche Daily Habit   | None          | Low (VN only) |    91 | 1-2  | Idea      |
|   41 | G091 | Đoán Tỉnh Thành Việt Nam (Bản Đồ)      | Daily Niche Puzzles            | Niche Daily Habit   | None          | Low (VN only) |    91 | 1-2  | Idea      |
|   42 | G109 | Ultimate Tic-Tac-Toe                   | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    91 | 1-2  | Published |
|   43 | G093 | Wordle Tiếng Việt (6 Chữ Cái)          | Daily Niche Puzzles            | Niche Daily Habit   | None          | Low (VN only) |    91 | 1-2  | Pilot     |
|   44 | G414 | Screw Pin Jam Unscrew                  | Sorting, Cozy & Low-Stress     | HTML5 Portal        | None          | Very High     |    90 | 3-4  | Idea      |
|   45 | G163 | Bầu Cua Tôm Cá Party                   | Party & Pass-and-Play          | Zero-Install Social | None          | Low (VN only) |    90 | 2-3  | Idea      |
|   46 | G156 | Heads Up! (Đoán Từ Trên Trán)          | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    90 | 2-3  | Idea      |
|   47 | G204 | Hue Sorting Test (Color Arranger)      | Skill Benchmarks & Micro-Tests | Tool-Game Hybrid    | None          | Very High     |    90 | 2-3  | Idea      |
|   48 | G162 | Lô Tô Kêu Số (Vietnamese Bingo)        | Party & Pass-and-Play          | Zero-Install Social | None          | High          |    90 | 2-3  | Idea      |
|   49 | G137 | Pass-Screen Battleship                 | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    90 | 2-3  | Idea      |
|   50 | G127 | Split-Screen Air Hockey                | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    90 | 2-3  | Idea      |
|   51 | G155 | Wavelength (Spectrum Dial)             | Party & Pass-and-Play          | Zero-Install Social | None          | Medium        |    90 | 2-3  | Idea      |
|   52 | G359 | Đố Vui Dân Gian & Mẹo Việt Nam         | Word, Language & Trivia        | Evergreen SEO       | None          | Low (VN only) |    90 | 1-2  | Idea      |
|   53 | G325 | Cryptogram Famous Quotes               | Word, Language & Trivia        | Evergreen SEO       | None          | Medium        |    90 | 1-2  | Idea      |
|   54 | G492 | Guitar Fretboard Note Trainer          | Async URL Challenges & Niche   | Tool-Game Hybrid    | None          | Very High     |    90 | 1-2  | Idea      |
|   55 | G341 | Japanese Kana (Hiragana/Katakana) Drop | Word, Language & Trivia        | Evergreen SEO       | None          | High          |    90 | 1-2  | Idea      |
|   56 | G300 | Mastermind (Codebreaker)               | Board & Tabletop vs AI         | Evergreen SEO       | None          | Very High     |    90 | 1-2  | Idea      |
|   57 | G401 | One-Line Draw (Euler Path)             | 1-Tap Casual & Arcade          | HTML5 Portal        | None          | Very High     |    90 | 1-2  | Idea      |
|   58 | G422 | Rope & Knot Untangle (Planarity)       | Sorting, Cozy & Low-Stress     | HTML5 Portal        | None          | Very High     |    90 | 1-2  | Idea      |
|   59 | G400 | Rush Hour / Unblock Car Slide          | 1-Tap Casual & Arcade          | HTML5 Portal        | None          | Very High     |    90 | 1-2  | Idea      |
|   60 | G305 | Shut the Box (1-12 Tiles)              | Board & Tabletop vs AI         | Evergreen SEO       | None          | High          |    90 | 1-2  | Idea      |
|   61 | G345 | Spanish / French Gender (El/La) Blitz  | Word, Language & Trivia        | Evergreen SEO       | None          | Medium        |    90 | 1-2  | Idea      |
|   62 | G167 | Codenames Spymaster Board              | Party & Pass-and-Play          | Zero-Install Social | Optional room | Medium        |    90 | 2-3  | Idea      |
|   63 | G452 | Bonsai Tree Pruning Sim                | Micro-Incremental & Simulators | HTML5 Portal        | None          | High          |    90 | 2-3  | Idea      |
|   64 | G448 | Bánh Mì Street Cart Sim                | Micro-Incremental & Simulators | HTML5 Portal        | None          | Medium        |    90 | 2-3  | Idea      |
|   65 | G497 | Regex Crossword Mini                   | Async URL Challenges & Niche   | Tool-Game Hybrid    | None          | High          |    90 | 2-3  | Idea      |
|   66 | G263 | Scoundrel (Solo Dungeon Deck)          | Classic Card & Tile Solitaire  | Evergreen SEO       | None          | Medium        |    90 | 2-3  | Idea      |
|   67 | G142 | Split-Screen Xiangqi (Cờ Tướng 2P)     | 2-Player Same-Screen           | Zero-Install Social | None          | Very High     |    90 | 2-3  | Idea      |
|   68 | G446 | Universal Paperclip-Style Micro        | Micro-Incremental & Simulators | HTML5 Portal        | None          | Medium        |    90 | 2-3  | Idea      |
|   69 | G495 | Vim Motions Speed Game                 | Async URL Challenges & Niche   | Tool-Game Hybrid    | None          | High          |    90 | 2-3  | Idea      |
|   70 | G092 | Đoán Ca Dao Tục Ngữ Daily              | Daily Niche Puzzles            | Niche Daily Habit   | None          | Low (VN only) |    90 | 1-2  | Idea      |
|   71 | G485 | Shared-Seed 2048 3-Minute Duel         | Async URL Challenges & Niche   | Async URL Viral     | State in link | Very High     |    90 | 1-2  | Idea      |
|   72 | G491 | Turn-by-Turn Gomoku via Link           | Async URL Challenges & Niche   | Async URL Viral     | State in link | Very High     |    90 | 1-2  | Idea      |

## Ideas that change the architecture

These need more than a static page. Review them against [the backend levels](STRATEGY.md#backend-start-at-zero) before building.

| ID   | Idea                                | Requirement          | Tier                                 |
| ---- | ----------------------------------- | -------------------- | ------------------------------------ |
| G482 | Custom Connections Maker (URL)      | State in link        | Tier S                               |
| G486 | Shared-Seed Boggle 3-Min Battle     | State in link        | Tier S                               |
| G490 | Turn-by-Turn Chess via Link         | State in link        | Tier S                               |
| G481 | Custom Wordle Maker (URL Link)      | State in link        | Tier S                               |
| G167 | Codenames Spymaster Board           | Optional room server | Tier S                               |
| G485 | Shared-Seed 2048 3-Minute Duel      | State in link        | Tier S                               |
| G491 | Turn-by-Turn Gomoku via Link        | State in link        | Tier S                               |
| G483 | Custom Mini Crossword Maker         | State in link        | Tier A                               |
| G489 | Custom 5-Question Friend Quiz       | State in link        | Tier A                               |
| G484 | Shared-Seed 60s Minesweeper Duel    | State in link        | Published as a mode of `minesweeper` |
| G191 | Party Room Spyfall (4-Char Code)    | Optional room server | Tier A                               |
| G192 | Party Room Codenames (4-Char Code)  | Optional room server | Tier A                               |
| G195 | Party Room Drawing Guess Lite       | Optional room server | Tier A                               |
| G487 | Shared-Seed Maze Speedrun           | State in link        | Tier A                               |
| G488 | Shared-Seed Reaction 5-Round        | State in link        | Tier A                               |
| G194 | Party Room Trivia Kahoot-Lite       | Optional room server | Tier B                               |
| G193 | Party Room Wavelength (4-Char Code) | Optional room server | Tier B                               |
