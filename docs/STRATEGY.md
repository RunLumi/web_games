# Where Lumi Web Games can win, 2026–2030

Decision memo · 20 December 2026 · Sources: three internal planning briefs (December 2026, Vietnamese) and the scored [idea registry](idea_registry.csv)

**Goal.** Ship small mobile browser games that can each reach **1,000 monthly active players without paid marketing**. That is roughly 35–50 new players a day, or about 300 people who return regularly. Graphics do not decide this. Traffic that already exists does: searches people already type, links groups already send each other, a daily habit, or a portal's recommendation feed. A web game has no app store behind it, so every game must be attached to one of those sources from the first day.

**Recommendation.** Build static, zero-backend games around mechanics people already know how to search for or are forced to share. Start with one small wave that covers each growth engine (see [the roadmap](ROADMAP.md)). Self-host clean builds on `runlumi.app/webgames` for multilingual search. Once a game holds players, send the same build through a thin platform adapter to non-exclusive portals. No accounts, no matchmaking, no servers for the first wave. Add a short-lived room server only after a pass-and-play version of the same game proves demand.

**Strongest objection.** Every score in the registry is a planning estimate, not a measurement. Portal reach, revenue shares, approval rules and SEO timelines below are figures reported in the briefs and have not been verified for this project. A large catalog of near-identical clones can earn nothing while established sites keep the head terms. The answer is to ship a small wave quickly, measure it, and let results, not the registry, pick the next games.

## Four ways a game reaches 1,000 players without marketing

| Engine | Main traffic source | Reported time to 1,000 MAU | Biggest risk | Durability to 2030 | Registry ideas |
| --- | --- | --- | --- | --- | ---: |
| **Niche daily puzzle** | Bookmarks and return visits, daily-game aggregators, spoiler-free result sharing | 2–6 months | Daily content runs dry, or day-2 return is weak | Very high while the streak holds | 45 |
| **Zero-install social** (same screen, pass-and-play, link challenges) | Situational searches ("2 player game one phone") and links sent in group chats | 3–6 months | Play is occasional, so it depends on a steady flow of new searches | Very high; nobody wants a 100 MB install for ten minutes | 101 |
| **Evergreen long tail and skill tests** | Multilingual search for a specific variant or a measurable skill | 3–9 months | Picking a keyword already owned by long-standing sites | Highest; demand is year-round | 239 |
| **HTML5 portals** | The portal's recommendation algorithm | 1–4 weeks if approved | Failing the retention test or the size limit | Medium to high; depends on portal policy | 115 |

Registry counts come from the `Growth_Engine` column: zero-install social combines *Zero-Install Social* (90) and *Async URL Viral* (11); evergreen combines *Evergreen SEO* (185) and *Tool-Game Hybrid* (54).

- **Niche daily puzzles.** One puzzle per day builds a bookmark habit. A copyable result grid that hides the answer spreads in chats. English daily word games are saturated, but local-language puzzles (Vietnamese words, provinces, licence plates, proverbs, landmarks; the same pattern in Indonesian, Thai, Portuguese, Polish or Japanese) face little competition. Short logic formats (sum-elimination grids, deduction grids, liar puzzles, cryptograms) and daily equation puzzles fit two to three minutes a day.
- **Zero-install social.** Two to eight people at a café, in a car or waiting for food will not all install an app. One person searches, opens the page and pulls the others in. Formats: two players on one phone (dots and boxes, gomoku, connect four, Ô ăn quan, air hockey, reaction duels); role-hiding party games passed around one phone (undercover, mini werewolf, imposter word, spectrum guessing, truth or dare); and asynchronous challenges where player A plays a seeded round and sends a link so player B plays the exact same board.
- **Evergreen long tail and skill tests.** "Sudoku" and "chess" are taken. Specific variants with a clear filter are not: no-guess minesweeper, nonograms, killer sudoku, kakuro, slitherlink, large-print solitaire and mahjong for older players. Seasonal and regional games (daily xiangqi problems, lô tô number calling, team draws) spike around holidays. Skill benchmarks (reaction time, sequence and working memory, colour perception, phone typing speed, pitch, map recall) sit between tool and game, and people share their scores.
- **HTML5 portals.** The fastest route if waiting months for search is not acceptable. Fast one-tap mobile puzzles lead there: block placement, colour and screw sorting, arrow escape, merge physics, and short idle games with an ending in 15–45 minutes.

## Rules every game must pass

1. **Playable in under two seconds, with no sign-in.** On mobile, any sign-up wall or a load over five seconds loses more than half the players before the first touch. Keep a self-hosted game's total initial transfer under 2–3 MB, and aim far lower for most games. Reported portal limits: CrazyGames mobile homepage under 20 MB, Poki recommends under 8 MB. Confirm both before submitting.
2. **Localize by search intent, not just by translating English.** 271 registry ideas have almost no text (`Very High (Zero-Text)`), and 117 more need minimal UI. Localize the title, rules and URL into 15–30 low-competition languages (Southeast Asia, Eastern Europe, Latin America). The working hypothesis is that each locale needs to bring only 40–60 MAU. This is a hypothesis to test, not a result.
3. **Attach to a known keyword or a forced share.** A brand-new mechanic with no marketing and no portal gets zero searches. A game must match a term people already type, or a situation where sending a link to someone else is the only way to play.
4. **Use descriptive names and original presentation.** Build well-known mechanics under generic names. Many reference titles in the registry, such as Wordle, Connections, Boggle, Codenames, Heads Up!, Scattergories, Wavelength, Battleship, Rush Hour and Mastermind, are or may be trademarks. Target the generic search term ("5-letter word guess", "word group puzzle maker"), not the brand, and never copy another game's name, art, levels or trade dress.
5. **No real-money mechanics.** Chance games such as Bầu cua, Xóc đĩa and Lô tô ship as entertainment only: no stakes, no currency, no payouts. Check each portal's policy on gambling themes before submitting them.

## Backend: start at zero

| Level | Self-operated backend | Best fit | Biggest limitation | Registry ideas |
| --- | --- | --- | --- | ---: |
| **1. None: same device or state in the link** | No | Two players on one screen, pass-and-play party games, seeded challenges, turn-based games by link | No simultaneous real-time play across two phones | 494 |
| **2. Peer-to-peer WebRTC** (public signalling or QR pairing) | None or almost none | Simple real-time two-player games when people sit together | Reportedly 10–25% of mobile players behind carrier NAT cannot connect without a TURN relay; the connection drops when the host locks the screen or switches app | 0 |
| **3. Ephemeral rooms** (WebSocket to a per-room object, such as Cloudflare Durable Objects) | Small, no database | Party games with 3–8 phones and a 4-character room code; real-time 1v1 by link | Reconnect logic and limits on room creation | 6 (optional) |
| **4. Full backend** (matchmaking, accounts, database) | Large | Competitive PvP at more than about 50,000 MAU | Empty lobbies at small scale | 0 |

**Decision.** Level 1 is the default for every game. Level 2 is not a primary path, because of the reported mobile failure rate. Level 3 is allowed only after the pass-and-play version of the same game shows demand. It runs on this repository's Worker with no stored accounts, short time-to-live rooms, rate-limited room creation and server-side arbitration for hidden roles or cards. Level 4 is out of scope. At 1,000 MAU, two strangers pressing "Find match" in the same minute is close to impossible, and a player who waits ten seconds in an empty lobby rarely returns.

**State in the link.** Encode a seed, a score or a whole move history as a versioned payload, compressed with `fflate` (already a dependency) and base64url-encoded. Validate and bound every decoded field. Test real links in Zalo, Messenger and WhatsApp before relying on long ones. Anyone who has the link can read what it contains, so obfuscation is not secrecy. A custom puzzle's answer in the link is visible to a curious recipient, and the game must say so.

## Distribution: own the hub, rent the portals

| Channel | Reported approval | Exclusive? | Reported revenue model | Best fit |
| --- | --- | --- | --- | --- |
| **Self-hosted hub** (`runlumi.app/webgames`) | None | Fully owned | Ads optional and decided later; 100% retained | Evergreen search, two-player same screen, skill tests, link challenges, daily puzzles |
| **itch.io** | None; ZIP upload | No | Donations or paid downloads | Prototypes, feedback, backlinks |
| **CrazyGames** | Medium–high: Basic Launch (no SDK, no ads) measures retention, then Full Launch | Not required | Ad revenue share | One-tap arcade, sorting, mini simulators |
| **GameDistribution, GamePix** | Medium | No | Reportedly about 33% and 50% of net revenue; €100 payout threshold | Solitaire, board vs AI, casual sorting |
| **Playgama, Playhop/Yandex Games** | Medium | No | Ad revenue share; one SDK bridge to several destinations | Spreading a large catalog |
| **Coolmath Games, Arkadium** | High, selective | Negotiated | Revenue share or licence | Logic, maths, brain benchmarks; premium classic card and word games |
| **YouTube Playables** | High; early access or via a partner | No | AdSense formats; requires an IARC age rating | One-tap casual, sorting, classic puzzles |
| **Telegram, Discord, Zalo Mini Apps** | Low–medium | No | Ads, in-app purchases, Stars | Party games, link challenges, daily quizzes; Zalo for Vietnam-only games |
| **Poki** | Very selective | Usually web-exclusive | Ad revenue share | Only 1–2 standout games with 5–10 minute average sessions |

**The platform adapter.** Games never call a portal SDK directly. A thin adapter exposes exactly four calls: `gameReady()`, `gameplayStart()`, `gameplayStop()` and `showAd(type)`. On the self-hosted site every call is a no-op. Release order:

1. A clean build with no SDK goes to the self-hosted hub and to itch.io.
2. A build flag adds one non-exclusive portal's SDK behind the adapter (CrazyGames, Playgama, GamePix, GameDistribution, Playhop) without changing game logic.
3. Consider exclusivity only for a game whose measured sessions justify locking it to one portal.

Portal builds are separate artifacts. Their SDKs, ads and tracking never load on `runlumi.app/webgames`, and self-hosted pages stay free of third-party scripts until a separate, documented decision on self-hosted ads (respecting the existing Tier 4 AdSense exclusion).

## Measuring 1,000 MAU honestly

The site has no visitor identifiers or event tracker, so it cannot count monthly active players today. Before claiming MAU, decide:

- **The active event.** A finished round is better than a page load.
- **The source.** Options include request counts per game path from Cloudflare (no client script), Search Console clicks and impressions per game and locale, portal dashboards, and opens of challenge links.
- **The privacy approach.** No personal identifiers, and no payload logging.

Until then, report page loads, search clicks, portal plays and challenge-link opens as separate numbers. None of them is MAU on its own.

## What the repository inherits

This repository was copied from `web_apps` on 20 December 2026. It inherits a working static platform: Astro pages, 86-locale routing with reciprocal `hreflang`, per-locale sitemaps, AdSense tier gating, OG image generation, MCP transports and build verification. It also inherits eight utility tools (subtitle shifter, JSON to CSV and others) that are live at `/webapps`. **Publishing them under `/webgames` would create duplicate pages.** Remove or unpublish them before the first deployment ([roadmap phase 0](ROADMAP.md#phase-0--reset-the-repository-for-games)).

## 2030 hypotheses

| Forecast and confidence | Reversible move today | Signal to change course |
| --- | --- | --- |
| Medium. AI answers absorb informational search traffic, while interactive pages with a daily return habit keep their visitors. | Favour daily formats and spoiler-free result sharing. | Daily games show weaker return visits than evergreen variants over a quarter. |
| Medium. Distribution moves into super-apps and in-app surfaces (YouTube Playables, Telegram, Discord, Zalo). | Keep the adapter thin and builds static, so a new surface costs one flag. | A surface's approval or SDK cost exceeds the plays it brings. |
| Medium. Portals change revenue shares or exclusivity terms. | Keep the self-hosted hub as the canonical home of every game. | Portal plays dominate and search grows slowly; then put more effort into portal-first genres. |
| Low–medium. Mobile browsers improve background WebRTC and push. | Stay at backend level 1; keep room logic out of game rules. | Measured P2P connection success on target networks exceeds 95%. |

Review quarterly, using games that reached 1,000 active players, players per maintenance hour, and support or bug load. Retire games that stay near zero after their engine's expected time window.
