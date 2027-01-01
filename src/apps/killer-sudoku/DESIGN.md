# Killer Sudoku — Stamp Sheet

## Player promise

No puzzle ever needs a guess, every hint says why, and nobody has to know the combinations by heart.

## Visual identity

A sheet of stamps on an album page. Each cage is a block of stamps that has not been torn apart: one pale paper, a perforated edge and its value in the corner.

- Pistachio `#c5dda0` for the album page, forest ink `#17301f` for digits, lines and buttons.
- Four papers: cream `#fff3c9`, sky `#d9eafc`, rose `#fbdfe3` and white `#fffef9`. Two cages side by side never have the same one. The dotted line alone also tells them apart, so colour is never the only sign.
- Thick lines for the boxes, thin ones for the cells.
- Postmark red `#a0163a` belongs to hints, the main button and faults. A hinted digit is underlined with dots, a digit that is there twice with a wave, and a sum that cannot work any more gets a red plate and a line through it.
- The chosen cell is marigold `#ffd24a`. Everything that a digit there rules out is shaded, and the same digits elsewhere are shaded darker.
- Keys have small round corners; the buttons below the board are pills. No shadows, no sound.
- Geist Mono for digits, sums and the clock, Geist for words.

Do not use the look or the name of any published puzzle series.

## Puzzles

A seed fills a whole board and cuts it into cages. A solver tries the result. Where it cannot go on, one cell moves to another cage or a cage is parted, until the solver can finish, or all cages are cut anew. The solver knows these steps, and a player can see each of them:

1. The last empty cell of a cage.
2. Only one digit is left by the row, the column, the box and the cage.
3. A digit fits only one cell of a row, column or box.
4. A row, column or box adds up to 45 (21 on the small board), so one cell inside or outside its cages is the difference.
5. Of all ways to fill a cage, only one digit works in this cell. Used where at most four cells are empty.
6. Cages in the same row, column or box need the other digits themselves.

Each step is certain, so a puzzle it finishes has one solution. Easy puzzles need only the first four. Hard ones need the last two, or the third after them, at least once on 6 × 6 and three times on 9 × 9. A cage of one cell gives a digit away: easy boards have at most two or four of them, the hard 9 × 9 at most two and the hard 6 × 6 none.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/killer-sudoku.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

6 × 6 and 9 × 9. A cell is 52 px and 34 px at 320 px. That is under the 44 px we aim for on the large board, but choosing a cell changes nothing yet, so a slip costs one more tap. The keys are at least 44 px high and wider than a thumb.

Tap a cell, then a digit. The same digit again takes it away. “Notes” switches the keys to small digits; a digit that is written leaves the notes of its row, column, box and cage. The line above the keys shows every set of digits that can still fill the cage of the chosen cell. When there are more than two lines of them, the edge of a third one shows that they can be scrolled. It never says which digit goes where. The key of a digit that is used up gets a dashed edge and still works.

The board is one Tab stop. Arrow keys go from cell to cell, 1 to 9 write, Shift and a digit makes a note, and Backspace or 0 erases. It reads from left to right in every language.

## Hints

The first tap on Hint marks a cell, shows its digit, shades the cells that prove it and gives the reason in one sentence; where the reason needs them, small digits show what still fits. The second tap writes it. Until then another cell can be chosen; the reason comes back with the marked cell. The easiest reason comes first. A wrong digit is always the first hint, and the second tap takes it away. Before that, only a digit that is there twice and a sum that no digits can make right are marked. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 9 × 9, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The digits brighten once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the space above the keys, up to 80 px a cell. The game scrolls when a short screen cannot hold every row, and the keys stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices, faults and the result are announced; the running clock is not. Each cell says its row, column and box, the number and the sum of its cage, what is written in it and what is wrong with it. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level and one from a friend, with notes, best times without hints, the run of days and the last choice are kept in `lumi.webgames.killer-sudoku.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
