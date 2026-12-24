# Backgammon — Evening Inlay

## Player promise

A board you can really hit with a thumb, dice that nobody can bend, and the rules people grew up with: backgammon, long nardy, plakoto, or three checkers for a short break.

## Visual identity

An inlaid board on an evening café table, apart from the red cloth of Checkers, the mill yard of Nine Men's Morris and the squared paper of Sea Battle:

- Table in deep plum `#4a2347`, board frame almost black `#24102a`, field of pale wood `#f7ead0`.
- Points alternate saffron `#e5a03a` and teal `#2b7f7b`, like glazed inlay.
- Ivory checkers with a brown rim against plum checkers with a pale inner ring, so the sides differ without color.
- Blue `#1767d2` rings and dots mean "you can move this" and "it can go here". A dashed rose ring shows where the last turn ended. Gold `#ffd34e` marks the one button to press next.
- Round pills for controls, no straight ink outlines. No sound.

Do not use casino felt, chips, money, doubling stakes, or the look of any other backgammon app.

Use the supplied Geist face.

## Phone board

Lying flat, twelve points and a bar leave a strip of about 24 px per point on a 320 px phone. Here the board is turned on its side below 700 px: each point is a row about 150 px wide and 30 to 40 px high, with both homes at the bottom. That is lower than the 44 px we aim for; taller rows would push half the board off the screen. The dice and their buttons stand above the board, so a new player sees the roll first. Wide screens show the usual flat board. The order of the points is the same in both, and never flips in right-to-left languages.

## Moving

Dice are thrown by the game. Tap a checker and the places it can reach light up, with one die or with several; tap one to go. A checker with a single way to go moves at once. A checker on the bar is picked already. Undo takes back single steps until the turn is ended. The turn ends with its own button, also when no move is possible, so the roll can always be read. Only steps that keep as much of the roll as possible are offered; when just one of two dice can be used, it is the higher one.

Arrow keys walk to the nearest place on the screen, Enter and Space choose. The board is one Tab stop.

## Rules in use

| Rules      | Checkers | Start                     | A lone checker             | Extra                                                                                                                                        |
| ---------- | -------- | ------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Classic    | 15       | 24, 13, 8 and 6           | is hit and goes to the bar | the two opening dice are the first roll                                                                                                      |
| Long nardy | 15       | all on 24, same direction | blocks the point           | one checker leaves the start per turn (two on a side's first turn with 3-3, 4-4 or 6-6); six points in a row only with an opponent past them |
| Plakoto    | 15       | all on 24                 | is pinned                  | a checker pinned on its start loses, unless the winner still has checkers on its own start; both pinned is a draw                            |
| Quick      | 3        | 24, 23 and 22             | is hit and goes to the bar | as classic                                                                                                                                   |

Not offered: the doubling cube, double and triple wins, matches to a number of points, and Fevga. Pages in Russian, Ukrainian, Kazakh, Armenian and other languages where that is the usual game start with long nardy; all others start with classic.

## Dice

One random number fixes every roll of a game before the first move. A roll depends on that number and the number of the turn, not on the moves, the player or the level. The computer sees the board and the roll on the table.

## Levels

The computer weighs every way to play the roll: the race, loose checkers and how many rolls hit them, held points, walls and pins. Easy misjudges a lot, medium a little. Hard also weighs the other side's best answer to each of the 21 rolls.

## Challenge

After a win against the computer, the shared link holds the rules, the level, the number that fixes the dice and the number of turns. It holds no moves. The friend plays the same computer with the same rolls. Challenge games do not count for the win streak, because the link can be opened again once the dice are known. There are no turn-by-turn links: a sender could open one, see the roll to come and choose another move.

## Motion

Dice turn in for 260 ms and the last checker lands in 220 ms. Reduced motion shows both at once.

## Full-screen

The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A point is named by its number and the checkers on it. The turn and the last moves are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the rules and the win streaks per level are kept in `lumi.webgames.backgammon.v1` on the device. Moves and dice are never stored or sent; leaving the page ends the game.
