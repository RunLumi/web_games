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

- G107 Dots and Boxes is a same-phone, pass-and-play game with a pure, tested rules engine. The browser and MCP tool use the same move rules.
- The game has a distinct Paper Arcade `DESIGN.md`, icon-led score/action UI, native full-screen mode, Escape exit and a CSS viewport fallback. The scaffold includes the shared full-screen hook and a per-game design template; the verifier rejects a published game without both.
- The game has explicit machine-draft copy in all 86 locale files, including the full-screen label. Full site UI packs remain EN/VI; the other locales get a small localized game index. Native language review is still pending.
- The landing privacy notice now appears once and stays centered. Captured and inspected desktop landing and 320 px game screenshots; the game board fits without horizontal overflow, and the rendered state matched one move.
- Captured and inspected the 1771 px landing view and the full-screen game view; full screen enlarges the grid without changing game state.
- Local Astro check/build plus pack and route verification passed with the installed Node 22 CLI wrapper. This machine's Node 24 binary cannot load the signed macOS Rollup binding; the supported Node 24 CI run remains the authoritative check.
- `npm test` passed all 20 tests under Node 24. `npm run test:e2e` passed all 11 browser tests under Node 24 with the installed Chrome browser. `scripts/verify.mjs` passed for 174 canonical URLs across all 86 locales.
- `npm run i18n:status` reports 1 game with 86/86 complete game locale packs and 2/86 full site UI packs.
- The Wrangler deployment dry-run passed: 573 files read, 1,427.26 KiB upload, 244.44 KiB gzip.
- PR #8 merged as `53d577a`. The clean Node 24 main workflow passed verify, E2E, deploy and production smoke tests.
- The synthetic scale workflow found duplicate descriptions on paginated category pages. The route builder now appends the localized page suffix. The rerun passed: 501 games including the real game, 46,956 canonical URLs, 46,957 HTML pages and 514 shared OG images in 192.2 seconds.
- Direct live readback confirmed `/webgames` returns 200 with exactly one landing privacy notice, and the English and Arabic game routes return 200 with full-screen controls. The local checkout is synced to merged `main`.

## Remaining

- Five unassisted real-phone playtests and native review of the 86 machine drafts remain open. Do not report either as complete from browser automation.
- The other first-wave games, portal exporter, vendor SDK adapters and external submissions are not implemented. Production status should be checked after the merge workflow.
- Legacy utility source and dependencies remain in the checkout. Their routes and MCP tools stay excluded; physical cleanup remains blocked by the earlier approval review.

## 2026-12-21 — G216 release and continuation

- Added G216 Mental Math Sprint with an original Pulse Club design, 86 machine-draft locale packs, seeded rules, a privacy-safe MCP tool, keyboard play, and full-screen support.
- Adjusted the phone layout after screenshot review: the Start button is visible at 320 × 640. Keyboard focus now survives answer changes and round restarts; correct and wrong answers use check/cross icons as well as color.
- PR #12 merged as `19ad8cf`. Main verification, browser tests, deploy, and production smoke test all passed.
- Local checks passed: `npm run verify`, 13 Playwright tests, and a 502-game × 86-locale scale run (47,043 HTML files and 47,042 canonical URLs).
- Production readback passed for all 174 directory/game routes, MCP `tools/list`, seeded question, explicit answer check, examples resource, and a full browser round at 320 × 640. The Start action was visible at 574.875 px.
- Next planned pilot: G482 custom word-group challenge by link. It tests the zero-backend async URL-state path from the strategy.
- PR #13 merged as `0172be1`. Main CI, deploy, and smoke test passed. Production readback passed for all 260 directory/game routes, MCP tools/list and examples, and a live synthetic puzzle creation/solve round; the answer remained out of active DOM state and network requests.
- Remaining across the project: native review of machine-draft translations, five unassisted phone playtests per pilot, three Phase 1 pilots (G151, G093, G479), and portal-specific exports/submissions.

## G482 — custom word-group link challenge

- Started `word-group-maker` from synced `main` to test the strategy's 0-backend async URL-state path. The creator supplies all words; there is no built-in word list or user database.
- Added a versioned, compressed URL-state codec with 8 KB uncompressed and 12,000-character fragment limits. Codec tests cover Unicode, malformed versions/base64/JSON, oversize input, and decompression bounds.
- Added seeded 4 × 4 grouping rules and tests for deterministic shuffle, correct groups, mistakes, win/loss, selection, and invalid author input.
- Wrote the English and Vietnamese copy and the distinct Puzzle Post design. Two workers completed the other 84 machine-draft locale packs in separate file ranges; the 86-pack test confirms exact UI-key coverage and no English name/summary fallbacks.
- Context7 quota was exhausted for `fflate`; inspected the pinned 0.8.4 package README and type declarations locally and verified the bounded decode API in Node 24.
- Implemented the creator form and solver, compressed fragment sharing, a clear answer-in-link disclosure, and MCP validation/guess checks. The active solver text state omits hidden group answers; terminal states reveal them.
- `npm run verify` passes with 37 unit/MCP tests, 350 canonical URLs across 86 locales and a 1,437.24 KiB Wrangler dry run. `npm run test:e2e` passes 15 tests, including share-link open in a fresh page, no answer in active DOM/state, clipboard fallback, 320 × 640 first input, full-screen and all 86 game routes.
- `npm run format` completed; unrelated formatting-only changes were restored. The final `npm run test:scale` passed with 500 synthetic games plus three real games: 47,128 canonical URLs, 47,129 HTML files and 516 shared OG images in 160.3 seconds.
- Inspected Puzzle Post screenshots at 320 × 640 for the maker, mixed board, selected tile, full-screen board and solved result. The full-screen 4 × 4 board and check button fit the viewport; no page errors were recorded.
- The `develop-web-game` Playwright client captured the seeded solver state; the state output showed one selected visible word and no errors. A temporary loader pointed the skill client to the project Playwright package and installed Chrome because the managed browser cache was incomplete.
- G482 production checks passed: all 260 routes, MCP validation/check/examples, first input at 320 × 640, and a live answer-safe shared-puzzle round.
- Next planned pilot: G151 pass-and-play hidden-word party game; keep role/card DOM private behind the handoff screen. Native word-pair review remains pending.
- Remaining: native translation review and five unassisted phone playtests per pilot, plus G151, G093, G479, portal exporter, and provider submissions.

## G151 — Secret Word Party release candidate

- Added G151 as a same-phone, 3–8 player hidden-word party game. It uses seeded pure rules, an explicit player-at-a-time privacy screen, a final reveal, no accounts, no game backend, and no URL or storage state.
- Added the distinct Lantern Room design and responsive full-screen UI. The pass screen now uses a closed-eye icon, current player number and one reveal action; private cards unmount on handoff and when the page is backgrounded.
- Added 86 locale packs, all marked machine-draft. A structural sweep found and corrected malformed or English fallback control labels in Finnish, German, Bengali, Malayalam, Kazakh, Estonian, Hungarian and Odia; removed unused split handoff fragments from all packs. Native review remains open.
- Added an MCP tool that prepares a bounded deal without assignments and reveals only a requested player card; both local transports and the public Worker test cover it.
- Updated the catalog, route, MCP, strategy and distribution docs for the fourth game. Browser coverage now checks the 3-player lower boundary, private handoff state, background hiding, final reveal, full-screen Escape, all 86 locale routes and 320/375/768/1440 px layouts.
- Hosted browser runs found the setup action at 805 px, then 726 px, on a 320 × 640 screen. Removed mobile setup centering and tightened spacing; the final run passed with the action inside the viewport.
- `npm test` passed all 41 tests. `tsc --noEmit --ignoreDeprecations 6.0` passed. `npm run i18n:status` reports four games with 86/86 packs each.
- Hosted verify passed with 438 canonical URLs across 86 locales, a 1,442.19 KiB Wrangler dry run and 17 browser tests. The hosted scale run passed with 500 synthetic games plus four real games: 47,214 canonical URLs, 47,215 HTML pages and 517 shared OG images in 271 seconds.
- Local Astro check/build and Playwright cannot run in this checkout: the installed Node 24 app runtime cannot load the local macOS Rolldown binding; the default Node 22 runtime is below Astro's supported version. Hosted CI provided the build and browser evidence.
- Real-phone playtests and native review of all machine drafts are still pending. G093, G479, portal exports and provider submissions remain after this release.
