# Sliding Number Puzzle — House Numbers

## Player promise

The 15 puzzle as people know it, but a whole row slides with one tap, and a player who is stuck sees how the next number gets home.

## Visual identity

Enamel house numbers in a slate frame on a pale plaster wall.

- Plaster `#efe6da` for the page, ink `#1b2233` for text, slate `#333b4d` for the frame.
- A plate away from its place is white enamel `#fdfbf5` with a cobalt number `#173f9e`. A plate at home is cobalt with a white number, so the finished board is one blue wall.
- Every plate has a thin inner line and a screw on each side.
- Hints are lamp yellow `#ffc52e`: a filled plate with a thick ink line for each tile that comes next, and a dashed ink frame with the small number where it belongs. They differ from the other plates in shape as well as in colour.
- Cobalt also belongs to the main button and the daily puzzle.
- Geist Mono for the clock, Geist for the plates and words. No sound.

Do not copy the art or names of other sliding puzzles. The name only describes the puzzle.

## Puzzles

A seed shuffles the tiles and leaves the gap in the last cell. Half of all orders can never be finished; such a board is mended by changing its first two tiles. A board whose tiles are together less than 12, 32 or 68 steps from home (3 × 3, 4 × 4, 5 × 5) is thrown away and shuffled again.

Changing how boards are made changes every link already sent and the puzzle of the current day. `tests/fixtures/sliding-puzzle.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

3 × 3, 4 × 4 and 5 × 5; 4 × 4 is the first one. A plate is about 96, 72 and 58 px wide at 320 px. Plates move when the finger comes down, not when it lifts, because fast play needs it. A tap on any plate in line with the gap moves it and all between; each plate counts as one move. A plate that is not in line does nothing. The board does not scroll the page; the space around it does.

There is no Undo: a slide back is the undo, and it counts.

The board is one Tab stop. An arrow key moves a plate in its direction into the gap. The board is never mirrored.

## Hints

The hints teach the way people do it: the upper rows from the left, the last two tiles of a row together, then the two lowest rows column by column, and three tiles at the end. Each one is the shortest way to bring the next tiles home without moving those before them. It is not the shortest way for the whole puzzle, and the copy must not say so.

The first tap on Hint marks the tiles and their places and says why. The second tap moves the tiles one after the other, at most about two seconds for long ways. One more tap ends that at once, and a tap on the board stops it. With reduced motion the tiles are there at once. A time with hints is not kept as a best time.

## Fewest moves

After a 3 × 3 puzzle the game shows the exact least number of moves, worked out on the device, usually in a few milliseconds. It is never more than 31. For larger boards this can take minutes, so nothing is shown.

## Daily puzzle

The same for everyone on the same calendar day, always 4 × 4, so that days can be compared. Hints do not end the run of days.

## Motion

A plate glides for about a tenth of a second. At the end the wall shines once for less than a second. Neither happens with reduced motion.

## Full-screen

The board grows until it fills the space above the buttons. The game scrolls when a short screen cannot hold it. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Each plate says its number, row and column, and the board says where the gap is. Every slide of the player, the reason of a hint with its tiles and places, where those tiles have arrived, and the result are announced; the running clock is not. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and one from a friend, with best times without hints, the run of days and the last size are kept in `lumi.webgames.sliding-puzzle.v1` on the device. A shared link holds the size, the seed, the time and the hints in its fragment, which browsers do not send to the server. A damaged link opens a normal puzzle.
