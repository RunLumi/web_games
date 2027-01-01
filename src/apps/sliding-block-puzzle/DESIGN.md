# Sliding Block Puzzle — Narrowboats

## Player promise

Free the red boat, always know how few moves it could take, and when stuck see which boat has to make room for which.

## Visual identity

A canal basin with narrowboats, seen from a bridge. A narrowboat only goes forward and back, so the one rule of the puzzle needs no explanation.

- Limestone `#ebe5d8` for the page, darker stone `#b9ae99` for the wall, ink `#16282b` for text, canal green `#27666b` for the water.
- Boats have dark round hulls and painted cabin roofs: ochre and sage for two cells, copper and slate blue for three.
- The red boat `#b3261e` has a white rim and two white arrows to the gate, so it is not known by its colour alone.
- The gate is a gap in the right wall with two dark posts and a small brass arrow.
- Hints are brass `#ffcf4a`: a solid ring around the boat to move and a dashed shape where it goes. The boat that gets room has a white dashed ring.
- Red also belongs to the main button. Geist for all words. No sound.

Do not copy the art, levels or names of other sliding block games. No cars in a car park and no wooden blocks in a tray: others are known for these. The name only describes the puzzle.

## Puzzles

1,500 boards of 6 × 6 cells, 500 for each level: 6 to 10 moves for easy, 12 to 17 for medium, 20 or more for hard. `scripts/build-sliding-block-packs.mjs` put boats at random places, looked at every position that can be reached and kept the one farthest from freedom. Boats that changed nothing were taken away. Every board has at most 12,000 positions, so that a hint is quick on a slow phone.

`boards.ts` is the source of truth. Never change, remove or reorder a board: every link already sent and the puzzle of the current day name it by its number.

## Board and touch

A cell is about 47 px wide at 320 px. A boat follows the finger along its line, stops at the next boat and settles on the nearest cell. A tap sends it as far as it can go, toward the end that was tapped when both ways are free. A swipe across its line does nothing. The boats do not scroll the page; the water does.

Each boat is a Tab stop. Arrow keys move it one cell; Enter and Space do what a tap does. The board is never mirrored: the gate is on the right in every language.

## Moves

One boat sliding any distance is one move, also in several steps and with the arrow keys. A boat that goes back to where its move began has not moved. Undo takes the last move off the count, also after a reload, up to 200 moves back.

The fewest possible moves are above the board from the start. There is no clock: a friend's link carries the number of moves.

## Hints

The first tap on Hint marks a boat and its new place and says why: the way is free, it blocks the red boat, it makes room for another one, or it has to pass before another one closes its way. The second tap makes the move. The hint comes from a shortest way from the position on the screen, not from the start, so it is also right after mistakes. “Perfect” is only said without hints.

## Daily puzzle

The same for everyone on the same calendar day, always medium. All 500 medium boards come once before one comes again. Hints do not end the run of days.

## Motion

A boat glides for about a sixth of a second. At the end the red boat leaves through the gate in less than a second. Neither happens with reduced motion.

## Full-screen

The basin grows until it fills the space above the buttons. The game scrolls when a short screen cannot hold it. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Each boat says its number, rows and columns. Every move, the reason of a hint with both boats, and the result are announced. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each level and one from a friend, today’s puzzle, the run of days and the last level are kept in `lumi.webgames.sliding-block-puzzle.v1` on the device, with the time spent, which is not shown. No best result is kept: boards need different numbers of moves. A shared link holds the level, the number of the board, the time, the hints and the moves in its fragment, which browsers do not send to the server. A damaged link opens a normal puzzle.
