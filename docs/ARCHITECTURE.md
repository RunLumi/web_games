# Architecture for 500 games × 122 locale routes

This repository is intended to serve small, static, mobile-first browser games under `runlumi.app/webgames`. Its inherited routing, localization, SEO and verification have a 500-entry multilingual scale test, but that test is not proof of capacity for 500 real games and 122 locale routes. The game taxonomy and platform adapter exist; other sections marked **planned** remain future work.

## 1. 86 ranked languages and 122 locale routes

- **Route registry:** `src/lib/i18n/locales.ts` defines 122 locale routes across 4 tiers. `src/lib/i18n/top-speaker-languages-2026.ts` maps the 86 top entries from the adopted public 2026 total-speaker estimate (L1 + L2) to those routes. The estimate combines Unicode CLDR 49 language shares with UN World Population Prospects 2024 population data; CLDR shares are not a global census, and language/dialect boundaries vary by source.
  - **Tier 1 (13 locales / 12 AdSense entries):** `en`, `es-419`, `es-ES`, `de`, `ja`, `fr`, `pt-BR`, `pt-PT`, `it`, `nl`, `ko`, `zh-Hans`, `zh-Hant`
  - **Tier 2 (12 AdSense locales):** `sv`, `nb`, `da`, `fi`, `pl`, `cs`, `he`, `el`, `hu`, `ro`, `sk`, `ca`
  - **Tier 3 (26 AdSense locales):** `ar`, `id`, `vi`, `tr`, `th`, `ru`, `uk`, `fil`, `ms`, `hi`, `bn`, `ta`, `te`, `mr`, `gu`, `kn`, `ml`, `pa`, `ur`, `bg`, `hr`, `sr-Latn`, `sl`, `lt`, `lv`, `et`
  - **Tier 4 (71 non-AdSense locale routes):** 35 prior long-tail routes plus 36 routes added for languages in the speaker ranking.
- **Route preservation:** existing locale IDs remain available, so the site has 122 locale routes for 86 ranked language targets. Regional and script variants remain separate URLs.
- **No untranslated or duplicate pages:** a published game's localized copy emits that game's route, sitemap entry and reciprocal `hreflang` alternate. Full directory and category hubs require `src/i18n/ui/<locale-id>.json` and `src/i18n/categories/<locale-id>.json`; all 122 current route locales have both packs as machine-drafts. A future locale without those packs gets a small translated index page for each published game route.
- **Reciprocal `hreflang`:** `catalog.ts` tracks `localesForPath(path)` so every page and sitemap entry references only locales that exist for that route, plus `x-default` pointing to `en`.
- **Footer language links:** directory and game pages render direct anchors in the footer to the same path in each available locale. The header has no language dropdown; reciprocal `hreflang` remains the search signal.
- **No cross-locale client JavaScript:** Astro passes only the active locale's game UI dictionary into each hydrated game island. Adding a locale adds no bytes to other locales' bundles.
- **AdSense isolation:** every page emits `data-adsense="eligible"` (Tiers 1–3) or `data-adsense="excluded"` (Tier 4). `scripts/verify.mjs` enforces that Tier 4 pages never include AdSense scripts. No game page loads ads until the self-hosted ads decision in [the strategy](STRATEGY.md#distribution-five-channel-groups-one-owned-home) is made.
- **Games first for locales:** 271 registry ideas are almost text-free. Localize their titles, rules, FAQs and URLs before word games, which need native word lists and review per language.

## 2. Game taxonomy

`src/lib/categories.ts` defines these twelve categories. They mirror the [idea registry](GAME_REGISTRY.md#ideas-by-category-and-tier):

| Slug          | Registry category              | Ideas |
| ------------- | ------------------------------ | ----: |
| `logic`       | Logic & Grid Puzzles           |    60 |
| `two-player`  | 2-Player Same-Screen           |    45 |
| `skill-tests` | Skill Benchmarks & Micro-Tests |    45 |
| `word`        | Word, Language & Trivia        |    45 |
| `party`       | Party & Pass-and-Play          |    45 |
| `arcade`      | 1-Tap Casual & Arcade          |    45 |
| `daily`       | Daily Niche Puzzles            |    45 |
| `solitaire`   | Classic Card & Tile Solitaire  |    45 |
| `idle`        | Micro-Incremental & Simulators |    35 |
| `sorting`     | Sorting, Cozy & Low-Stress     |    35 |
| `board`       | Board & Tabletop vs AI         |    35 |
| `challenges`  | Async URL Challenges & Niche   |    20 |

- Category hubs are emitted only when they contain at least one published game in that locale.
- `daily` is the one category a game joins by feature: set `dailyIn` in `meta.ts` (`'all'`, or the locales with a daily puzzle) and the game is on that page and in its own category. Such a game must open today's puzzle at `#daily` and keep its run of days where `dailyStatus()` in `src/lib/game/daily-status.ts` reads it; `tests/daily-status.test.ts` and `tests/daily-puzzles.spec.ts` check this.
- `tags` in `meta.ts` drive `relatedGames()` internal links without creating thin tag archive URLs. Games that share no category or tag rank last and only fill free slots, so every game page links to up to six others; `scripts/verify.mjs` checks this. Useful game tags: `same-screen`, `pass-and-play`, `link-challenge`, `daily`, `no-text`, `vs-computer`, `timed`.

## 3. Game anatomy

Each game is self-contained under `src/apps/<slug>/` and auto-discovered when its manifest has `kind: 'game'`, so legacy utilities and new game drafts do not become published game routes by accident.

```text
src/apps/<slug>/
├── meta.ts            # kind: game, published, translationStatus, category, tags, order, icon
├── DESIGN.md          # Unique palette, type, board style, motion, full-screen and accessibility
├── locales/
│   ├── en.json        # Title, rules, how to play, worked example, FAQs, UI strings
│   ├── vi.json
│   └── <locale>.json
├── View.astro         # Static rules and FAQ HTML + the hydration boundary
├── App.tsx            # Game shell: screens, input, rendering
├── rules.ts           # Pure rules engine: state, legal moves, scoring, win check (unit-tested, reused by MCP)
├── ai.ts              # Optional computer opponent, bounded in time; move to a worker if it can block input
└── content/           # Optional word lists or daily puzzles, with source and licence recorded
```

Keep `rules.ts` free of DOM, timers and randomness that is not seeded. The view, the MCP tool and the tests all call the same functions.

## 4. Shared game kit

The shared kit lives under `src/lib/game/`. The modules marked as implemented exist; the other modules remain planned. Each module must stay small, documented and unit-tested. Import only what a game uses.

| Module                   | Responsibility                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rng.ts`                 | Seeded PRNG with a versioned algorithm. The same seed must produce the same board in every future release, or link challenges and daily puzzles break.                                                                                                                                                                                            |
| `link-state.ts`          | **Implemented:** encode and decode small JSON state in a versioned URL fragment with `fflate` compression, base64url, an 8 KB uncompressed bound and strict game-level shape validation. G482 uses it. Contents are readable by anyone who has the link.                                                                                          |
| `daily.ts`               | Puzzle of the day from the date in a declared time zone and a seed, with no server. Document when the day rolls over.                                                                                                                                                                                                                             |
| `pass-and-play.tsx`      | **Implemented:** renders no private card during handoff, mounts one card only after a reveal action, and supports G151's same-phone hidden-word flow.                                                                                                                                                                                             |
| `use-game-fullscreen.ts` | Native Fullscreen API with Escape exit and a CSS viewport fallback when the browser denies it.                                                                                                                                                                                                                                                    |
| `split-screen.tsx`       | Two-player layout on one phone: the top half rotated 180°, independent multi-touch per half, no accidental scrolling or zoom.                                                                                                                                                                                                                     |
| `share.ts`               | **Implemented:** spoiler-free result text (emoji grid, score, link) through the Web Share API, with a copy fallback.                                                                                                                                                                                                                              |
| `wake-lock.ts`           | Keep the screen awake during timed or party rounds; release on pause and when the page is hidden.                                                                                                                                                                                                                                                 |
| `early-taps.ts`          | **Implemented:** remembers buttons tapped before the game has loaded and plays them once its first state is on screen. Call `useEarlyTaps()` in every game; `data-early-tap="repeat"` counts every tap and `data-early-tap="ignore"` never plays one late.                                                                                        |
| `next-games.tsx`         | **Implemented:** up to two links to other games, shown inside the game when a round ends. Set `playableIn` in `meta.ts` for a game that needs one language. Render `<NextGames label={ui.relatedGames} games={next} />` last in the finished view of every game. It ignores taps for 0.7 s, so a tap meant for the round does not leave the page. |
| `platform.ts`            | Four game-facing calls: `gameReady()`, `gameplayStart()`, `gameplayStop()`, `showAd(type)`. Implemented with a no-op self-hosted default. A target wrapper can provide `globalThis.__LUMI_GAME_PLATFORM__` before game code loads.                                                                                                                |
| `storage.ts`             | Versioned local saves under `lumi.webgames.<slug>.`: best scores, streaks, settings. Nothing is sent anywhere.                                                                                                                                                                                                                                    |

## 5. Rendering, input and performance

- **Rendering:** DOM and SVG for boards, cards and grids, which are accessible, crisp and cheap. Canvas 2D for physics, flicking and many moving sprites. Add a game engine only when a specific game needs one, lazy-loaded on that route ([client libraries](CLIENT_LIBRARIES.md#game-work)).
- **Input:** Pointer Events for touch, mouse and pen; `touch-action` set on the play area; targets of at least 44 × 44 CSS pixels; keyboard play wherever the mechanic allows it; one-handed portrait layout by default.
- **Motion and sound:** respect `prefers-reduced-motion`. Sound is off until the player turns it on, and starts only after a user gesture.
- **Budgets:** first interaction in under two seconds on a mid-range phone; initial transfer under 3 MB per game; no layout shift while the board loads. `scripts/verify.mjs` enforces a 500 KB initial JavaScript ceiling and 3 MB initial transfer ceiling for every published game route.
- **Loading:** `scripts/pack.mjs` lists every script an island needs as `modulepreload` in the page head, and `scripts/verify.mjs` fails when one is missing.
- **Styles:** one page file renders every game, so Astro links every game's `game.css` on every page. The build records which stylesheet belongs to which game (`scripts/game-styles.mjs`), `scripts/pack.mjs` drops the others, and `scripts/verify.mjs` fails when a page loads another game's styles. A game must therefore style everything it shows, including shared parts such as the pass-and-play cover. `npm run dev` still loads them all, so check looks on a build.
- **Lifecycle:** pause timers and audio on `visibilitychange`; keep state when the page is backgrounded, because the phone gets passed around.

## 6. Backend levels and builds

- **Level 1, the default:** static pages; state lives in memory, local storage or the URL fragment. No requests carry game state.
- **Level 2, not a primary path:** WebRTC still needs signaling. Public relays avoid operating a broker but add external availability and privacy dependencies; NAT/TURN and backgrounding still need measurement.
- **Level 3, planned and conditional:** a room service on this Worker using Durable Objects for 3–8 phones per room. Hibernation can preserve WebSocket connections while resetting in-memory object state, so room state needs recovery or persistence. It requires the [deployment changes](DEPLOYMENT.md#future-room-service) and is not built until [roadmap phase 4](ROADMAP.md#phase-4--ephemeral-rooms-conditional).
- **Full matchmaking is out of scope at current traffic.** See [the strategy](STRATEGY.md#backend-start-at-zero).
- **Portal builds, not implemented:** a self-contained ZIP exporter and vendor adapters do not exist yet. A target build must meet that platform's bundle format, SDK load order, privacy rules and test process. The game-facing adapter alone does not make one artifact work everywhere. Portal artifacts must not be deployed by this Worker or loaded by self-hosted routes.

## 7. SEO, sitemaps and asset scaling

- **Sitemap index:** `/webgames/sitemap.xml` is a `<sitemapindex>` referencing per-locale sitemaps (`/webgames/sitemaps/<locale-id>.xml`). Each stays well below Google's 50,000-URL / 50 MB limit at 500 entries × 122 locale routes.
- **Structured data (`src/lib/seo.ts`):** game pages emit `WebPage`, `WebApplication` with an accurate `applicationCategory` (`GameApplication` for games), `BreadcrumbList` and `FAQPage`. Hubs emit `CollectionPage`, `ItemList` and `BreadcrumbList`. Never add ratings, reviews or player counts that are not real.
- **OG images (`scripts/pack.mjs`, `scripts/og-text.mjs`):** one 1200×630 PNG per canonical route in English and in each Tier 1–3 language written in Latin, Cyrillic, Chinese, Japanese or Korean letters (`hasOwnOgImage` in `src/lib/model.ts`): 37 languages, 1,258 files and 34 MB on 31 December 2026. The other languages share the English picture: their scripts need letter shaping or right-to-left layout, which the builder does not do, and Tier 4 is left out to bound the file count. At 500 games this is about 19,000 pictures instead of 513, so measure the build time again before a large expansion. The build fails when a character has no font or a text does not fit.
- **Capacity evidence:** the manual workflow run on the 500-game strategy branch passed `npm run test:scale` with 500 synthetic games plus the ten games published at that time across 122 locale targets: 67,833 HTML files, 67,832 canonical URLs and 523 shared OG PNGs in 604.6 seconds ([run 51396332377](https://github.com/RunLumi/web_games/actions/runs/51396332377)). Repeat it with the current twenty games before a large expansion. The fixture uses synthetic copy and does not prove translation quality or production deployment capacity.
- **Production readback:** the main-push workflow after PR #63 read back all 2,074 canonical pages across 122 locales and checked HTTP status, page title, `lang`/`dir`, canonical URL, one analytics disclosure and 122 footer language links on each page ([run 51372580013](https://github.com/RunLumi/web_games/actions/runs/51372580013)). The same check runs after each deployment.
- **RTL and multiple scripts:** `site.css` and `games.css` use CSS logical properties and `[dir="rtl"] .rtl-flip`. Boards that encode direction (for example, the side a player sits on) must be checked in RTL rather than mirrored automatically.

## 8. Adding a game or a locale

- **New game:** `npm run new -- <slug> <category>`. The scaffold accepts the game categories listed above and keeps drafts out of production.
- **Coverage:** `npm run i18n:status`
- **New language:**
  1. Add `src/i18n/ui/<id>.json` and `src/i18n/categories/<id>.json`.
  2. Add `src/apps/<slug>/locales/<id>.json` for each registered locale route. All 86 ranked language targets are included; regional variants and retained long-tail routes remain part of the registry.
  3. Run `npm run verify`, which checks completeness, reciprocal `hreflang`, RTL direction, the AdSense gate and orphan pages.
