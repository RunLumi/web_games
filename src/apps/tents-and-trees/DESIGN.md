# Tents and Trees — Trail Map

## Player promise

A tent beside every tree, no two that touch, and never a guess. The dull part is done for you: grass grows by itself where no tent can stand.

## Visual identity

A trail map on sand-coloured paper, drawn with few flat signs.

- Sand `#f1e6c8` for the page, pine ink `#17382c` for text and frames.
- A free square is white paper `#fffdf4`. A settled one is meadow green `#cfe3a0` with a tuft of grass, so what is left to think about is white.
- Grass the player laid has a dark tuft; grass the game laid has a faint one.
- Trees are dark green firs, tents are orange `#e4571b` with a dark door and crossed poles. They differ in shape as well as in colour.
- Numbers stand above and to the left of the map. A row or column with all its tents turns pale and thin. One with too many turns red with a wavy line.
- Hints are lake blue `#0b57a4`: a frame around the squares to look at, a filled number for the row or column, and a dashed frame with the tent or the grass that follows. Lake blue also belongs to the main button and the daily puzzle.
- Broken rules and wrong marks stand on red stripes.
- Geist Mono for numbers and the clock, Geist for words. No sound.

Do not copy the art, levels or names of the apps with this puzzle. The name only describes the puzzle.

## Puzzles

A seed pitches tents that never touch and puts a tree beside each. The numbers follow. A solver that never guesses then works on the board, and the puzzle is thrown away when it gets stuck, so each one it finishes has one solution. Its steps, the easiest first:

1. A tree has one free place left.
2. A row or column needs a tent on every free square.
3. All trees beside a square have their tents.
4. A tent here would take every place of a tree. Only hard puzzles need this and the next one.
5. A row or column would have too little room with, or without, a tent here.

An easy puzzle has 7, 12 or 20 tents and at most 2, 3 or 4 trees with a single place at the start. A hard one has at most one such tree, and needs at least 3, 6 or 9 steps of kind 4 or 5.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/tents-and-trees.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

6 × 6, 8 × 8 and 10 × 10. A square is about 45 px, 35 px and 28 px at 320 px, beside the numbers. The first tap gives a tent, the second grass, the third nothing. On a square that is grass anyway the second tap only takes the tent away. Dragging lays grass, or takes it away when it starts on grass the player laid; it never changes a tent or a tree. One stroke is one step for Undo. The board does not scroll the page; the space around it does.

The board is one Tab stop. Arrow keys go from square to square, Space or Enter taps, T sets a tent, X or G grass, and Backspace clears. It reads from left to right in every language.

## Hints

The first tap on Hint marks squares and gives the reason in one sentence. The second tap does it. A wrong tent is always the first hint, then wrong grass; the second tap takes it away. A tap on a hinted square takes what it shows. A time with hints is not kept as a best time.

Tents that touch, crowd a row or column, or have no tree of their own are marked at once. Two tents that share one tree count as such.

## Daily puzzle

The same for everyone on the same calendar day: 8 × 8, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

At the end a lamp is lit in every tent, for less than a second, and without the fade with reduced motion. Nothing else moves.

## Full-screen

The map grows until it fills the space above the buttons. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, marks, faults and the result are announced; the running clock is not. Each square says its row and column with their tents so far, what stands on it, a broken rule and where a hint leads. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level and one from a friend, with best times without hints, the run of days and the last choice are kept in `lumi.webgames.tents-and-trees.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
