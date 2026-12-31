# Futoshiki — Stepping Stones

## Player promise

No puzzle ever needs a guess, every hint says why, and the signs read at a glance.

## Visual identity

Stones in a clear stream. The digits stand on the stones, and the signs are wakes on the water between them. It stands apart from the yellow Taxi Rank of Kakuro, the stitched Patchwork Quilt of Star Battle and the pink water of Hashi, which has round islands and lines instead of a full grid:

- Stream `#a6dcd9` around and between the stones. Stones `#fbf8ef` have wide round corners and a thin edge `#3b7f85`.
- Slate `#2f4d54` with white digits for the digits of the puzzle, so they never look like the player's own.
- Deep water `#0f3a40` for lettering, signs and keys. A sign is a thick open wedge with round ends, drawn instead of typed, so that it looks the same in every font and turns for the signs between rows.
- Sun `#ffdf85` for the chosen stone and the solved board.
- Ember `#8a2a06` belongs to hints, the main button and the daily puzzle. A hinted digit is underlined with dots, and the two cells of a pair have a dashed edge.
- A digit that is twice in a line is struck through on light red, and a sign that cannot be true gets a light red plate. The line above the keys says so too, so nothing depends on colour alone.
- Geist Mono for digits and the clock, Geist for words. No shadows, no sound.

Do not use the look or the name of any published puzzle series.

## Puzzles

A seed fills a square with each digit once in every row and column. All digits and the signs between all neighbours are given at first. Then they are taken away in a mixed order, most of the digits before the signs, as long as a solver that never guesses can still finish. The solver knows four kinds of steps, and a player can see each of them:

1. `last`: the row and the column have all the other digits.
2. `sign`: with the signs beside it, only one digit is left in a cell. Chains of signs count.
3. `place`: a digit fits in only one cell of a row or column.
4. `pair`: two cells of a line share the same two digits, so a third cell has only one left.

Each step is certain, so a puzzle it finishes has one solution. Easy puzzles need only the first two, which look at one cell, and keep a few more signs and digits than necessary. Hard ones need at least one, three, five or seven steps of the last two kinds, by size, and nothing in them can be taken away.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/futoshiki.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

4 × 4, 5 × 5, 6 × 6 and 7 × 7. At 320 px a stone is 57, 46, 37 and 31 px wide. That is under the 44 px we aim for on the two larger boards, but choosing a cell changes nothing yet, so a slip costs one more tap, and the water between the stones keeps them apart. The keys are at least 44 px high and wide, with as many digits as the board has.

Tap a cell, then a digit. The same digit again takes it away. “Notes” switches the keys to small digits; a digit that is written leaves the notes of its row and column. The digits of the puzzle can be chosen, to look along their lines, but never change.

The board is one Tab stop. Arrow keys go from cell to cell, the digits write, Shift and a digit makes a note, and Backspace or 0 erases. It reads from left to right in every language, so that a sign never turns round.

## Hints

The first tap on Hint marks a cell, shows its digit and gives the reason in one sentence. The cells that the reason is about show the digits that still fit in them, and the row and column that it counts on are lit. For a pair, the hinted cell shows its own digits too, with the two that the pair takes away struck out. The second tap writes it. Until then another cell can be chosen; the reason comes back with the marked cell. The easiest reason comes first. A wrong digit is always the first hint, and the second tap takes it away. Nothing tells the player about a mistake before that, except a digit twice in a line or a sign that is not true, which anyone can see. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 6 × 6, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The digits brighten once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the space above the keys, up to 88 px a cell. The game scrolls when a short screen cannot hold every row, and the keys stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices, a broken line or sign and the result are announced; the running clock is not. Each cell says its row, its column, what is written in it and which neighbours it must be less or greater than. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

Unfinished puzzles (one of each size and level, the daily one and one from a friend) with their notes, best times without hints, the run of days and the last choice are kept in `lumi.webgames.futoshiki.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
