# Jigsaw Sudoku — Sea Glass

## Player promise

No puzzle ever needs a guess, every hint says why, and no two puzzles are cut the same way.

## Visual identity

Smooth pieces of sea glass lie on dry sand. Each area is one piece with round corners, an ink edge and a strip of sand between it and its neighbours, so the crooked outline is the first thing one sees.

- Sand `#ecd9b0` for the table, deep water ink `#11343f` for edges, given digits and buttons.
- Four glasses: milk `#fdfdf7`, green `#bfe8d3`, sky `#c4e2f7` and violet `#e3d8f6`. Two pieces side by side never have the same one. The edge and the gap alone also tell them apart, so colour is never the only sign.
- Given digits are heavy and dark. The player's own are lighter in weight and blue `#0a457a`.
- Rust `#861f05` belongs to hints, the main button and faults. A hinted digit is underlined with dots, a digit that is there twice with a wave.
- The chosen cell is amber `#ffcf5c`. Shade lies on a cell as a soft chip: light for the row, column and area, darker for the same digit. Every digit keeps a contrast of at least 4.5:1 on every glass and shade.
- Thin creases between the cells of a piece stop short of its edge.
- Geist Mono for digits and the clock, Geist for words. No shadows, no sound.

Do not use the look or the name of any published puzzle series, and no interlocking knobs: they would make cells unequal.

## Puzzles

A seed cuts the board first: every row is an area, then cells of neighbouring areas change places many times. Each area keeps its size and stays in one piece. An area that is a whole row or column is not used. Then the board is filled, and digits are taken away in pairs opposite each other while a solver that never guesses can finish. The solver knows these steps, and a player can see each of them:

1. The last empty cell of a row, column or area.
2. A digit fits only one cell of a row, column or area.
3. Only one digit is left by the row, the column and the area.
4. Some rows (or columns) side by side and as many areas differ in two cells only, so these two have the same digit.
5. Cells of one group need certain digits for themselves: all places for a digit in one group lie in another one too, or two cells of a group have the same two digits. After that only one digit fits a cell, or a digit fits only one cell.

Each step is certain, so a puzzle it finishes has one solution. Easy puzzles need only the first three. Hard ones need the last two at least once on 6 × 6 and 7 × 7 and three times on 9 × 9, and each has at least one pair of cells for step 4.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/jigsaw-sudoku.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

6 × 6, 7 × 7 and 9 × 9. Seven is a size that normal Sudoku cannot have, because no box of seven cells fits. A cell is 52 px, 44 px and 34 px at 320 px. The last is under the 44 px we aim for, but choosing a cell changes nothing yet, so a slip costs one more tap. The keys are at least 44 px high and wider than a thumb.

Tap a cell, then a digit. The same digit again takes it away. A given digit cannot be changed. “Notes” switches the keys to small digits; a digit that is written leaves the notes of its row, column and area. The key of a digit that is used up gets a dashed edge and still works.

The board is one Tab stop. Arrow keys go from cell to cell, 1 to 9 write, Shift and a digit makes a note, and Backspace or 0 erases. It reads from left to right in every language.

## Hints

The first tap on Hint marks a cell, shows its digit, shades the cells that prove it and gives the reason in one sentence. Where a digit fits only here, the same digits that block the other cells are shaded darker. Where cells need digits for themselves, these digits stand in them small and in rust. When the marked cell is one of them, it shows its digit small too. The second tap writes the digit. The easiest reason comes first. A wrong digit is always the first hint, and the second tap takes it away. Before that, only a digit that is there twice is marked. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 9 × 9, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The digits brighten once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the space above the keys, up to 80 px a cell. The game scrolls when a short screen cannot hold every row, and the keys stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices, faults and the result are announced; the running clock is not. Each cell says its row, column and area, what is written in it, whether that was given and whether it is there twice. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level and one from a friend, with notes, best times without hints, the run of days and the last choice are kept in `lumi.webgames.jigsaw-sudoku.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
