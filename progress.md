Original prompt: upgrade [web_games](web_games/) the whole repo into new strategy and double check everything until everything is done

## Work log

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

- The adapter and five-group distribution plan are implemented.
- `npm run verify`, `npm run test:e2e`, `npm run test:scale`, and `npm run i18n:status` were run under Node 24.
- Captured and inspected English and Vietnamese directory screenshots after aligning the landing privacy note.
- Verified the draft scaffold creates exactly 86 locale files and records `translationStatus: 'machine-draft'`.

## Remaining

- There are still zero actual games and only English/Vietnamese site packs. New game drafts now have 86 locale stubs; the 84 additional site packs and game copy still need machine translation. The 86-locale scale fixture uses synthetic copy; it proves route/build capacity, not translation quality.
- No actual games, portal exporter, vendor SDK adapters, external submissions, or production deployment exist yet.
- Legacy utility source and its dependencies remain in the checkout. The game routes and MCP surface exclude those utilities; physical cleanup was blocked by the approval reviewer.
