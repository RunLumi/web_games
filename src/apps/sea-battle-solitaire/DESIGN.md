# Sea Battle Solitaire — Lantern Harbour

## Player promise

Every sea can be solved by thinking alone, and has one answer. When you are stuck, the game tells you what follows next and why, instead of only filling it in.

## Visual identity

A harbour at night, seen from the hill: a violet sea, and ships lit by lanterns. It stands apart from the squared paper of Sea Battle, the pale light box of the Schulte Table and the dark wood of Backgammon:

- Night `#231942`, sea `#33265e`, water that is marked `#4a3b7e`, thin lines `#6b5ca5`, mist `#e6defa` for words.
- Lantern yellow `#ffc94d` belongs to ships and to the one main button. Nothing else is yellow except the daily puzzle.
- Marked water carries a short wave, a ship is a solid hull and a shown square has a pin, so no state depends on colour alone.
- Coral `#ff8f7a` appears only when a rule is broken on the screen: too many ships in a line, or two ships that touch at a corner.
- Round hulls, round buttons, no shadows and no sound.
- Geist Mono for numbers and the clock, Geist for words.

Do not use radar screens, metal panels, pegs, photographs of warships, or the look of any boxed or video game version.

## Sea and touch

A tap puts a ship, the next one water, the third clears the square. A drag repeats the first change on squares that were like the first one, so it never wipes out other marks. A tap on a number fills the open squares of its line with water. One stroke or fill is one step for Undo.

The numbers stand above and to the left, where a hand on the sea does not cover them. The squares touch, so no tap falls between them. On a 320 px phone a square is about 46 px on the 6 × 6 sea, 35 px on 8 × 8 and 28 px on 10 × 10. The last two are smaller than the 44 px we aim for: the columns cannot be wider there. The first puzzle is 6 × 6.

The sea and its numbers are one Tab stop. Arrow keys walk over both, Enter and Space do what a tap does. The sea reads from left to right in every language.

## Hints

The first tap on Hint marks the squares that can be filled in, outlines what they follow from, and gives the reason in one sentence. The second tap fills them in. A wrong mark is always the first hint. Hints are counted and shown with the time; a time with hints is not kept as a best time.

## Levels

| Level  | What is needed                                                   |
| ------ | ---------------------------------------------------------------- |
| Easy   | Counting a line, water at the corners, the shape of shown pieces |
| Medium | Also where the ships that are still missing can fit              |
| Hard   | Also following one square a few steps ahead until a rule breaks  |

A puzzle is used at a level only when the easier level is not enough. If forty seas in a row are too easy, the last one is used.

## Daily puzzle

8 × 8, the same for everyone on the same calendar day, easy on Monday and Tuesday, medium from Wednesday to Friday, hard at the weekend. It is saved after each mark and when the page is left, and an unfinished one opens by itself on the next visit that day. Hints do not end the run of days.

Changing how puzzles are made changes every link already sent and the daily puzzle of the current day. Do it only for a fault, and never in passing.

## Motion

Nothing moves. A large hard puzzle can take a moment to make; the old sea fades until the new one is ready. The clock starts at the first mark and stops while the page is hidden.

## Full-screen

The sea grows to the space left by the other rows, and the game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Reasons, notices and the result are announced; the running clock is not. When the puzzle is solved the focus moves to the result. A shown piece also says which square its ship goes on to, a number says how many ships its line has so far, and a hint names its squares. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

Best times without hints, the run of days, today's puzzle with its marks, and the last size and level are kept in `lumi.webgames.sea-battle-solitaire.v1` on the device. A shared link holds the size, the level, the seed, the time and the number of hints in its fragment, which browsers do not send to the server. It does not hold the answer, but the seed is enough to work it out. A damaged link opens a normal puzzle.
