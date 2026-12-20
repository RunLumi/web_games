# Growing the game catalog

A person should land on a game, understand it in seconds, finish a round and want another, or send it to someone. The [strategy](STRATEGY.md) explains why; the [game registry](GAME_REGISTRY.md) and [idea registry](idea_registry.csv) track what exists and what is planned. Demand for each game is an open question until it is measured.

## Phase 0 — Reset the repository for games

Do this before the first deployment to `runlumi.app/webgames`.

| Change | Done when |
| --- | --- |
| Remove or unpublish the eight inherited utility tools, with their MCP tools, examples and tests. They are live at `/webapps`. | The build emits no tool routes and `npm run verify` passes with an empty or game-only catalog. |
| Replace the 12 tool categories in `src/lib/categories.ts`, `src/i18n/categories/` and `npm run new` with the [game taxonomy](ARCHITECTURE.md#2-game-taxonomy). | Category hubs appear only when they contain a published game in that locale. |
| Rewrite site copy in `src/i18n/ui/en.json` and `vi.json` (tagline, descriptions, FAQs) for games. | No page promises tools; the 404 page and OG images say Lumi Web Games. |
| Build the shared game kit in `src/lib/game/` ([architecture](ARCHITECTURE.md#4-shared-game-kit)): seeded RNG, link-state codec, pass-and-play privacy screen, split-screen layout, result sharing and a no-op platform adapter. | Each module has unit tests, including a seed that reproduces the same board across releases. |
| Add a per-route budget check to `scripts/verify.mjs`: initial JavaScript and total transfer for each game page. | Verification fails when a game exceeds its budget. |
| Decide the active-player metric and its privacy approach ([strategy](STRATEGY.md#measuring-1000-mau-honestly)). | The definition is written down before any MAU claim. |

## Phase 1 — First wave: one game per growth engine

Six Tier S games, each estimated at one to two build days, chosen to test every engine at once rather than to pick a winner in advance.

| Registry ID | Working title (generic name) | Engine tested | Why this one |
| --- | --- | --- | --- |
| G107 | Dots and boxes, two players on one phone | Zero-install social, same screen | Top score (96), no text, a known search term |
| G151 | Undercover word party game (Ai là gián điệp) | Zero-install social, pass-and-play | Proves the hidden-role privacy screen that other party games reuse |
| G482 | Word group puzzle maker (send by link) | Async link challenge | Top score (96); the whole puzzle fits in the link; tests sharing |
| G216 | 60-second mental maths sprint | Tool–game hybrid, skill test | Known search demand and weak mobile competitors; no text |
| G093 | Vietnamese daily word guess (6 letters) | Niche daily habit | Tests local-language daily play; needs a licensed word list |
| G479 | Trap the cat on a hex grid | HTML5 portal | A small one-tap puzzle to take through itch.io and CrazyGames Basic Launch |

Each game ships in English and Vietnamese, with an MCP tool for its rules engine and the release checks in [AGENTS.md](../AGENTS.md#release-checks).

**Signals from week one (playtests).** Five people per game play on their own phones without coaching. Target: four of five finish a round unassisted, first interaction in under two seconds on a mid-range phone, and at least three ask to play again or send it to someone. Fix confusion before adding scope.

**Signals from weeks 4–12 (traffic).** Record Search Console impressions and clicks per game and locale, challenge-link opens, and itch.io and portal plays. These are leading indicators, not MAU. The expected time to 1,000 MAU is two to nine months depending on the engine. Do not judge a search-led game on week-two traffic.

## Phase 2 — Learn and expand to about 25 games

- Add games in the engine that performed best, taking the next-highest registry ideas in that engine. Prefer a variant of a game that works (a new board size, a daily mode, a link duel) over a new mechanic.
- Add locales only for games that show impressions, and only with natural, reviewed copy. Zero-text games come first.
- Link related games inside the site (the same mechanic in another mode, or the next challenge) so one visit can become several rounds.

## Phase 3 — Portals

Start when at least one game has a stable build and good playtest results.

1. Upload the clean build to itch.io (feedback and backlinks).
2. Submit one portal-style game to CrazyGames Basic Launch and read its retention data.
3. Add adapter builds for non-exclusive networks (GamePix, GameDistribution, Playgama) for games that pass Basic Launch.
4. Consider YouTube Playables (IARC rating) or an exclusive portal only for a measured standout.

## Phase 4 — Ephemeral rooms (conditional)

Only if a pass-and-play party game shows clear demand and players ask for one phone each. Build one Durable Objects room service in this Worker with 4-character codes, reconnection, room time-to-live, creation rate limits, server-side hidden information and no accounts. Candidates: G191 (room spyfall), G192 (room word-spymaster), G167. See [deployment](DEPLOYMENT.md#future-room-service).

## Phase 5 — Scale past 100 games

Measure page weight, asset count, build time and slow-device performance as the catalog grows. Check the current Cloudflare file limits before adding large assets: 500 games × 86 locales would need about 43,000 HTML files, against a reported 20,000 on Free and 100,000 on Paid. Retire games that stay near zero after their engine's expected window, and redirect their paths to the closest related game.

## Publication rules

- One stable URL per game. A new URL needs a distinct mechanic, mode or audience, not a synonym.
- Every game page carries static, crawlable HTML: what the game is, how to play, a worked example or starting position, limits and FAQs. It must be useful before hydration.
- Keep English and Vietnamese paired. Never publish untranslated fallbacks under another locale.
- Do not publish keyword-only variants, fabricated player counts, reviews or leaderboards.
