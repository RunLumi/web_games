# Number Path — Copper Wire

## Player promise

One line, every square, no guessing. You may start anywhere, and every hint says why.

## Visual identity

A copper wire is laid in a dark metal plate that rests on the pale green which old copper turns.

- Verdigris `#cbe4d9` for the page, deep green ink `#0c2c2e` for text and the plate.
- Squares `#174547`, lighter `#2a5f5e` once the wire has reached them, so what is left to fill is visible at a glance.
- The wire is copper `#f0965a` with a thin light `#ffd2ac` along its middle. It is wide and has round ends and corners.
- Numbers stand on cream terminals `#fdf3dc`. A terminal with a wire on it has a copper ring.
- Walls are thick cream bars. They are the only straight bars on the board, so they are never taken for the wire.
- Hints are ice blue `#a8ecff`: a frame around the square, dots where the wire must go, and a dashed frame around a square that would be stuck. A wrong piece turns dark with white dots. Numbers out of order get a dashed ring.
- Burnt copper `#8a3510` belongs to the main button and the daily puzzle.
- Geist Mono for numbers and the clock, Geist for words. No sound.

Do not use the name or the look of the path puzzle of a well-known business network, nor "Hidato", which is a brand. Describe the game as a number path puzzle.

## Puzzles

A seed makes one line through the whole board first: a line that goes to and fro, with its ends tied anew many times. Numbers go on both ends and between them, never on two squares in a row. Then walls are added where a solver that never guesses gets stuck, and every wall that turns out not to be needed is taken away again.

The solver remembers nothing but the lines on the board. For each square it counts the ways that are still open. If there are only as many as the line needs, all of them are certain. A way is closed when

1. a wall, the edge or a finished square is in the way,
2. it would close a ring, or join the first and the last number while squares are empty,
3. it would meet a number that is not the next one,
4. after it, another square would have too few ways. Only hard puzzles need this, each at least once.

Each step is certain, so a puzzle it finishes has one solution.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/number-path.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

6 × 6, 7 × 7 and 8 × 8. A square is about 52 px, 44 px and 39 px at 320 px. Drag to draw. A corner of a square does not count as reaching it, so a slanting finger does not catch a wrong one, and near the border of a row or column the finger is still in the one it comes from. One drag is one step for Undo.

- From the end of a line, going back takes it away. Elsewhere on a line the finger only follows it.
- A line that leaves a square which has both its lines already cuts off the part behind it. The part that comes from number 1 stays.
- A line cannot enter a finished square or close a ring. The bar then says so.
- Numbers in the wrong order can be joined, and are marked at once.

Two taps on squares side by side draw a line or take it away. The board does not scroll the page; the space around it does.

The board is one Tab stop. Arrow keys go from square to square, and with Shift they draw or take away. Space chooses a square, and a second one beside it draws. It reads from left to right in every language.

## Hints

The first tap on Hint marks a square, shows with dots where the line must go and gives the reason in one sentence. The second tap draws it. The easiest reason comes first, and a line that is there before an empty square. A wrong piece is always the first hint, and the second tap takes it away. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 7 × 7, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The light on the wire flares once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the space above the buttons, up to 80 px a square. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, refusals, progress and the result are announced; the running clock is not. Each square says its row, column and number, where lines and walls are, and where a hint leads. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level and one from a friend, with best times without hints, the run of days and the last choice are kept in `lumi.webgames.number-path.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
