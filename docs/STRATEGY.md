# Where Lumi Web Games can win, 2026–2030

Decision memo · 20 December 2026; portfolio target updated 24 December 2026 · Sources: internal planning briefs, the scored [idea registry](idea_registry.csv), and the official platform documentation linked in [the distribution plan](DISTRIBUTION.md)

**Portfolio goal.** Build toward **500 distinct, excellent mobile browser games** across the 86 ranked speaker targets and 122 preserved locale routes. The repo has eighteen published games (24 December 2026); the 500 scored CSV rows are ideas, not implementations. A game counts after it has a distinct playable loop, original design system, complete locale routes, full-screen play and the release evidence below.

**Per-game goal.** Give each game a credible path to **1,000 monthly players without paid marketing**. This is a target, not a forecast. The current site cannot count unique monthly players. Traffic sources matter: existing searches, links groups already send, a daily habit, or a portal's recommendation feed. A web game has no app store behind it, so every game needs a plausible source of discovery from the first day.

**Recommendation.** Build static, zero-backend games around mechanics people already know how to search for or are forced to share. Start with one small wave that covers each growth engine (see [the roadmap](ROADMAP.md)). Self-host the canonical game pages on `runlumi.app/webgames` for multilingual search. Once a game holds players, reuse its rules and game code in a target-specific build for a non-exclusive portal. No accounts, no matchmaking, no servers for the first wave. Add a short-lived room server only after a pass-and-play version of the same game proves demand.

**Strongest objection.** Every score in the registry is a planning estimate, not a measurement. SEO timelines and retention estimates are unverified. A large catalog of near-identical games can earn nothing while established sites keep the head terms. The answer is to ship a small wave, measure it, and let results, not the registry, pick the next games.

## The 500-game build path

The count grows through games that players can start, understand, finish and choose again. Each addition needs its own player need, searchable intent or forced-share situation, a working loop, an original visual identity and a reason to return. A locale pack, alternate title, skin, board size or difficulty stays a feature or variant unless research proves an independent player need and the experience earns a separate release.

| Portfolio band | Work that opens the next band |
| --- | --- |
| **18 → 25** | Finish first-use, accessibility, real-phone and localization review for the published games. Choose additions from measured player friction, observed search language and the growth engines that show actual activity. |
| **25 → 100** | Reuse tested rules, routing and UI patterns in focused batches. Give every game its own loop, visual system, content and tests. Keep or expand a pattern when players complete and voluntarily replay it. |
| **100 → 250** | Expand across the 12 game categories and language-specific intents. Review page weight, index coverage, maintenance hours, player return and support load at each batch boundary. |
| **250 → 500** | Prioritize the strongest remaining distinct ideas. Re-score the backlog with observed player and distribution data, keep supportable games maintained, and review weak titles against their declared review window. |

Every count comes from published game manifests backed by playable code. Production status, translation review and real-device playtest status stay visible as separate facts. The scale fixture can prove static route behavior; it cannot turn synthetic fixtures into games or validate translated word lists.

## The game quality contract

Every one of the 500 target games earns its place with the same player-facing standard:

- **Fast, visual-first play:** expose the first useful move immediately, use clear boards and original icons, keep play-area labels short, and put detailed rules in crawlable content below the game.
- **A full-screen play space:** provide an accessible toggle, an Escape exit, a mobile layout that uses the viewport, and working controls after entry and exit.
- **An original design system:** keep a unique `src/apps/<slug>/DESIGN.md` for palette, type, shapes, motion, sound, icon treatment and accessibility. Build checks reject duplicate visual identities.
- **Searchable language paths:** support all 86 ranked targets through the 122 retained locale routes. Put language choices in the footer as direct links to the same page, with route-specific canonical and `hreflang` metadata. Keep language navigation out of the header.
- **Proof across the experience:** unit-test legal play and edge cases; play a full round in browser tests; check touch, keyboard, RTL, reduced motion, privacy and phone/tablet/desktop widths; inspect every published route for errors and overflow. Five unassisted phone sessions per game remain the human gate, and machine-draft translations remain clearly labeled until native reviewers correct them.

Fix reported issues before increasing the count. A passing build does not replace player sessions, and a polished screenshot does not prove that the round is fair, clear or replayable.

## Four ways a game reaches 1,000 players without marketing

| Engine | Main traffic source | Unverified planning range to 1,000 monthly players | Biggest risk | Durability to 2030 | Registry ideas |
| --- | --- | --- | --- | --- | ---: |
| **Niche daily puzzle** | Bookmarks and return visits, daily-game aggregators, spoiler-free result sharing | 2–6 months | Daily content runs dry, or day-2 return is weak | Very high while the streak holds | 45 |
| **Zero-install social** (same screen, pass-and-play, link challenges) | Situational searches ("2 player game one phone") and links sent in group chats | 3–6 months | Play is occasional, so it depends on a steady flow of new searches | High if short sessions remain easier in a browser than installing an app | 101 |
| **Evergreen long tail and skill tests** | Multilingual search for a specific variant or a measurable skill | 3–9 months | Picking a keyword already owned by long-standing sites | Highest; demand is year-round | 239 |
| **HTML5 portals** | The portal's recommendation algorithm | 1–4 weeks if approved | Failing the retention test or the size limit | Medium to high; depends on portal policy | 115 |

Registry counts come from the `Growth_Engine` column: zero-install social combines *Zero-Install Social* (90) and *Async URL Viral* (11); evergreen combines *Evergreen SEO* (185) and *Tool-Game Hybrid* (54). The time ranges are internal planning estimates with no measured project results behind them.

- **Niche daily puzzles.** One puzzle per day builds a bookmark habit. A copyable result grid that hides the answer spreads in chats. English daily word games are saturated, but local-language puzzles (Vietnamese words, provinces, licence plates, proverbs, landmarks; the same pattern in Indonesian, Thai, Portuguese, Polish or Japanese) face little competition. Short logic formats (sum-elimination grids, deduction grids, liar puzzles, cryptograms) and daily equation puzzles fit two to three minutes a day.
- **Zero-install social.** Two to eight people at a café, in a car or waiting for food will not all install an app. One person searches, opens the page and pulls the others in. Formats: two players on one phone (dots and boxes, gomoku, connect four, Ô ăn quan, air hockey, reaction duels); role-hiding party games passed around one phone (undercover, mini werewolf, imposter word, spectrum guessing, truth or dare); and asynchronous challenges where player A plays a seeded round and sends a link so player B plays the exact same board.
- **Evergreen long tail and skill tests.** "Sudoku" and "chess" are taken. Specific variants with a clear filter are not: no-guess minesweeper, nonograms, killer sudoku, kakuro, slitherlink, large-print solitaire and mahjong for older players. Seasonal and regional games (daily xiangqi problems, lô tô number calling, team draws) spike around holidays. Skill benchmarks (reaction time, sequence and working memory, colour perception, phone typing speed, pitch, map recall) sit between tool and game, and people share their scores.
- **HTML5 portals.** The fastest route if waiting months for search is not acceptable. Fast one-tap mobile puzzles lead there: block placement, colour and screw sorting, arrow escape, merge physics, and short idle games with an ending in 15–45 minutes.

## Rules every game must pass

1. **Playable in under two seconds, with no sign-in.** Treat sign-up and slow loading as avoidable friction. The under-two-second target is a release goal, not a measured claim about player drop-off. Keep a self-hosted game's initial transfer under 2–3 MB, and aim far lower for most games. Check each portal's current size rules before submitting.
2. **Localize by search intent.** The adopted target is the public 2026 total-speaker ranking (L1+L2); its 86 entries are mapped to routes in `src/lib/i18n/top-speaker-languages-2026.ts`. The site retains earlier language, region and script URLs, for 122 locale routes in total. Speaker estimates and language/dialect boundaries vary by source, so this is a stated benchmark rather than a universal taxonomy. 271 ideas have almost no text and 117 need minimal UI. Provide complete copy for every published route. Machine-generated copy may go live as `machine-draft` for tester review; never use an English fallback under a non-English URL. Keep machine-draft and native-reviewed status separate. The old 40–60 players-per-locale estimate is an untested hypothesis, not a forecast.
3. **Attach to a known keyword or a forced share.** A brand-new mechanic with no marketing and no portal gets zero searches. A game must match a term people already type, or a situation where sending a link to someone else is the only way to play.
4. **Use descriptive names and original presentation.** Build well-known mechanics under generic names. Many reference titles in the registry, such as Wordle, Connections, Boggle, Codenames, Heads Up!, Scattergories, Wavelength, Battleship, Rush Hour and Mastermind, are or may be trademarks. Target the generic search term ("5-letter word guess", "word group puzzle maker"), not the brand, and never copy another game's name, art, levels or trade dress.
5. **No real-money mechanics.** Chance games such as Bầu cua, Xóc đĩa and Lô tô ship as entertainment only: no stakes, no currency, no payouts. Check each portal's policy on gambling themes before submitting them.

## Backend: start at zero

| Level | Self-operated backend | Best fit | Biggest limitation | Registry ideas |
| --- | --- | --- | --- | ---: |
| **1. None: same device or state in the link** | No | Two players on one screen, pass-and-play party games, seeded challenges, turn-based games by link | No simultaneous real-time play across two phones | 494 |
| **2. Peer-to-peer WebRTC** (public relay or out-of-band signaling) | No self-operated service, but external signaling is still required | Simple real-time two-player games when people are nearby | Public relay availability, NAT/TURN reachability, and mobile background suspension; this repo has no success-rate data | 0 |
| **3. Ephemeral rooms** (WebSocket to a per-room object, such as Cloudflare Durable Objects) | Small service, no accounts; room state may need storage to survive hibernation or restart | Party games with 3–8 phones per room; real-time 1v1 by link | Reconnect logic, state recovery, and room-creation abuse limits | 6 (optional) |
| **4. Full backend** (matchmaking, accounts, database) | Large | Competitive PvP only after measured concurrency can support it | Empty lobbies at small scale | 0 |

**Decision.** Level 1 is the default for every game. Hidden roles and cards passed around one device can stay client-side behind a privacy screen. Level 2 is not a primary path because connection reliability on target mobile networks has not been demonstrated here. Level 3 is allowed only after the pass-and-play version of the same game shows demand from groups using separate devices. It runs on this repository's Worker with no stored accounts, short time-to-live rooms, rate-limited room creation and server-side arbitration when secrets must stay hidden from other clients. Level 4 is out of scope until actual concurrent demand justifies it; monthly unique players alone do not establish that need.

**WebRTC is not dependency-free.** Trystero's current documentation says it uses public Nostr relays by default and offers other public signaling strategies; peers send game data directly after connection. This avoids running a signaling server but adds third-party relay availability and metadata dependencies. QR or manual signaling can remove a central broker for nearby peers, but it does not guarantee that ICE can connect through every NAT. Treat P2P as an experiment and measure connection success on target mobile networks before making it a product path. See [Trystero signaling strategies](https://trystero.dev/docs/signaling-strategies/).

**Ephemeral does not mean memory-only.** Cloudflare Durable Objects can hibernate WebSocket connections, but the JavaScript instance's in-memory state is reset. Persist room state or attach a reconstructable snapshot if reconnects and hibernation must preserve a game. Current Cloudflare pricing lists 100,000 Durable Object requests and 13,000 GB-s of compute per day on Free; fit depends on message rate, idle time and storage. Do not promise a universal $0 or <$5 bill. Recheck the [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/) pages before adding rooms.

Managed services such as PartyKit, Supabase Realtime or Firebase Realtime are alternatives, not drop-in cost guarantees. Supabase currently lists 2 million Realtime messages per month and 200 peak connections on Free, and Free projects can pause after a week of inactivity. See [Supabase Realtime limits](https://supabase.com/docs/guides/realtime/limits) and [pricing](https://supabase.com/pricing). PartyKit and Firebase terms have not been evaluated for this repo.

**State in the link.** Encode a seed, a score or a whole move history as a versioned payload, compressed with `fflate` (already a dependency) and base64url-encoded. Validate and bound every decoded field. Test real links in Zalo, Messenger and WhatsApp before relying on long ones. Anyone who has the link can read what it contains, so obfuscation is not secrecy. A custom puzzle's answer in the link is visible to a curious recipient, and the game must say so.

## Distribution: five channel groups, one owned home

The five groups are direct portals, B2B distribution networks, social and embedded play, indie communities, and the owned search hub. Their packaging, SDKs, review and economics differ. They are options to test, not five destinations for every game. See the [distribution plan](DISTRIBUTION.md) for current evidence, gates and a channel-by-channel rollout.

The repo contains 500 scored ideas and eighteen published game implementations: the six first-wave pilots plus Gomoku, Ultimate Tic-Tac-Toe, Four in a Row, Reversi, Mancala, Checkers, Nine Men's Morris, Sea Battle, the Schulte Table, Backgammon, Sea Battle Solitaire and Sequence Memory. All eighteen expose callable MCP rules; no portal-ready artifacts exist yet. The main workflow after PR #79 passed the production readback for all 3,050 canonical pages across 122 locale routes, including directories, category hubs and all eighteen games ([run 51577639035](https://github.com/RunLumi/web_games/actions/runs/51577639035)). The deploy workflow repeats that check on every main push. All eighteen locale packs remain marked `machine-draft`. The next release gate is five unassisted real-phone plays per published game and native review of the translations and Vietnamese word list. Keep the self-hosted hub as each game's canonical home; add a direct portal or syndication network only when a game meets the playtest bar. Chat and embedded surfaces need a mechanic that fits the host and a separate target build. Do not use revenue shares or player counts from the planning brief as forecasts.

The game-facing adapter at `src/lib/game/platform.ts` has four calls: `gameReady()`, `gameplayStart()`, `gameplayStop()` and `showAd(type)`. It defaults to no-op and currently has no vendor implementation or ZIP exporter. A future target wrapper may map those calls to a platform SDK, but cannot remove target-specific packaging, SDK ordering, review or contract requirements. Provider SDKs and ads must never load on `runlumi.app/webgames`.

## Measuring 1,000 MAU honestly

The game code sends no account-based `user_id` and no game-start, finish or state events. The GA4 web tag still uses its default pseudonymous browser client ID in a first-party `_ga` cookie to distinguish browser instances and sessions. That is not a verified person count across devices, and a pageview does not prove someone played. This setup cannot measure player MAU. Google documents the [GA4 client ID and data collection](https://support.google.com/analytics/answer/11593727?hl=en) and [first-party cookie use](https://support.google.com/analytics/answer/11397207).

Before claiming MAU, decide:

- **The active event.** A finished round is better than a page load.
- **The source.** Options include request counts per game path from Cloudflare (no client script), Search Console clicks and impressions per game and locale, portal dashboards, and opens of challenge links.
- **The privacy approach.** No account IDs, game state, raw inputs or payload logging. The current pageview tag's browser cookie is disclosed; adding game events needs a separate privacy review.

Report page loads, search clicks, portal plays and challenge-link opens as separate numbers. None of them is MAU on its own. Google Analytics pageviews run across the `/webgames/` routes and measure site visits, not player MAU. Game telemetry remains a separate first-party product feature.

## What the repository inherits

This repository was copied from `web_apps` on 20 December 2026. It inherits static routing, localization, SEO, MCP transports and build verification. Eight utility folders remain in source but are excluded from the game catalog; their routes remain under `/webapps`. Eighteen published games cover same-screen play, solo skill tests, link challenges, pass-and-play, portal-style puzzles, board games and a Vietnamese daily word puzzle. The source targets 86 ranked languages across 122 locale routes; native translation review and real-phone playtest evidence remain separate gates. The published count is 18 of the 500-game goal.

## 2030 hypotheses

| Forecast and confidence | Reversible move today | Signal to change course |
| --- | --- | --- |
| Low–medium. AI Overviews may change click-through on some informational searches; no project data shows how they affect game pages. Daily and interactive formats may earn repeat visits, but that is untested here. | Favour daily formats and spoiler-free result sharing as a testable bet. | Search Console shows less qualified search traffic, or daily games have weaker return visits than evergreen games over a quarter. |
| Medium. Distribution moves into super-apps and in-app surfaces (YouTube Playables, Telegram, Discord, Zalo). | Keep game logic separate from target-specific adapters and builds. | A surface's approval or SDK cost exceeds the plays it brings. |
| Medium. Portals change revenue shares or exclusivity terms. | Keep the self-hosted hub as the canonical home of every game. | Portal plays dominate and search grows slowly; then put more effort into portal-first genres. |
| Low–medium. Mobile browsers improve background WebRTC and push. | Stay at backend level 1; keep room logic out of game rules. | Measured P2P connection success on target networks exceeds 95%. |

Review quarterly, using games that reached 1,000 active players, players per maintenance hour, and support or bug load. Retire games that stay near zero after their engine's expected time window.

Google's current guidance says AI search features still rely on crawlable pages and core Search systems; it does not quantify the click impact for this game portfolio. Treat the AI Overviews forecast above as a hypothesis and measure it in Search Console. See [Google's AI search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide).
