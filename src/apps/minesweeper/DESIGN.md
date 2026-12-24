# Minesweeper — Leaf Fall

## Player promise

No board ever needs a guess. A mine is not the end: the game shows what the numbers already said, and you go back and play on.

## Visual identity

A lawn under autumn leaves. Every closed square is a russet leaf, and opening it rakes the leaf away from the pale ground below. It stands apart from the violet harbour of Sea Battle Solitaire, the squared paper of Sea Battle and the leaded glass of Sequence Memory:

- Bark `#38190f` around the board, leaves from `#d86a35` to `#7c2f12`, ground `#fbf1dc` with thin furrows `#d9c6a0`.
- Frost `#a9e3ea` belongs to the main button, the daily board and squares that a hint calls safe. Nothing else is blue-green.
- A closed square has the shape of a leaf with two round corners, an open one is a plain square, so the two never differ by colour alone.
- Squares a hint calls mines have dark and yellow stripes. The opened mine is a dark round mine on yellow. Yellow appears nowhere else.
- The digits 1 to 8 have their own dark colours, all readable on the ground. The digit itself carries the meaning.
- Small square corners on the buttons, no shadows and no sound.
- Geist Mono for digits and the clock, Geist for words.

Do not use grey raised tiles, a smiling face button, red seven-segment counters, soldiers, explosions, or the look of any operating system's version.

## Board and touch

A tap opens a square. A hold of 0.35 seconds puts a flag or takes it away, and so does a right click or the F key. The two tools below the board change what a tap does, for players and screen readers that cannot hold. A tap on a number opens the squares around it once it has all its flags. A flagged square does not open.

The first area is open from the start. A link and the daily board can only be fair when everybody begins at the same place, and no first tap is wasted.

Squares are at most 44 px and never under 28 px. At 320 px a square is about 34 px on the two boards that are 9 wide. The boards that are 16 wide do not fit a phone; they are moved sideways with the finger. This is smaller than the 44 px we aim for, and the hint, the hold and the way back after a mistake soften a slip. On wide screens the 16 × 30 board lies on its side, so it is 30 wide.

The board is one Tab stop. Arrow keys walk over it, Enter and Space do what a tap does. It reads from left to right in every language.

## Hints and mistakes

The first tap on Hint marks the squares, outlines the numbers they follow from and gives the reason in one sentence. The second tap opens or flags them. A wrong flag is always the first hint.

An opened mine stops the clock, counts one mistake and shows the step that would have given the mine away, or else another one that was there to find. “Go back” puts a flag on the mine and the clock goes on. Hints and mistakes are shown with the time. A time with either is not kept as a best time.

## Levels

| Level  | What is needed                                                           |
| ------ | ------------------------------------------------------------------------ |
| Easy   | One number at a time                                                     |
| Medium | Also two numbers compared                                                |
| Hard   | Also every way the mines can lie, together with the number of mines left |

The solver that gives the hints also makes the boards. Mines that would force a guess are moved one by one until it can clear the board. A board is used at a level only when the easier level is not enough; if forty boards in a row are too easy, the last one is used.

## Daily board

9 × 16, the same for everyone on the same calendar day, easy on Monday and Tuesday, medium from Wednesday to Friday, hard at the weekend. It is saved after each step and when the page is left, and an unfinished one opens by itself on the next visit that day. Hints and mistakes do not end the run of days.

Changing how boards are made changes every link already sent and the daily board of the current day. `tests/fixtures/minesweeper.json` guards this. Do it only for a fault, and never in passing.

## Motion

Nothing moves. The old board fades for the moment the next one is made. The clock starts at the first step and stops while the page is hidden.

## Full-screen

The squares grow until the board fills the space above the tools, up to 64 px. The game scrolls when a short screen cannot hold every row, and the tools stay at its lower edge. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices and the result are announced; the running clock is not. Each square says its row, its column and what is on it, and a hint names its squares. When the board is cleared the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

Best times without hints or mistakes, the run of days, today's board, and the last size and level are kept in `lumi.webgames.minesweeper.v1` on the device. A shared link holds the size, the level, the seed, the time, the hints and the mistakes in its fragment, which browsers do not send to the server. It names no mine, but the seed is enough to work them out. A damaged link opens a normal board.
