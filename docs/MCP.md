# Run Lumi Web Games from an agent

An agent can call the same pure rules a browser game uses without scripting a browser. Browser play never depends on MCP.

## Current status

No game is published, so both local transports and the public Worker currently advertise **zero game tools**. The `lumi://web-games/examples` resource returns an empty JSON object. The inherited utility source is not exposed through MCP.

When a game is published, its exact slug can become an MCP tool backed by the same pure `rules.ts` used in the browser. A tool may generate a seeded board or link, validate a move or solution, or suggest a bounded computer move. It must not reveal hidden information or today's answer unless the caller explicitly asks to solve it.

## Connect

### Public HTTPS

Connect a Streamable HTTP client to **https://runlumi.app/webgames/mcp**. No key or account is required. Opening the URL in a browser returns HTTP 405 with a usage notice. Use a clean URL and send one JSON-RPC message per POST. Do not put inputs in query strings.

```json
{"mcpServers":{"lumi-public":{"url":"https://runlumi.app/webgames/mcp"}}}
```

**Only send approved, non-sensitive inputs.** Requests leave your device. Cloudflare processes them and uses the connecting IP for rate limiting. The handler has no persistent session, user storage or payload logs. Responses specify no-store. This does not guarantee zero retention by infrastructure or your AI provider. The browser apps never call this endpoint.

The public handler accepts JSON requests up to 1 MiB and rate-limits by connecting IP. There are no published game tools or game payloads yet. Recheck the limits and platform policy before adding the first remote rules call.

### Local execution

From the repository root with Node 24, run `npm ci` including dev dependencies. Choose one transport.

- **Stdio** — use the project [.mcp.json](../.mcp.json) with a client that launches from this directory. For clients with another working directory use the absolute path to `mcp/stdio.ts` in `args`. Launch Node directly or use `npm run --silent mcp` to keep stdout clean.
- **Streamable HTTP** — run `npm run mcp:http`, then connect a native client to `http://127.0.0.1:8788/mcp`. Stop with Ctrl-C. The endpoint accepts JSON POST requests up to 28 MB. It rejects browser Origin headers and other Host values. Any local process can call it. Prefer stdio on shared machines.

Both options above run on your device. Never expose this unauthenticated listener through a tunnel. The server accepts inline content only and does not fetch URLs, open user paths or save outputs. Your agent client may send content to a provider or log tool calls. Check its settings before using sensitive data.

## First call

Initialize an MCP client and call `tools/list`. It returns an empty list until a game is published. Read `lumi://web-games/examples` for the current example object (`{}`). Do not treat the absence of tools as a transport failure.

## Release gate

Run `npm run test:mcp` for a fast check. `npm test` runs [the same transport suite](../tests/mcp.test.ts). The tests currently confirm that both local transports return no tools and an empty examples resource. `tests/mcp.spec.ts` checks the public Worker’s privacy headers and request rejection. When the first game is published, add its useful result, boundary and invalid-input cases to both local transports and the Worker test. Keep MCP SDK imports outside browser bundles.
