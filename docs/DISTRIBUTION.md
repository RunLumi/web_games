# Distribution plan

Checked 23 December 2026. This plan separates five kinds of reach. It does not assume that one HTML5 ZIP, SDK or review process works everywhere.

## Current state

The repository has **500 scored ideas and thirty-five published game implementations**: the six first-wave games plus Gomoku, Ultimate Tic-Tac-Toe, Four in a Row, Reversi, Mancala, Checkers, Nine Men's Morris, Sea Battle, the Schulte Table, Backgammon, Sea Battle Solitaire, Sequence Memory, Minesweeper, Mobile Aim Trainer, Perfect Circle, Chinese Checkers, Nonogram, Hashi, Kakuro, Code Breaker, Star Battle, Futoshiki, Binary Puzzle, Killer Sudoku, Jigsaw Sudoku, Number Path, Word Search, Tents and Trees and Sliding Number Puzzle. All thirty-five have machine-draft game copy across the 122 locale routes (Binary Puzzle, Killer Sudoku, Jigsaw Sudoku, Number Path, Word Search, Tents and Trees and Sliding Number Puzzle without Vietnamese) covering the adopted top 86 by total speaker estimate. The main workflow after PR #59, with nine games, passed production readback for all 1,952 canonical pages across those locales. The deploy workflow repeats that check on every main push. Native language and word-list review, plus five unassisted phone playtests per game, remain open. The eight inherited utility tools are not in the game catalog. No portal build, vendor SDK integration or external submission exists yet.

## Five channel groups

| Channel group             | Examples from the strategy brief                                              | Best use                                                                 | Main gate                                                                                                                                                                                             |
| ------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Direct game portals       | CrazyGames, Poki, Coolmath Games, Arkadium, Y8, Lagged, Armor Games           | A small number of polished games that fit a portal's audience            | Rights, review, SDK, size and device requirements differ by portal                                                                                                                                    |
| B2B distribution networks | GamePix, GameDistribution, Playgama Bridge, GameMonetize, Gamezop             | Reaching partner sites after a game has a stable build                   | SDK and contract review; “one integration” does not mean automatic approval or publication everywhere                                                                                                 |
| Social and embedded play  | YouTube Playables, Telegram, Discord Activities, Facebook/MSN, Zalo Mini Apps | Games whose core loop depends on chat, a group or a short in-app session | Each host has its own onboarding, SDK, runtime and policy; Zalo game distribution remains unverified                                                                                                  |
| Indie communities         | itch.io, Newgrounds, GameJolt, GX.games                                       | Early feedback, a public demo and a source of player comments            | Build format, review and monetization vary; do not count a listing as demand                                                                                                                          |
| Owned search hub          | `runlumi.app/webgames`                                                        | Canonical pages, localized search and share links                        | Directory, category and all thirty-five game pages have machine-draft copy for all 122 locale routes, Binary Puzzle, Killer Sudoku, Jigsaw Sudoku, Number Path, Word Search, Tents and Trees and Sliding Number Puzzle for all but Vietnamese. Native review and unassisted playtest data remain missing |

The list is a set of candidates, not five commitments for every game. Fit each game to one primary channel first. Do not build 500 copies or assume that the registry's scores predict traffic.

## What current platform documentation confirms

- **CrazyGames:** Basic Launch can run without its SDK and has no monetization. Full Launch requires platform integration and a further review. See the [CrazyGames documentation](https://docs.crazygames.com/) and [SDK FAQ](https://docs.crazygames.com/faq/).
- **CrazyGames size rules:** current documentation lists a 50 MB initial download ceiling for Basic Implementation, reduced to 20 MB for mobile-homepage eligibility. This replaces earlier rough figures; measure the actual bundle and recheck before submission. See [technical requirements](https://docs.crazygames.com/requirements/technical/).
- **Poki:** its developer docs describe both web-exclusive and non-exclusive deal types. A web-exclusive deal can also cover Discord and YouTube Playables, and stated terms vary by agreement. The claimed three-minute retention threshold is not confirmed in the published docs. See [Poki deal types](https://developers.poki.com/guide/revenue-deal-types), [what Poki looks for](https://developers.poki.com/guide/what-we-look-for), and [submission form](https://developers.poki.com/guide/share).
- **GamePix:** its current developer FAQ describes SDK integration, a review, non-exclusive publication and a 50% share of net revenue. Treat the share, payout rules and other terms as changeable contract details; recheck before submission. See the [GamePix developer FAQ](https://partners.gamepix.com/faq).
- **GameDistribution:** its partnership page says an SDK is required and that publication follows QA. It does not support relying on the 33% estimate in the supplied brief without checking the current agreement. See [GameDistribution developer partnership](https://gamedistribution.com/developers/partnership/).
- **Playgama Bridge:** its project describes one SDK for multiple HTML5 platforms. The bridge is an integration layer; it does not replace each platform's submission or review. Review the [Bridge project and license](https://github.com/playgama/bridge) and [Playgama's description of the bridge](https://playgama.com/blog/business-faqs/what-is-playgama-bridge-and-what-does/) before adding it as a dependency.
- **YouTube Playables:** Google's developer portal currently says access is private preview and invitation-only. Games need the Playables SDK, a ZIP bundle and an IARC rating before review. See [Playables](https://developers.google.com/youtube/gaming/playables), the [developer portal guide](https://developers.google.com/youtube/gaming/playables/developer_portal) and [getting started](https://developers.google.com/youtube/gaming/playables/reference/getting_started).
- **Discord Activities:** these are web apps inside an iframe and use Discord's Embedded App SDK. They are a separate app target, not a generic upload. See [Activities overview](https://docs.discord.com/developers/activities/overview).
- **Telegram:** its official docs describe both HTML5 games and Mini Apps launched through bots and links. That is useful for chat-led play, but it is not evidence of guaranteed discovery. See [Telegram Games](https://core.telegram.org/bots/games) and [Mini Apps](https://core.telegram.org/bots/webapps).
- **Zalo:** the official Mini App site describes its business Mini App platform. It does not establish a public game catalog or publisher terms for this project. Treat it as an experiment until those facts are confirmed. See [Zalo Mini App developer site](https://zmp-api.developers.zalo.me/).

Coolmath Games, Arkadium, Facebook Instant Games, MSN Games, Newgrounds, GameJolt, GX.games, GameMonetize and Gamezop remain candidates from the supplied brief. Their current acceptance rules and economics have not been verified here. Check official publisher material before committing work or making revenue assumptions.

## Execution order

1. Run the [five-person unassisted playtest](PLAYTEST_PROTOCOL.md) for each published game. Keep the self-hosted page as the canonical home and use its search and sharing paths as the baseline.
2. Export a clean demo for an indie listing when a game is ready for outside feedback. The repository does not have a game ZIP exporter yet.
3. Submit one portal-fit game to one direct portal. Use its real play and retention data to decide whether an aggregator is worth integrating.
4. Add a network adapter only after checking its SDK, license, data collection, payout terms, rights and build requirements. Keep the build non-exclusive unless measured revenue makes exclusivity worth the lost channels.
5. Build a social or embedded target only when the game mechanic benefits from that host. A Telegram bot, Discord Activity and YouTube Playable are separate deliverables.

## Game-facing platform adapter

`src/lib/game/platform.ts` exposes four calls: `gameReady()`, `gameplayStart()`, `gameplayStop()` and `showAd(type)`. Its default implementation is a no-op. A target build can provide `globalThis.__LUMI_GAME_PLATFORM__` before importing game code; failures are contained, and an unavailable ad returns `false`.

This keeps game rules independent of a vendor SDK. It is only the game-facing seam: this repo currently has no vendor implementation, export command or portal-ready game. Some SDKs must load before the game bundle, so a future target build must prove the required order and test the platform's own SDK suite. Never inject these adapters into self-hosted routes.

## Decision rules

- Require the existing release bar before external submission: four of five unassisted playtesters finish a round, first interaction is under two seconds on a mid-range phone, and the game has no unresolved critical bug.
- Use platform dashboard plays and retention as platform evidence. Use Search Console clicks and impressions for search. Treat page loads, challenge opens and portal plays as separate measures; do not call any one of them MAU.
- Reject exclusivity unless a written offer beats the expected value of the owned hub and other non-exclusive channels after fees, rights and lost reach.
- Recheck platform requirements before every submission. They can change faster than the game code.
