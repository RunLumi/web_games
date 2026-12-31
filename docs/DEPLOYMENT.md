# Cloudflare deployment and rollback

The main RunLumi site has its own Worker on `runlumi.app/*`. This repository configures a separate Worker named `runlumi-web-games`. Only `/webgames/mcp` runs the [public MCP handler](MCP.md) before assets. Other paths retain static routing. Keep the ASSETS and MCP_LIMIT bindings, HTTPS enforcement and disabled Worker observability. Verify a clean GET returns 405 with no-store, then confirm `tools/list` is empty until a game is published. GitHub Actions validates changes and deploys pushes to `main` after validation passes.

| Entry                                                              | Expected behavior                                                         |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `runlumi.app/webgames`                                             | Exact English directory                                                   |
| `runlumi.app/webgames/*`                                           | Games, localized routes, category pages, scoped sitemap and static assets |
| `runlumi.app/webgames/`                                            | Redirect to the no-slash canonical address                                |
| `runlumi.app/webgames/unknown`                                     | Real 404 and noindex                                                      |
| `runlumi.app/`, `/vi`, `/workspace`, `/robots.txt` and other paths | Existing site remains responsible                                         |

Astro uses `base: '/webgames'` and writes to `dist/webgames`. Wrangler serves **dist** so the prefix is retained. The build places `_headers` at the asset root. Keep `html_handling` set to `drop-trailing-slash`. Do not add the root wildcard, a zone-wide custom domain, a SPA fallback or a root service worker.

[Cloudflare matches the full URL and prefers the most specific route](https://developers.cloudflare.com/workers/configuration/routing/routes/#matching-behavior). A query string on the exact entry, for example `/webgames?utm_source=demo`, reaches the parent wildcard. Use the clean directory link or tag a specific game URL. If campaign links to that exact entry are essential, arrange a narrowly scoped redirect on the parent site to strip the query. Avoid `/webgames*` because it would also take sibling paths like `/webgames-old`.

## Before the first deployment

- This checkout configures a separate `runlumi-web-games` Worker for the two `/webgames` routes. Before any production deploy, verify the intended Cloudflare account, current route owners and deployed Worker version; this repository does not prove those external facts.
- Verify the eight inherited utility manifests remain excluded from the game catalog ([roadmap phase 0](ROADMAP.md#phase-0--reset-the-repository-for-games)). Their live `/webapps` routes must not be duplicated under `/webgames`.
- After each deployment, the workflow runs `npm run verify:live`. It reads back every canonical directory, category and game page generated for the active locales and checks for HTTP 200, a non-empty title, matching `lang`/`dir`, canonical URL, exactly one analytics disclosure, and the complete footer language list. The earlier production smoke test separately checks the English directory, sitemap index, a real 404, and MCP's 405 boundary. Browser rounds remain covered in Playwright against the preview worker; real-device playtests still need people.

## Portal builds

This repository does not yet have a game ZIP exporter or vendor SDK adapters. Do not describe a portal target as ready until its artifact has been built and tested against that platform's current requirements. Later exports must be separate artifacts, uploaded manually or by a separately reviewed job; this Worker never deploys them. They must not load anything from `runlumi.app` at runtime. Self-hosted pages keep `frame-ancestors` blocking, so portals host their own copy instead of framing the site. See the [distribution plan](DISTRIBUTION.md).

## Future room service

Not built; see [roadmap phase 4](ROADMAP.md#phase-4--ephemeral-rooms-conditional). Adding one would change this Worker's surface, and it needs explicit approval before release:

- a Durable Objects binding and migration in `wrangler.jsonc`;
- a narrow `run_worker_first` path, for example `/webgames/rooms/*`, alongside `/webgames/mcp`;
- WebSocket upgrades only on that path, room time-to-live and per-IP room-creation limits through the existing rate-limit binding pattern;
- room-state recovery across Durable Object hibernation or restart, with hidden information kept server-side until reveal;
- no logging of room payloads, chat or player names.

Check the plan's Durable Objects pricing and limits before release, and record the measured cost per thousand rooms.

## GitHub Actions

Configure repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` before enabling the production workflow. Use an API token scoped to the RunLumi account and `runlumi.app` zone with the permissions needed to deploy Workers and edit Worker routes. Pull requests run checks without deployment credentials. Pushes to `main` and manual runs on `main` deploy only after verification and Playwright pass. Production deployments are serialized. Check the [Actions runs](https://github.com/RunLumi/web_games/actions/workflows/verify.yml) for the verification and deployment results. After rotating the token, update the GitHub secret before the next deployment.

## IndexNow

After a deploy, the workflow tells IndexNow search engines (Bing, Yandex, Seznam, Naver and others; not Google) which pages changed. [`scripts/indexnow.mjs`](../scripts/indexnow.mjs) compares the built pages with the live ones before `wrangler deploy` and sends the new, changed and removed URLs afterwards. Pages that could not be sent stay on a list in the GitHub Actions cache and go out with the next deploy; when that list is missing (the first run, or after GitHub drops a cache unused for 7 days) every page is sent. The key file in `public/` is public by design and covers URLs below `/webgames/` only, so the `/webgames` hub is left to normal crawling. A failure prints a warning and does not fail the deploy. A manual `npm run deploy` sends nothing.

## First launch

1. In the intended Cloudflare account, check that the apex record is proxied, the zone is active and neither of the two specific routes is already assigned. Save the current route owners and version IDs. Check if any parent service worker, analytics injection, access policy or redirect affects the namespace.
2. In an authenticated checkout run `npm ci`, `npm run verify` and `npm run test:e2e`. The preview and dry run need no production credentials. Use `./node_modules/.bin/wrangler login` for an authorized interactive release. Keep tokens out of the repo and client code.
3. Run `npm run deploy` only for an approved production release. This runs verification again, then deploys this Worker and the two routes. Record the version ID. The paths-in-assets Wrangler warning is expected with this directory layout.
4. Confirm the directory in both languages, reach the sitemap and verify unknown game paths return 404. Confirm the existing homepage and unrelated routes are unchanged. Check that game state stays client-side and the self-hosted game routes load no portal SDK.
5. Once live, link the directory from the main site's English and Vietnamese navigation and submit the sitemap to the corresponding Search Console property. Any root robots or parent site changes belong to the existing site owner. These steps are outside this repository.

```sh
curl -I https://runlumi.app/webgames
curl -I https://runlumi.app/webgames/vi
curl -I https://runlumi.app/webgames/sitemap.xml
curl -I https://runlumi.app/webgames/does-not-exist
curl -I https://runlumi.app/
```

## Rollback

For a content regression, restore the prior recorded version of `runlumi-web-games` in Cloudflare and test both locales. A version rollback alone cannot undo route changes. For a routing regression, restore just the two prior route assignments. If both paths were new, removing only these two assignments hands traffic back to the existing wildcard. Keep the parent Worker untouched.

## Privacy boundaries

Paths on the same origin share browser storage and some credentials. Keep game state in memory and use versioned, namespaced keys for preferences. Every public `/webgames/` route loads its documented Google Analytics pageview script; it skips visits sending Global Privacy Control or Do Not Track, omits query and fragment values, and does not send game state. Google Signals and ad personalization are disabled. The Astro page CSP and Worker header allow the Google Analytics loader and collection endpoints while excluding Google Ads collection endpoints. Every response outside `/webgames/_astro/` uses `no-transform` so Cloudflare does not inject a second browser analytics beacon that the site does not disclose. That directive also turns off compression, so the hashed scripts and styles in `/webgames/_astro/` detach it (`! Cache-Control` in `scripts/headers`). They are fresh for an hour and then revalidated in the background, not `immutable`, because the same rule applies to the 404 for a file that is briefly missing during a deploy. Do not load portal SDKs into game code, load arbitrary HTML, read parent-site data or send game state to same-origin APIs. The site's content policy includes Astro script hashes, allows local fonts, styles, workers and image previews, and blocks framing. Hosting still involves ordinary request metadata. Avoid claims of anonymity or guaranteed offline relaunch.

References include [Astro base paths](https://docs.astro.build/en/reference/configuration-reference/#base), [Astro CSP configuration](https://docs.astro.build/en/reference/configuration-reference/#securitycsp), [Google Tag Platform CSP guidance](https://developers.google.com/tag-platform/security/guides/csp), [Cloudflare Web Analytics injection guidance](https://developers.cloudflare.com/web-analytics/faq/), [Cloudflare HTML handling](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/) and [headers](https://developers.cloudflare.com/workers/static-assets/headers/).
