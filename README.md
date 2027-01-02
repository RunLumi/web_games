# Lumi Web Games

Lumi Web Games is building toward **500 distinct, excellent mobile browser games** that start in under two seconds, need no sign-in or install, and aim for **1,000 monthly players each without paid marketing**. The current catalog has forty-three published games; the registry's 500 scored rows are ideas. The site supports the 86 largest speaker-ranked languages across 122 locale routes under [runlumi.app/webgames](https://runlumi.app/webgames), with a static Astro, React and Tailwind CSS stack and no game backend. Pushes to `main` deploy after verification and browser tests pass.

- **Why and how:** the [2026–2030 strategy](docs/STRATEGY.md) covers the growth engines and backend levels; the [distribution plan](docs/DISTRIBUTION.md) covers five channel groups and their gates.
- **What next:** the [roadmap](docs/ROADMAP.md) records the completed first wave and the quality gates for growing the catalog to 500 games.
- **What exists and what is planned:** the [game registry](docs/GAME_REGISTRY.md) summarizes the 500 scored ideas in [idea_registry.csv](docs/idea_registry.csv).

> **Status.** The six Phase 1 pilots are Dots and Boxes (against the computer, on one phone or by link), a 60-second mental-math sprint, a word grouping game with ready and custom puzzles, Secret Word Party, Trap the Cat Hex Puzzle and Vietnamese Daily Word Guess. Gomoku (cờ caro), ultimate tic-tac-toe, four in a row, Reversi, Mancala, checkers, nine men's morris, sea battle, the Schulte table, backgammon, sea battle solitaire (Bimaru), sequence memory, Minesweeper, Mobile Aim Trainer, Perfect Circle, Chinese Checkers, Nonogram, Hashi, Kakuro, Code Breaker, Star Battle, Futoshiki, Binary Puzzle, Killer Sudoku, Jigsaw Sudoku, Number Path, Word Search, Crossword Maker, Tents and Trees, Sliding Number Puzzle, Sliding Block Puzzle, Snakes and Ladders, Bingo and How Well Do You Know Me bring the published catalog to forty. All forty have machine-draft copy in all 122 locale routes (Binary Puzzle, Killer Sudoku, Jigsaw Sudoku, Number Path, Word Search, Crossword Maker, Tents and Trees, Sliding Number Puzzle, Sliding Block Puzzle, Snakes and Ladders, Bingo and How Well Do You Know Me in all but Vietnamese); these routes cover the adopted top 86 by total speaker estimate and preserve the former locale URLs. The full directory, category and game copy has machine-draft packs for all 122 routes. The main workflow after PR #59 passed the 1,952-page production readback of the first nine games. Native translation and Vietnamese word-list review, plus five unassisted real-phone plays per game, remain open. The eight inherited utility source folders stay out of game routes and MCP; their routes remain in `/webapps`.

## Agent access

Each published game exposes its rules engine as an MCP tool. See [docs/MCP.md](docs/MCP.md). The public endpoint is **https://runlumi.app/webgames/mcp** (Streamable HTTP). Use synthetic or non-sensitive data. For local use after `npm ci` on Node 24, use [.mcp.json](.mcp.json) for stdio or `npm run mcp:http` at `http://127.0.0.1:8788/mcp`. Run `npm run test:mcp` to check both transports.

## Run locally

Use Node 24 and the committed npm lockfile.

```sh
npm ci
npm run dev
```

Open [localhost:4321/webgames](http://localhost:4321/webgames) or [the Vietnamese directory](http://localhost:4321/webgames/vi). Astro dev includes drafts. To check redirects, production metadata, previews, sitemaps, and headers, use the production build:

```sh
npm run verify
npm run preview
```

Open [127.0.0.1:8787/webgames](http://127.0.0.1:8787/webgames). Stop the preview before running Playwright, which launches its own local Worker.

## Create a game draft

```sh
npm run new -- new-arcade-game arcade
```

This creates `src/apps/new-arcade-game/` with a unique `DESIGN.md` template, full-screen UI hook, game manifest, shell and locale stubs for all 122 registered locale routes. The manifest is marked `kind: 'game'`, `published: false`, and `translationStatus: 'machine-draft'`. Define the game's own visual system, add a pure `rules.ts`, complete and test every locale, then set `published: true`. The 12 game categories are listed in the [architecture](docs/ARCHITECTURE.md#2-game-taxonomy).

| File                  | Owns                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `DESIGN.md`           | A distinct visual system for this game: palette, type, board, motion, full-screen and accessibility                                           |
| `meta.ts`             | Locale-independent manifest: `kind: 'game'`, `published`, `translationStatus`, `category`, `tags`, `order`, `icon`, optional `schemaCategory` |
| `locales/<lang>.json` | Per-locale SEO and content: name, title, summary, description, how to play, worked example, FAQs and `ui` strings                             |
| `App.tsx`             | Game shell receiving the active locale's UI, including full-screen controls                                                                   |
| `View.astro`          | Static rules and FAQ HTML, and the hydration boundary                                                                                         |
| `rules.ts`            | Pure, seeded, unit-tested rules engine shared by the view, tests and the MCP tool                                                             |

## 86 ranked languages and 122 locale routes

The adopted public 2026 ranking estimates total speakers (L1+L2) using Unicode CLDR 49 language shares and UN World Population Prospects 2024 population estimates. Its 86 language targets are recorded in `src/lib/i18n/top-speaker-languages-2026.ts`. To preserve existing search URLs, the locale registry has 122 route IDs: 51 AdSense-eligible routes across Tiers 1–3 and 71 AdSense-excluded Tier 4 routes, including regional/script variants and retained long-tail languages. Game, directory, and category copy has complete machine-draft packs for all 122 routes. Human tester review remains open; there are no untranslated fallbacks.

Check translation progress anytime:

```sh
npm run i18n:status
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the 500-game × 122-route architecture, the shared game kit, Sitemap Index design, RTL/multi-script typography, and Cloudflare asset budget.

## Legacy source

Eight inherited utility folders remain in `src/apps/` for reversible migration work. Their manifests do not include `kind: 'game'`, so they are excluded from both development and production game routes. The original utility routes remain under `/webapps`.

## Checks

```sh
npm run verify
npm run i18n:status
./node_modules/.bin/playwright install chromium --only-shell
npm run test:e2e
npm run test:scale
```

- `verify` runs Astro diagnostics, Node unit tests, a production build, Sitemap Index & per-locale sitemap validation, reciprocal `hreflang`, RTL/AdSense gate checks, JSON-LD checks, link/asset validation, and a Wrangler dry run.
- `verify:live` runs after a production deploy and reads back every generated canonical page, checking HTTP status, title, locale/direction, canonical URL, analytics disclosure and footer language links.
- `test:scale` builds 500 synthetic games plus the published games across all 122 registered locale routes in a temporary isolated checkout. Its synthetic copy checks routing and layout structure, not translation quality or deployment-plan capacity.

Read the [client-library guide](docs/CLIENT_LIBRARIES.md), [game registry](docs/GAME_REGISTRY.md), [architecture](docs/ARCHITECTURE.md), [deployment and rollback](docs/DEPLOYMENT.md), [the roadmap](docs/ROADMAP.md), [the strategy](docs/STRATEGY.md) and [contributor guidance](AGENTS.md). The Lumi marks are owned by CLOUDJET SOLUTIONS PTE. LTD. See the [original notice](public/brand/NOTICE.md). Dependency license notices are bundled at `/webgames/notices.txt`.
