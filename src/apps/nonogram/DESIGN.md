# Nonogram — Tile Picture

## Player promise

No puzzle ever needs a guess, every hint says why, and at the end there is a real picture in colour.

## Visual identity

A mosaic on a plastered wall. Unlike most games here it is light: pale plaster, dark lettering, square tiles. It stands apart from the violet harbour of Sea Battle Solitaire, the russet leaves of Minesweeper and the leaded glass of Sequence Memory:

- Plaster `#f3efe6`, mortar lines `#cdc4b2`, lettering `#12363a`.
- A filled square is a teal tile `#0f6a70` with a pale edge. During the game every tile is teal: other colours would give the picture away.
- The finished picture gets five glazes: teal, coral `#e8563a`, gold `#e0a526`, leaf green `#5b8f3a` and plum `#7a3f72`. The lines between the tiles go away.
- Gold belongs to hints during the game, coral to the daily puzzle and to a wrong mark.
- Corners are nearly square. No shadows, no sound.
- Geist Mono for clues and the clock, Geist for words.

Do not use the look, characters or names of any published picture-logic series.

## Pictures

All pictures are our own. On 15 × 15 and 20 × 20, twenty-four drawings are made of simple shapes whose size, place and details change with the seed. On 10 × 10 thin parts would get lost, so most pictures are drawn by hand. The 5 × 5 ones are small signs and figures. A picture can face either way.

A solver that looks at one line at a time checks each picture. When it cannot finish, a few squares are changed until it can, or another picture is taken. The drawing code uses only arithmetic that gives the same result in every browser.

Each size shows every picture once before one comes back. Changing how pictures are made, or their number or order, changes every link already sent and the puzzle of the current day. `tests/fixtures/nonogram.json` guards this. Do it only for a fault, and never in passing.

## Board and touch

A tap marks a square and a second tap clears it. A drag marks a whole stretch, always along one row or column, and pulling back shortens it. A drag changes only squares that look like its first one, so it never wipes out other marks. The two tools below the board choose between filling and crossing; a right click or the X key crosses at once. Undo takes back one stroke.

A finished line strikes its clue through and shows small crosses in its open squares. They are not marks of the player and go away when the line changes. “Finished” means that the groups match the clue, not that they are in the right place.

Squares are at most 40 px, about 24 px on 10 × 10 at 320 px, and never under 20 px. A board that would need smaller ones gets squares of 24 px and is moved with the finger. There a tap marks one square and a drag moves the board, while the row clues stay in view. This is smaller than the 44 px we aim for; the drag, the undo and the lighter clue of the current line soften a slip.

The board is one Tab stop. Arrow keys walk over squares and clues, Enter and Space do what a tap does. It reads from left to right in every language.

## Hints

The first tap on Hint lights one line, stripes the squares that are certain and gives the reason in one sentence. The second tap does it. The easiest reason comes first. A wrong mark is always the first hint, and the second tap takes it away. Nothing tells the player about a mistake before that. A time with hints is not kept as a best time.

## Daily puzzle

The same for everyone on the same calendar day: 10 × 10 from Monday to Friday, 15 × 15 at the weekend. Hints do not end the run of days.

## Motion

The glazes fade in once at the end, in half a second, and not at all with reduced motion. Nothing else moves.

## Full-screen

The squares grow until the board fills the space above the tools, up to 64 px. The game scrolls when a short screen cannot hold every row, and the tools stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices and the result are announced; the running clock is not. Each square says its row, its column and its mark, and each clue its line and numbers. A hint names its line and squares. When the picture is finished the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished puzzle of each size and one from a friend, best times without hints, the run of days, the last size and how many pictures of each size were started are kept in `lumi.webgames.nonogram.v1` on the device. A shared link holds the size, the seed, the time and the hints in its fragment, which browsers do not send to the server. It does not show the picture, but the seed is enough to work it out. A damaged link opens a normal puzzle.
