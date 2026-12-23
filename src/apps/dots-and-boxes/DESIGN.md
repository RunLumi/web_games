# Dots and Boxes — Paper Arcade

## Player promise

One person against the computer, or two people on one phone or by link, turn a familiar pen-and-paper game into a quick, tactile round. The grid is the game. Keep the next move and score easier to read than any explanation.

## Visual identity

This game uses a bright sketchbook palette inside Lumi's warm page frame:

- Paper `#f7f9fc` for the board and warm white for the play surface.
- Ink `#102a43` for dots, headings and the active player's outline.
- Lake blue `#006093` for Player 1's edges and number, with pale blue `#d9efff` boxes.
- Clay `#b4531a` for Player 2's edges and number, with pale apricot `#ffeadb` boxes. Pair each color with the player number.
- Open edges `#c5ccd7`; drawn edges are 6 px rounded strokes with no glow. Every edge of the latest turn is about twice as thick, so a reply is easy to spot.

Use the supplied Geist face. Keep headings short, regular-weight and compact. Do not use gradients, decorative illustrations, sound or motion that competes with the board.

## Board and HUD

- Draw a crisp 4 × 4 dot lattice with 3 × 3 claimable squares, or 5 × 5 dots with 4 × 4 squares on the large board. Use 12 px dots, 6 px edges and a quiet paper backing.
- Keep every edge button at least 44 × 44 px. The line is the visual mark; the full square remains the hit target.
- Give the two score cards equal weight. Highlight the current player with a border and pale fill; keep both scores visible at all times.
- Mark claimed squares with the owner's number as well as color. Never make color the only ownership cue.
- Choose the opponent above the board with underlined tabs; level, streaks and the large board sit below it.
- Keep undo, new game, send, result-share and full-screen controls in one compact action row. Send appears only when the turn has passed to the friend, because closing a box keeps the turn. Use outline icons with accessible names.
- In full screen, enlarge the lattice to use the available space, preserve score order, and keep the exit control reachable.

## Layout and motion

At 320 px, the board can reach both side margins without creating page-level horizontal scroll. The large board needs 396 px, so on a narrower screen it scrolls inside its own frame and its edges stay 44 px. At wider sizes, center the board and keep the score cards above it. A full-screen round fills the viewport and allows vertical scrolling only if system text scaling makes the controls taller than the screen.

Use a brief 120–150 ms fill for a newly drawn edge. Respect `prefers-reduced-motion`; never animate the grid position. No timer or sound runs in the background.

## Full-screen

The maximize icon enters native full screen when supported. The same control exits; Escape always exits. If the browser blocks the Fullscreen API, use the CSS viewport mode with the grid enlarged and the controls kept inside the viewport.

## Copy, access and review

Show only turn, score, moves and the end result during play. Keep long rules and examples below the board for search and screen readers. Use concise localized labels, native numerals, semantic buttons and explicit row/column names. English and all machine-draft copy must stay marked for native tester review until corrected.

## Performance budget

Use DOM buttons and CSS only. The computer opponent runs in a worker. Load no game engine, external font, image, network request, account or backend. Store only the board size, level and win streaks. Keep the first board interactive on initial hydration and retain state when the tab is backgrounded.
