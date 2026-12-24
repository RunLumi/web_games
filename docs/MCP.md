# Run Lumi Web Games from an agent

An agent can call the same pure rules a browser game uses without scripting a browser. Browser play never depends on MCP.

## Current status

The published game surface advertises twenty-one tools. `dots-and-boxes` replays a bounded move list through the pure rules and returns the board and scores. `mental-math-sprint` generates a seeded question without revealing its answer, or checks a caller-supplied answer. `word-group-maker` validates a creator-supplied puzzle or checks an explicit four-word guess without returning the puzzle answer. `secret-word-party` prepares a bounded round without returning assignments, or returns one requested player's card after an explicit reveal request; `imposterMode` gives the undercover player a similar word, a hint or an empty word. `hex-path-blocker` creates a seeded hex board, with starting walls that always leave a winning play, or replays bounded blocks through the same pathfinding rules used in the browser. `vietnamese-daily-word-guess` starts or replays a UTC daily round, checks a guess without exposing the active answer in its response, and reveals it after a terminal round or an explicit `solve` action. Its bank and deterministic daily order are public client data, so it is not an anti-cheat boundary. The `lumi://web-games/examples` resource contains an example for each tool. Inherited utility source is not exposed through MCP. `gomoku` replays a bounded move list under either five-in-a-row rule, or suggests a move at the easy or medium level; the slower hard level stays in the browser. `ultimate-tic-tac-toe` works the same way on nine small boards and also returns the board the next move must go to. `four-in-a-row` takes columns instead of squares, on a standard or a large board. `reversi` also returns the scores, the legal moves and a missed turn, on an 8 × 8 or a 6 × 6 board. `mancala` replays a list of pits with the capture or the avalanche rule and returns every pit, both stores and the legal moves, or suggests a pit. `nine-mens-morris` replays steps that place, move or take a piece under four sets of rules and returns the points, the pieces left, what the side to move must do and the legal steps, or suggests one. `sea-battle` suggests a shot from the misses, hits and sunk ships a player has marked, or makes a random legal fleet to copy onto paper, in four sets of rules; it never sees the hidden ships of a running game. `sea-battle-solitaire` makes a one-player ship puzzle with one answer from a seed, checks marks on it and returns the next deduction with its reason; the answer comes only on request. `sequence-memory` makes a sequence of lights from a seed and checks taps against it, forwards or backwards; the sequence comes only on request. `minesweeper` makes a board from a seed that never needs a guess, shows what the player sees and returns the next deduction with its reason; the mines come only on request, and an open square that holds one is refused. `mobile-aim-trainer` generates a seeded 30-target layout or replays bounded normalized taps and returns hits, misses, accuracy and completion; target positions require an explicit `solve`. `perfect-circle` assesses a bounded normalized stroke for radial consistency, closure and angular coverage without storing or sharing its points.

When a game is published, its exact slug can become an MCP tool backed by the same pure `rules.ts` used in the browser. A tool may generate a seeded board or link, validate a move or solution, or suggest a bounded computer move. It must not reveal hidden information or today's answer unless the caller explicitly asks to solve it.

## Connect

### Public HTTPS

Connect a Streamable HTTP client to **https://runlumi.app/webgames/mcp**. No key or account is required. Opening the URL in a browser returns HTTP 405 with a usage notice. Use a clean URL and send one JSON-RPC message per POST. Do not put inputs in query strings.

```json
{ "mcpServers": { "lumi-public": { "url": "https://runlumi.app/webgames/mcp" } } }
```

**Only send approved, non-sensitive inputs.** Requests leave your device. Cloudflare processes them and uses the connecting IP for rate limiting. The handler has no persistent session, user storage or payload logs. Responses specify no-store. This does not guarantee zero retention by infrastructure or your AI provider. The browser apps never call this endpoint.

The public handler accepts JSON requests up to 1 MiB and rate-limits by connecting IP. The rules tool is stateless and does not save game payloads. Recheck the limits and platform policy before adding more remote rules calls.

### Local execution

From the repository root with Node 24, run `npm ci` including dev dependencies. Choose one transport.

- **Stdio** — use the project [.mcp.json](../.mcp.json) with a client that launches from this directory. For clients with another working directory use the absolute path to `mcp/stdio.ts` in `args`. Launch Node directly or use `npm run --silent mcp` to keep stdout clean.
- **Streamable HTTP** — run `npm run mcp:http`, then connect a native client to `http://127.0.0.1:8788/mcp`. Stop with Ctrl-C. The endpoint accepts JSON POST requests up to 28 MB. It rejects browser Origin headers and other Host values. Any local process can call it. Prefer stdio on shared machines.

Both options above run on your device. Never expose this unauthenticated listener through a tunnel. The server accepts inline content only and does not fetch URLs, open user paths or save outputs. Your agent client may send content to a provider or log tool calls. Check its settings before using sensitive data.

## First call

Initialize an MCP client and call `tools/list`. It returns `dots-and-boxes`, `mental-math-sprint`, `word-group-maker`, `secret-word-party`, `hex-path-blocker`, `vietnamese-daily-word-guess`, `gomoku`, `ultimate-tic-tac-toe`, `four-in-a-row`, `reversi`, `mancala`, `checkers`, `nine-mens-morris`, `sea-battle`, `schulte-table`, `backgammon`, `sea-battle-solitaire`, `sequence-memory` and `minesweeper`. Read `lumi://web-games/examples` for a finished one-box round, a synthetic four-group puzzle, a private-party preparation, a hex path move, a daily word round, and suggested gomoku, ultimate tic-tac-toe, four-in-a-row, reversi, mancala, checkers and nine men's morris moves, a sea battle shot, a solved Schulte table, a backgammon step, a one-player ship puzzle and a repeated sequence of lights.

## Release gate

Run `npm run test:mcp` for a fast check. `npm test` runs [the same transport suite](../tests/mcp.test.ts). The tests cover the completed one-box result, invalid moves, a board-size boundary, seeded question output without the answer, explicit answer checks, word-group puzzle validation and guesses, bounded party preparation and explicit player-card reveal, a seeded hex board and simulated block, and daily-word start, hidden active answers, explicit solve and invalid dates, and a won, a blocked, a suggested and four refused gomoku requests, and a won, a suggested and five refused ultimate tic-tac-toe requests, and a won, a suggested, a large-board and five refused four-in-a-row requests, and a won, a suggested, a small-board and six refused reversi requests, and a won, a suggested, an avalanche and seven refused mancala requests, and a won, a suggested, a 10 × 10 and eight refused checkers requests, and a won, a suggested, a small-board and ten refused nine men's morris requests, and a sea battle shot, a fleet, a sunk ship and eight refused sea battle requests through both local transports. `tests/mcp.spec.ts` covers the public Worker's useful results, invalid inputs, privacy headers and request rejection. Keep MCP SDK imports outside browser bundles.
