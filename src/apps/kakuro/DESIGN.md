# Kakuro — Taxi Rank

## Player promise

No puzzle ever needs a guess, every hint says why, and nobody has to know the sums by heart.

## Visual identity

A taxi rank at noon: a yellow ground, a charcoal board and white cells. It is the loudest of the logic puzzles here, and stands apart from the pink water of Hashi, the pale plaster of Nonogram and the squared paper of Sea Battle:

- Yellow `#ffd84d` around the board, on the chosen cell and in the solved board's glow `#fff0b3`.
- Charcoal `#23232b` for the dark cells, lettering, keys and buttons. A thin grey line parts the two sums of one dark cell.
- Plum `#8a1250` belongs to hints, the main button and the daily puzzle. A hinted digit is underlined with dots.
- A sum that is right turns grey. One that cannot work any more gets a light red plate and a line through it, so it does not differ by colour alone.
- Keys have small round corners like licence plates; the buttons below the board are pills. No shadows, no sound.
- Geist Mono for digits, sums and the clock, Geist for words.

Do not use the look or the name of any published puzzle series.

## Puzzles

A seed closes cells, always two that face each other, until no sum is too long. Digits are written into the open cells and a solver tries the result. Where it cannot go on, digits are changed until it can, or another layout is made. The solver knows two kinds of steps, and a player can see both:

1. Only one digit fits both sums of a cell.
2. Of the digits that still fit in the cells of one sum, only one makes that sum work in this cell. It is used only where at most four cells of the sum are empty.

Each step is certain, so a puzzle it finishes has one solution. Easy puzzles never need the second kind. Hard ones need it at least one, three or four times, by size.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/kakuro.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

The boards are taller than wide, because phones are: 6 × 6, 8 × 10 and 9 × 12 with the clues at the edge. A cell is 48 px, 38 px and 34 px at 320 px. That is under the 44 px we aim for on the larger boards, but choosing a cell changes nothing yet, so a slip costs one more tap. The keys are at least 44 px high and wider than a thumb.

Tap a cell, then a digit. The same digit again takes it away. “Notes” switches the keys to small digits; a digit that is written leaves the notes of the other cells in both of its sums. The line above the keys shows every set of digits that can still fill the two sums of the chosen cell. A list that is too long for the line ends in dots and can be moved sideways. It never says which digit goes where.

The board is one Tab stop. Arrow keys go from cell to cell and skip the dark ones, 1 to 9 write, Shift and a digit makes a note, and Backspace or 0 erases. It reads from left to right in every language.

## Hints

The first tap on Hint marks a cell, shows its digit and gives the reason in one sentence; for the second kind of step the other cells of the sum show the digits that still fit. The second tap writes it. Until then another cell can be chosen to look at its sums; the reason comes back with the marked cell. The easiest reason comes first. A wrong digit is always the first hint, and the second tap takes it away. Nothing tells the player about a mistake before that, except a sum that no digits can make right any more. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 8 × 10, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The digits brighten once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the space above the keys, up to 80 px a cell. The game scrolls when a short screen cannot hold every row, and the keys stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices, a sum that stopped working and the result are announced; the running clock is not. Each cell says its row, its column, both sums and what is written in it. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level and one from a friend, with notes, best times without hints, the run of days and the last choice are kept in `lumi.webgames.kakuro.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
