# Hashi — Pink Salt Lake

## Player promise

No puzzle ever needs a guess, every hint says why, and the islands stay large enough for a thumb.

## Visual identity

A pink salt lake with white islands and dark planks between them. It is light and round, and stands apart from the violet harbour of Sea Battle Solitaire, the pale tiles of Nonogram and the russet leaves of Minesweeper:

- Shore `#fdf1ee`, water `#f4c6c9` with two soft patches of light, planks and lettering `#5a1f30`.
- An island is a white disc with a dark edge. It turns dark with a white number when it has all its bridges.
- An island with too many bridges becomes a yellow rounded square with a dashed edge, so it does not differ by colour alone.
- Turquoise `#00706c` belongs to hints, the main button and the daily puzzle. A hinted bridge is dashed. A wrong bridge is red and dotted, and the text says it too.
- Yellow `#ffd65c` marks the chosen island; dotted lines show where it can get a bridge.
- The solved lake turns to evening gold.
- Buttons are pills. No shadows, no sound.
- Geist Mono for numbers and the clock, Geist for words.

Do not use the look or the name of any published puzzle series, nor "Hashiwokakero" as the name of the game.

## Puzzles

A tree of islands grows from a seed, some more bridges are added, and a solver tries the result. It uses only what a player can see: the number of one island and the room around it, and on hard the rule that no group may be cut off. Where it cannot go on, a bridge is changed until it can, or another lake is made. Each step of the solver is certain, so a puzzle it finishes has one solution.

Easy puzzles never need the rule about groups. Hard ones need it at least two or three times.

Changing how puzzles are made changes every link already sent and the puzzle of the current day. `tests/fixtures/hashi.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

The boards are taller than wide, because phones are: 7 × 7, 8 × 11 and 10 × 14. A cell is 44 px, 39 px and 31 px at 320 px. That is under the 44 px we aim for on the larger boards, but two islands are never neighbours, so a finger may miss an island by more than half a cell and still get it.

There are three ways to build. Swipe from an island towards the next one; the direction is enough. Tap one island and then another. Or tap the water between two islands. Each time adds a bridge, and after the last possible one there are none again. A number of 1 allows only one bridge. A bridge that would cross another one is refused, and the game says so. A swipe that starts on the water moves the page.

The board is one Tab stop. Arrow keys go from island to island, Enter chooses the first and the second island, Shift with an arrow key builds at once, and Escape lets go. It reads from left to right in every language.

## Hints

The first tap on Hint marks an island or a group, shows the bridges that are certain and gives the reason in one sentence. The second tap builds them. The easiest reason comes first. A wrong bridge is always the first hint, and the second tap takes it away. Nothing tells the player about a mistake before that, except an island with too many bridges. When all numbers are right but the islands are not joined, the game says so. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 8 × 11, easy from Monday to Friday and hard at the weekend. Hints do not end the run of days.

## Motion

The planks shine once at the end, for less than a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The lake grows until it fills the space above the tools, up to 80 px a cell. The game scrolls when a short screen cannot hold every row, and the tools stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, refused bridges, notices and the result are announced; the running clock is not. Each island says its row, its column, its bridges and its number, and as a description the islands it can be joined to with the bridges there. A new bridge is announced with both its islands. When the puzzle is solved the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and level and one from a friend, best times without hints, the run of days and the last choice are kept in `lumi.webgames.hashi.v1` on the device. A shared link holds the size and level, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the solution, but the seed is enough to work it out. A damaged link opens a normal puzzle.
