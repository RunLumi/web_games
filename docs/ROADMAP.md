# Growing the game catalog

A person should land on a game, understand it in seconds, finish a round and want another, or send it to someone. The [strategy](STRATEGY.md) explains why; the [distribution plan](DISTRIBUTION.md) covers the five channel groups and their separate gates. The [game registry](GAME_REGISTRY.md) and [idea registry](idea_registry.csv) track what exists and what is planned. The portfolio target is 500 distinct published games; ten currently have published game manifests, while the 500 registry rows remain ideas whose demand must be measured.

## Phase 0 — Reset the repository for games

Do this before the first deployment to `runlumi.app/webgames`.

The old utility manifests are excluded from the game catalog, the 12 game categories are in place, and per-game initial transfer budgets are enforced. Six game pilots, Gomoku, ultimate tic-tac-toe, four in a row and Reversi are published and each exposes its pure rules through MCP; no inherited utility tools are exposed. The legacy source is retained for reversible migration work.

| Change                                                                                                                                                                                                                          | Done when                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Exclude the eight inherited utility folders from game routes, MCP tools, examples and tests. Their original routes are live at `/webapps`; source stays in this checkout for reversible migration work.                         | The build emits no utility routes and `npm run verify` passes with an empty or game-only catalog.                             |
| Replace the 12 utility categories in `src/lib/categories.ts`, `src/i18n/categories/` and `npm run new` with the [game taxonomy](ARCHITECTURE.md#2-game-taxonomy).                                                               | Category hubs appear only when they contain a published game in that locale.                                                  |
| Rewrite site copy in `src/i18n/ui/en.json` and `vi.json` (tagline, descriptions, FAQs) for games.                                                                                                                               | No page promises tools; the 404 page and OG images say Lumi Web Games.                                                        |
| Build the shared game kit in `src/lib/game/` ([architecture](ARCHITECTURE.md#4-shared-game-kit)): seeded RNG, link-state codec, pass-and-play privacy screen, split-screen layout, result sharing and a no-op platform adapter. | Each module has unit tests, including a seed that reproduces the same board across releases.                                  |
| Enforce per-route budgets in `scripts/verify.mjs`: 500 KB initial JavaScript and 3 MB initial transfer for each game page.                                                                                                      | Verification fails when a game exceeds either limit.                                                                          |
| Define privacy-safe player measures ([strategy](STRATEGY.md#measuring-1000-mau-honestly)).                                                                                                                                      | Page views, search clicks, challenge opens and portal plays stay separate; none is called MAU without a unique-player source. |

## Phase 1 — First wave: one game per growth engine

Six Tier S games, each estimated at one to two build days, chosen to test every engine at once rather than to pick a winner in advance.

| Registry ID | Working title (generic name)                 | Engine tested                      | Why this one                                                                                               |
| ----------- | -------------------------------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| G107        | Dots and boxes, two players on one phone     | Zero-install social, same screen   | Top score (96), no text, a known search term                                                               |
| G151        | Undercover word party game (Ai là gián điệp) | Zero-install social, pass-and-play | Proves the hidden-role privacy screen that other party games reuse                                         |
| G482        | Word group puzzle maker (send by link)       | Async link challenge               | Top score (96); the whole puzzle fits in the link; tests sharing                                           |
| G216        | 60-second mental maths sprint                | Tool–game hybrid, skill test       | Known search demand and weak mobile competitors; no text                                                   |
| G093        | Vietnamese daily word guess (6 letters)      | Niche daily habit                  | Tests local-language daily play with a pinned GPL-2.0 source; vocabulary and recurrence need native review |
| G479        | Trap the cat (hexagon puzzle)                | HTML5 portal                       | A small one-tap puzzle to take through an indie listing and a direct portal test                           |

G107 (Dots and Boxes against the computer, on one phone or by link), G216 (solo mental-math sprint), G482 (custom word-group maker), G151 (same-phone hidden-word party), G479 (single-player trap-the-cat hex puzzle) and G093 (Vietnamese daily word guess) use pure rules shared by browser, tests and MCP. Each has a distinct `DESIGN.md`, full-screen mode and machine-draft copy in all 122 locale routes in source, covering the ranked top 86 by the adopted total-speaker estimate. The full directory and category UI also have machine-draft packs for all 122 locales. The latest main deployment after PR #63 passed all 2,074 canonical pages across 122 locales; the check runs after each main deploy ([run 51372580013](https://github.com/RunLumi/web_games/actions/runs/51372580013)). G482 keeps creator-authored words and answers in a bounded URL fragment; G151 protects each private card behind a pass screen; G479 uses a seeded shortest-path cat. G093 uses a pinned GPL-2.0 Vietnamese word list and stores only the current daily round on the device. The mechanical filter leaves 87 answer candidates, so words repeat after 87 days; the list is not frequency-ranked and needs native tester review before it can support a long-term retention claim. Five unassisted real-phone playtests remain before any first-wave playtest gate is claimed.

G093 uses [duyet/vietnamese-wordlist](https://github.com/duyet/vietnamese-wordlist), pinned to commit `688b0953c8cdb21ee090ce80b83cefdb052fe2cd` under GPL-2.0. The app includes the source lists, license, checksums and deterministic filtering notes. Native reviewers can mark each answer in `content/answer-review.csv`; rejected entries are removed by the bank builder. It remains a pilot: 87 answer candidates repeat after 87 days, and native reviewers must reject unfair or uncommon entries before retention is evaluated.

Other drafts can begin in English and Vietnamese. A game stays unpublished until complete game copy and UI strings exist for all 122 registered locale routes, including the 86 ranked language targets. Machine-generated copy can publish with `translationStatus: 'machine-draft'` for later tester review. Each game also needs an MCP tool for its rules engine and the release checks in [AGENTS.md](../AGENTS.md#release-checks).

**Signals from week one (playtests).** Follow the [published-game playtest protocol](PLAYTEST_PROTOCOL.md): five people per game on their own phones without coaching. Target: four of five finish a round unassisted, first interaction in under two seconds on a mid-range phone, and at least three ask to play again or send it to someone. Fix confusion before adding scope.

**Signals from weeks 4–12 (traffic).** Record Search Console impressions and clicks per game and locale, challenge-link opens, and indie and portal plays. These are leading indicators, not monthly unique players. The two-to-nine-month range in earlier planning notes is unverified and should not be used as a forecast. Do not judge a search-led game on week-two traffic.

## Phase 2 — Learn and expand to about 25 games

G106 (Gomoku), G109 (Ultimate Tic-Tac-Toe), G108/G316 (Four in a Row) and G111/G317 (Reversi) are now published, bringing the catalog from six Phase 1 games to ten. All ten have complete machine-draft copy in all 122 locale routes. No real-phone playtests have been completed for the published catalog.

The first addition is G106, Gomoku (five in a row, cờ caro), on 23 December 2026: a computer opponent at three levels, two players on one phone, and turn-by-turn play through links. It was chosen on search suggestions seen that day (“cờ caro 2 người offline”, “cờ caro online với máy”, “cờ caro chặn 2 đầu”, “gomoku online 2 player”), which show what people type but not how many. Its real-phone playtests are still to be done, as for the first six.

The second is G109, ultimate tic-tac-toe, on the same day, with the same three ways to play. Google suggested “ultimate tic tac toe online”, “2 player” and “with friends” that day, and local names such as “super tres en raya online”, “super morpion en ligne” and “супер крестики нолики онлайн”; these show what people type but not how many. Of five competitor pages read (Poki, Foony, CrazyGames, tictactoefree.com and one on itch.io), none states turn-by-turn play by link, undo, or a preview of the board a move leads to. Its real-phone playtests are also still to be done.

The third is four in a row (G108 and G316 in one game), also on 23 December 2026, with the same three ways to play and an optional 9 × 7 board. That day Google suggested “four in a row vs computer”, “four in a row online with friends”, “vier in einer reihe online”, “4 en raya online 2 jugadores”, “quatro em linha online”, “fyra i rad online” and “четыре в ряд онлайн”; these show what people type but not how many. The strongest searches use brand names, which this game never does. Of five competitor pages read (Foony, Arkadium, memory-improvement-tips.com, plays.org and papergames.io), papergames.io offers a robot, a friend by link and larger boards, and Foony six robot levels; none states undo, or link play without both people being online. Real-phone playtests are still to be done.

The fourth is Reversi (G111 and G317 in one game), also on 23 December 2026, with the same three ways to play and an optional 6 × 6 board. That day Google suggested “reversi online 2 player”, “reversi online hard”, “reversi vs computer”, “reversi with friends online”, “cờ lật online 2 người”, “リバーシ 無料 オンライン” and “黑白棋online”; these show what people type but not how many. The best-known name is a brand, which this game never uses. Of six competitor pages read (playpager.com, gomagic.org, wisechecker.com, redreamality.com, solitaireparadise.com and Board Game Arena), Solitaire Paradise shows how many discs a move turns and has private rooms, Go Magic has six levels and limited undo, and Board Game Arena has play with friends; none states turn-by-turn links or a smaller board. Real-phone playtests are still to be done.

- Add games in the engine that performed best, taking the next-highest registry ideas in that engine. Prefer a variant of a game that works (a new board size, a daily mode, a link duel) over a new mechanic.
- Complete all registered locale route packs before publishing a game. Use native tester feedback to correct machine-draft copy; zero-text games come first because their review load is lower.
- Link related games inside the site (the same mechanic in another mode, or the next challenge) so one visit can become several rounds.

## Phase 3 — Portals

Start when at least one game has a stable build and good playtest results. Distribution targets are separate deliverables; the shared adapter does not replace their SDKs or submission requirements.

1. Build a clean export for an indie listing and use it to get player feedback.
2. Submit one portal-style game to CrazyGames Basic Launch; this is a quality and reach test, not a monetization test.
3. Only after a game shows stable play, evaluate one B2B network and its SDK, terms and data handling.
4. Consider YouTube Playables only when developer access and its required rating are available. Consider Discord or Telegram only for a game built around group or chat play. Treat Zalo as unverified until its game publishing path is confirmed.

## Phase 4 — Ephemeral rooms (conditional)

Only if a pass-and-play party game shows clear demand and players ask for one phone each. Build one Durable Objects room service in this Worker with 4-character codes, reconnection, room time-to-live, creation rate limits, server-side hidden information and no accounts. Candidates: G191 (room spyfall), G192 (room word-spymaster), G167. See [deployment](DEPLOYMENT.md#future-room-service).

## Phase 5 — Scale past 100 games

Measure page weight, asset count, build time and slow-device performance as the catalog grows. Checked 20 December 2026, Cloudflare Workers Static Assets allow 20,000 files per version on Free and 100,000 on Paid. The latest documented local scale pass used 500 synthetic games plus nine published games across 122 locale routes: 67,711 HTML files, 67,710 canonical URLs and 522 shared OG images in 676.8 seconds, before other shared assets. The current main workflow skipped `test:scale`, so repeat the fixture with the tenth game before the next portfolio expansion gate. The full 500-game catalog cannot fit on the Free file limit; the measured fixture fits the documented Paid count, but final asset counts and plan must still be checked before scaling. The repo pins Wrangler 4.176.0, above the documented 4.34.0 minimum for using the increased count. See [Cloudflare Worker limits](https://developers.cloudflare.com/workers/platform/limits/). Retire games that stay near zero after a predeclared review window, and redirect their paths to the closest related game.

## Phase 6 — Build toward 500 great games

The current catalog is 10 of the 500-game target. This phase stays active until 500 distinct games are built and the required quality evidence exists for each. Adding game folders or synthetic fixtures does not change the published count.

| Range | Gate before moving forward |
| --- | --- |
| **10 → 25** | Finish the ten-game quality pass: five unassisted phone sessions per game, fix observed issues, and start native review of all 122 locale routes. Use reviewed player friction and search intent to choose the next games. |
| **25 → 100** | Keep adding games in tested structural batches. Every game's loop and player need must be distinct; every game still needs its own `DESIGN.md`, complete localized routes, MCP rules tool, responsive tests and full-screen entry/exit. |
| **100 → 250** | Recheck search impressions, play completion, replay/share, maintenance and support for each growth engine. Increase a category only when it has player evidence and a sustainable content and update path. |
| **250 → 500** | Refresh the remaining idea scores against observed demand and actual game quality. Budget indexing, build time, asset count, QA and native-review capacity before each batch. Keep a published game maintained or retire and redirect it after its declared review window. |

For all ranges, use visual-first play with short labels and original iconography, an obvious full-screen control with Escape, 44 px touch targets, keyboard input where the mechanic permits it, reduced-motion behavior, and no horizontal overflow at 320, 375, 768 and 1440 px. Browser tests cover every game's 122 locale routes at 320 px and all ten games across the four viewport widths. Language links remain crawlable footer anchors for the matching game path, backed by canonical and reciprocal `hreflang` metadata. `npm run verify`, `npm run test:e2e` and real-phone playtests remain separate evidence.

## Publication rules

- One stable URL per game. A new URL needs a distinct mechanic, mode or audience, not a synonym.
- Every game page carries static, crawlable HTML: what the game is, how to play, a worked example or starting position, limits and FAQs. It must be useful before hydration.
- Keep English and Vietnamese paired during drafts. Publish only after all 122 registered locale routes have copy; record machine-draft status and never ship untranslated fallbacks.
- Keep the language links in the footer as direct same-page anchors. Do not add a header locale dropdown.
- Give each published game a distinct design system and full-screen flow. Verify the identity, route coverage, controls and viewport behavior in build and browser checks.
- Do not publish keyword-only variants, fabricated player counts, reviews or leaderboards.
