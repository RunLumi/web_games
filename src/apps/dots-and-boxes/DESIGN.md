# Dots and Boxes — Paper Arcade

## Player promise

Two people turn a familiar pen-and-paper game into a quick, tactile phone round. The grid is the game. Keep the next move and score easier to read than any explanation.

## Visual identity

This game uses a bright sketchbook palette inside Lumi's warm page frame:

- Paper `#f7f9fc` for the board and warm white for the play surface.
- Ink `#102a43` for dots, headings and the active player's outline.
- Lake blue `#006093` for Player 1's edges and score.
- Apricot `#f28c52` for Player 2's claimed boxes. Pair each color with a distinct player number and shape.
- Open edges `#c5ccd7`; claimed edges are 6 px rounded strokes with no glow.

Use the supplied Geist face. Keep headings short, regular-weight and compact. Do not use gradients, decorative illustrations, sound or motion that competes with the board.

## Board and HUD

- Draw a crisp 4 × 4 dot lattice with 3 × 3 claimable squares. Use 12 px dots, 6 px edges and a quiet paper backing.
- Keep every edge button at least 44 × 44 px. The line is the visual mark; the full square remains the hit target.
- Give the two score cards equal weight. Highlight the current player with a border and pale fill; keep both scores visible at all times.
- Mark claimed squares with the owner's number as well as color. Never make color the only ownership cue.
- Keep the new-round, result-share and full-screen controls in one compact action row. Use outline icons with accessible names.
- In full screen, enlarge the lattice to use the available space, preserve score order, and keep the exit control reachable.

## Layout and motion

At 320 px, the board can reach both side margins without creating page-level horizontal scroll. At wider sizes, center the board and keep the score cards above it. A full-screen round fills the viewport and allows vertical scrolling only if system text scaling makes the controls taller than the screen.

Use a brief 120–150 ms fill for a newly drawn edge. Respect `prefers-reduced-motion`; never animate the grid position. No timer or sound runs in the background.

## Full-screen

The maximize icon enters native full screen when supported. The same control exits; Escape always exits. If the browser blocks the Fullscreen API, use the CSS viewport mode with the grid enlarged and the controls kept inside the viewport.

## Copy, access and review

Show only turn, score, moves and the end result during play. Keep long rules and examples below the board for search and screen readers. Use concise localized labels, native numerals, semantic buttons and explicit row/column names. English and all machine-draft copy must stay marked for native tester review until corrected.

## Performance budget

Use DOM buttons and CSS only. Load no game engine, external font, image, network request, account, storage or backend. Keep the first board interactive on initial hydration and retain state when the tab is backgrounded.
