# Trap the Cat Hex Puzzle — Beacon Trace

The slug and the MCP tool stay `hex-path-blocker`. The name changed on 2026-12-23, because players search for this mechanic as “trap the cat”.

## Player promise

Close a path on a small hex board before a cat reaches the edge. Each tap changes the route, so the player reads the board through shapes and motion cues instead of a long rule panel.

## Visual identity

Beacon Trace is a quiet midnight map, separate from Paper Arcade's paper grid, Pulse Club's score panel, Puzzle Post's printed board, and Lantern Room's party cards:

- Ink `#111a2c`, blue slate `#273752`, soft route `#dbe9ff`, signal mint `#91e7c8`, and cat orange `#ff9865`.
- Every cell is a clipped hex with a small inset. Open cells use a matte slate face; blocked cells show a violet X; the cat is a warm orange hex with the Tabler cat outline.
- The outer ring has a thin mint edge. Never use color alone for the cat or blocked state.
- Use compact Geist type, steady geometry, and no illustrated mascot, terrain or copied board art. The cat is a stock line icon in our own palette. Do not use the look, the character or the title of another cat game, such as Chat Noir or 围住神经猫.

## Board and HUD

- Use an axial radius-3 board with 37 cells. The player blocks one open cell per tap; the cat takes one step along a deterministic shortest path to the open boundary.
- Keep each touch target 44 × 44 px. The board has seven cells across at its widest row and fits a 320 px phone without page-level horizontal scroll.
- Show the move count and a short turn/result label above the board. Keep the cat, open cells and X-marked blocks legible without relying on prose.
- Use a compact new-round action and a separate full-screen icon control.

## Full-screen layout, motion and access

- Use the shared native Fullscreen API hook. Keep the full board, turn/result label and exit control visible in portrait mode; Escape exits.
- Add a 120 ms color fill only when a hex is blocked. The cat does not jump between cells; swap its location directly and respect `prefers-reduced-motion`.
- Use native buttons with cell numbers in accessible names, visible focus, and a polite result announcement. The board remains left-to-right in RTL pages because cell geometry has no reading direction.
- No audio. Nothing plays while the page is hidden.

## Rules and content

- Each round starts with 8 of the 37 cells already blocked, chosen by the seed. An empty board cannot be won: a search of every play found no win from it. `createGame` therefore keeps a layout only after `findWinningBlocks` finds a winning play for it.
- Starting walls look and read exactly like blocks the player places, and do not count as moves.
- The seeded tie-break changes which equal-length route the cat takes. It never chooses a longer route while a shorter route remains open.
- A win means no boundary cell remains reachable. A loss means the cat reaches a boundary.
- Rules and examples use original copy. No external map, word bank, account, backend or saved state is used.

## Performance

Use DOM buttons and CSS clipping only. Compute routes on the small board in memory. Load no game engine, image, external font, SDK or other network asset.
