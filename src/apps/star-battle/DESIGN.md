# Star Battle — Patchwork Quilt

## Player promise

No puzzle ever needs a guess, every hint says why, and there is always another one.

## Visual identity

A patchwork quilt: each area is a patch of plain cloth, sewn to its neighbours with a navy seam that carries white stitches.

- Linen `#fbf3e6` around the quilt, navy `#1f2a52` for seams, stars and lettering, and ten pale cloth colours for the patches.
- Seams, not colours, show the areas. Nobody has to tell two patches apart by colour.
- Berry `#a3134e` belongs to hints, the main button and the daily puzzle. The cells that a reason is about get a berry frame; what follows from them lies on white.
- Stars that break a rule and a wrong mark lie on red stripes, and the text says it too.
- Crosses that follow from a star are faint; the player's own are dark.
- At the end the crosses vanish and the stars stay. Buttons are pills. No sound.
- Geist Mono for numbers and the clock, Geist for words.

People also know the puzzle with one star as a daily game of a business network. Do not use its crown, its flat bright colours or its name as our name, here or in translations. "Queens puzzle" is only a description.

## Puzzles

Stars are placed first, areas grow around them, and a solver tries the result. It uses only what a player can see, and where it cannot go on, a border moves by one cell until it can. Each step of the solver is certain, so a puzzle it finishes has one solution. The boards are 6 × 6, 8 × 8 and 9 × 9 with one star and 10 × 10 with two.

The solver knows three kinds of steps. A row, column or area has just enough room, so its stars go there. A star somewhere would leave a row, column or area too little room. Or up to three rows (or columns) and some areas share all their stars, so the other cells there are empty. Easy puzzles need the last kind only for a single row or column. Hard ones need it for two or three at least once or twice.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/star-battle.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

A cell is about 50 px, 38 px, 33 px and 30 px at 320 px. That is under the 44 px we aim for on the larger boards; a wrong tap costs one more tap, and Undo takes it back.

A tap gives a cross, a second one a star, a third one nothing. Where a star already rules a cell out, the first tap gives the star, because its cross is there already. A stroke over several cells crosses them all out, or wipes crosses away when it starts on one; it is one step for Undo. A finger that moves less than half a cell still taps. A finger on the quilt never moves the page.

The board is one Tab stop. Arrow keys go from cell to cell, Enter and Space work like a tap, X and S set a cross and a star, Backspace clears. It reads from left to right in every language.

## Hints

The first tap on Hint frames the cells to look at, shows what follows and gives the reason in one sentence. The second tap does it. The easiest reason comes first. A wrong mark is always the first hint, and the second tap takes it away. Before that the game only points out stars that touch or are too many. There is no limit. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 8 × 8, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The stars turn a little once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The quilt grows until it fills the space above the tools, up to 96 px a cell. The tools stay at the lower edge when a short screen has to scroll. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, broken rules, notices and the result are announced; the running clock is not. Each cell says its row, its column, its area and its mark. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level, the daily one and one from a friend, best times without hints, the run of days and the last choice are kept in `lumi.webgames.star-battle.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
