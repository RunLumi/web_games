# Binary Puzzle — Punch Tape

## Player promise

One thumb, two digits, no guessing, and every hint says why.

## Visual identity

Lilac paper tape with holes and slots. A 0 is a round hole on white, a 1 is a pale slot on dark violet, and an empty cell is plain tape. Light and dark make pairs and gaps visible before anything is read. It stands apart from the round lamps and discs of Reversi, the coloured patches of Star Battle and the green water of Futoshiki:

- Desk `#cfcbee`, tape `#e2dff6`, white `#fffefb` for a 0, violet `#2a1f52` for a 1, for lettering and for buttons.
- Clay `#a3330b` belongs to hints, the main button and the daily puzzle. A hinted digit has a dashed edge, and the cells that its reason is about have a solid one.
- A cell of the puzzle has a cut corner, so it can be told from the player's own without colour.
- Cells that break a rule lie on red stripes, and the line below the board says so too. A wrong cell that a hint points at has a thicker red edge as well.
- 0 and 1 are drawn, not typed, so they look the same in every font.
- Geist Mono for the clock, Geist for words. No shadows, no sound.

People also know this puzzle under names that are said to be trademarks (Binairo, Takuzu, Binero), and a business network has a daily game of the same family with suns and moons. Do not use those names, those symbols or that look, here or in translations.

## Puzzles

A seed fills a board so that every row and column has as many 0s as 1s, never three of the same side by side, and no two rows or columns are the same. Then cells are emptied in a mixed order as long as a solver that never guesses can still finish. The solver knows five kinds of steps, and a player can see each of them:

1. `pair`: two of the same side by side, so the cell beside them is the other digit.
2. `gap`: a cell between two of the same is the other digit.
3. `full`: a line that has all of its 0s or all of its 1s; the rest is the other digit.
4. `line`: with the other digit here, the line could not be finished.
5. `twin`: with the other digit here, the line could only become the same as one finished line.

Each step is certain, so a puzzle it finishes has one solution. Easy puzzles need only the first three and keep a few more cells than necessary (13, 22 or 34). Hard ones need at least two, four or six steps of the last two kinds, by size, and nothing in them can be taken away.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/binary-puzzle.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

6 × 6, 8 × 8 and 10 × 10. At 320 px a cell is about 48, 35 and 27 px wide with 3 px between cells. That is under the 44 px we aim for on the two larger boards. A slip costs one or two taps or one Undo, and nothing is punished; there are no keys to go to, so all the room is the board's.

A tap changes a cell in turn: empty, 0, 1, empty. The board is one Tab stop. Arrow keys go from cell to cell, 0 and 1 write, Space or Enter does what a tap does, and Backspace empties. The board reads from left to right in every language.

## Hints

The first tap on Hint marks a cell, shows its digit and gives the reason in one sentence, with the cells that the reason is about. The second tap writes it, and so does a tap on the hinted cell. The easiest reason comes first. A wrong cell is always the first hint, and the second tap empties it. Before that nothing tells the player about a mistake, except cells that break a rule, which anyone can see. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 8 × 8, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The digits brighten once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the space above the buttons, up to 88 px a cell. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices, a broken rule and the result are announced; the running clock is not. Each cell says its row, its column, what is in it, and whether a hint or a broken rule is about it. For a reason about a whole line, its row or column number is read out. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

Unfinished puzzles (one of each size and level, the daily one and one from a friend), best times without hints, the run of days and the last choice are kept in `lumi.webgames.binary-puzzle.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
