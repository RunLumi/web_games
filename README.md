# Lumi Web Games

Small mobile browser games that start in under two seconds, need no sign-in or install, and are built for **1,000 monthly players each without paid marketing**: two players on one phone, pass-and-play party games, challenges sent by link, daily puzzles, skill tests and quick puzzles for portals. The site is static and has no game backend. It is built with Astro, React, Tailwind CSS and strict TypeScript, and served by Cloudflare Workers Static Assets under [runlumi.app/webgames](https://runlumi.app/webgames) in up to 86 locales. Pushes to `main` deploy after verification and browser tests pass.

- **Why and how:** the [2026–2030 strategy](docs/STRATEGY.md) covers the growth engines, backend levels and distribution.
- **What next:** the [roadmap](docs/ROADMAP.md) starts with phase 0 (resetting the copied platform for games) and a first wave of six games.
- **What exists and what is planned:** the [game registry](docs/GAME_REGISTRY.md) summarizes the 500 scored ideas in [idea_registry.csv](docs/idea_registry.csv).

> **Status.** This repository was copied from `web_apps` on 20 December 2026. No game is published yet. The eight utility tools below are inherited, are live at `/webapps`, and are removed before the first `/webgames` deployment.

## Agent access

Every published game will expose its rules engine as an MCP tool. See [docs/MCP.md](docs/MCP.md). The public endpoint is **https://runlumi.app/webgames/mcp** (Streamable HTTP). Use synthetic or non-sensitive data. For local use after `npm ci` on Node 24, use [.mcp.json](.mcp.json) for stdio or `npm run mcp:http` at `http://127.0.0.1:8788/mcp`. Run `npm run test:mcp` to check both transports.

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

## Start a game

```sh
npm run new -- dots-and-boxes productivity
```

This creates `src/apps/dots-and-boxes/` with `meta.ts`, `locales/en.json`, `locales/vi.json`, `View.astro` and `App.tsx`. Add a pure `rules.ts` next to them. Production discovers only entries with `published: true`. Until [roadmap phase 0](docs/ROADMAP.md#phase-0--reset-the-repository-for-games) replaces them, the scaffold accepts only the inherited utility categories. The planned game categories are `logic`, `two-player`, `skill-tests`, `word`, `party`, `arcade`, `daily`, `solitaire`, `idle`, `sorting`, `board` and `challenges` ([taxonomy](docs/ARCHITECTURE.md#2-game-taxonomy)).

| File | Owns |
| --- | --- |
| `meta.ts` | Locale-independent manifest: `published`, `category`, `tags`, `order`, `icon`, optional `schemaCategory` |
| `locales/<lang>.json` | Per-locale SEO and content: name, title, summary, description, how to play, worked example, FAQs and `ui` strings |
| `App.tsx` | Game shell receiving only the active locale's `ui` and `common` props |
| `View.astro` | Static rules and FAQ HTML, and the hydration boundary |
| `rules.ts` | Pure, seeded, unit-tested rules engine shared by the view, tests and the MCP tool |

## 86-locale support and coverage

All 86 target locales (51 AdSense-eligible locales across Tiers 1–3 + 35 AdSense-excluded Tier 4 locales, including 5 RTL languages) are registered in `src/lib/i18n/locales.ts`. Only locales with installed site packs (`src/i18n/ui/<id>.json` and `src/i18n/categories/<id>.json`) and verified app translations emit routes, per-locale sitemaps, and reciprocal `hreflang` alternates.

Check translation progress anytime:

```sh
npm run i18n:status
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the 500-game × 86-locale architecture, the shared game kit, Sitemap Index design, RTL/multi-script typography, and Cloudflare asset budget.

## Inherited tools (to be removed)

| Tool | Category | Working result |
| --- | --- | --- |
| [Image compressor](src/apps/image-compressor) | `images` | JPEG or WebP output, dimensions and size comparison |
| [JSON to CSV](src/apps/json-to-csv) | `developer` | CPU work in a browser worker, nested columns, formula guard and UTF-8 export |
| [Focus timer](src/apps/focus-timer) | `productivity` | Custom work and break intervals, tab countdown and pause |
| [Pour-over coffee](src/apps/pour-over-coffee) | `everyday` | Cumulative scale targets and a timed four-pour recipe |
| [Subtitle shifter](src/apps/subtitle-shifter) | `audio-video` | Millisecond adjustment, zero-time handling and SRT download |
| [CSS box shadow](src/apps/css-box-shadow) | `design` | Live preview, CSS declaration and validated fragment links |
| [Random teams](src/apps/team-generator) | `productivity` | Balanced teams with copy and text export |
| [Running pace](src/apps/running-pace) | `calculators` | Kilometer or mile checkpoints and fractional split CSV |

## Checks

```sh
npm run verify
npm run i18n:status
./node_modules/.bin/playwright install chromium --only-shell
npm run test:e2e
npm run test:scale
```

- `verify` runs Astro diagnostics, Node unit tests, a production build, Sitemap Index & per-locale sitemap validation, reciprocal `hreflang`, RTL/AdSense gate checks, JSON-LD checks, link/asset validation, and a Wrangler dry run.
- `test:scale` builds 500 synthetic entries across 5 diverse locales (`en`, `vi`, `ja` [CJK], `ar` [RTL], `is` [Tier 4 AdSense-excluded]) in a temporary isolated checkout to prove 500-entry multilingual capacity.

Read the [client-library guide](docs/CLIENT_LIBRARIES.md), [game registry](docs/GAME_REGISTRY.md), [architecture](docs/ARCHITECTURE.md), [deployment and rollback](docs/DEPLOYMENT.md), [the roadmap](docs/ROADMAP.md), [the strategy](docs/STRATEGY.md) and [contributor guidance](AGENTS.md). The Lumi marks are owned by CLOUDJET SOLUTIONS PTE. LTD. See the [original notice](public/brand/NOTICE.md). Dependency license notices are bundled at `/webgames/notices.txt`.
