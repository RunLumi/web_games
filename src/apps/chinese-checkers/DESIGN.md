# Chinese Checkers — Violet Star

## Player promise

The star everyone knows, playable at once: two players against each other, or three, four or six around one phone with the computer in any free place. The way of every hop is drawn on the board, so nobody has to ask how a marble got there.

## Visual identity

A deep violet star on pale lilac, with flat, bright marbles, apart from the marigold mill yard, the red cloth of Checkers, the blue lake of Reversi and the green lawn of Minesweeper:

- Lilac `#ebe5fa` ground, violet `#35255a` star, and holes in night violet `#1d1236`.
- Six marbles, each with its own color and its own sign, so color is never the only cue: red with a dot, blue with a ring, yellow with a triangle, green with a cross, purple with a square, white with a bar.
- The holes of the corner to fill wear a thin ring in the color of the player whose turn it is.
- A line in the color of the marble shows its last way, from a small ring where it started. With several opponents the lines of all moves since the player's own last one stay.
- No sound.

The star is drawn as two plain triangles. Do not use wood grain, glass marbles with highlights, dragons, lanterns, brush lettering or any other "Chinese" decoration: the game comes from Germany and the name is only a trade name that stuck. Do not copy the board of any boxed game.

Use the supplied Geist face.

## Board and touch

Tap a marble, then a marked hole. Tap the marble again, or somewhere else, to put it back. On a 320 px phone a hole of the large star is about 23 px wide and one of the small star about 30 px, below the 44 px target of other games, because 13 holes must fit across. So a tap does not have to hit: it goes to the nearest marble that can move or hole that can be reached within 0.85 of a hole, or 0.65 when the tap is inside another hole. Undo takes back a wrong move.

Arrow keys go to the next hole in the row, or to the nearest one in the row above or below. Enter and Space choose and play; Escape puts a marble back. The board is one Tab stop.

Against a friend by link or as the second side, the board is turned so that a player's own corner is at the bottom.

## Controls

For two players the controls, turns, links and streaks come from the shared `turn-game.tsx`. Tables of three, four and six use `Party.tsx`: the first seats belong to the people on this phone, the computer plays the others. Choices lock while a round is under way; New game unlocks them. Another number of players keeps the rules and the level, and ends full screen. Undo goes back to the last move made by a person.

## Rules in use

| Rules                 | Holes | Marbles | Hop                                                    |
| --------------------- | ----- | ------- | ------------------------------------------------------ |
| 10 marbles            | 121   | 10      | over a marble next to it                               |
| Short game, 6 marbles | 73    | 6       | over a marble next to it                               |
| 10 marbles, long hops | 121   | 10      | over the first marble in a line, landing as far behind |

A turn is one step or any number of hops, never both. Marbles may stop in any corner and may leave the goal again. Three players sit at every other corner and move into empty ones. Four players leave two opposite corners empty.

The first player to fill the opposite corner wins and the round ends. From turn 31 of each player (turn 21 in the short game) a corner also counts as full when others' marbles sit in it, as long as one is the player's own; otherwise one marble that never leaves home could stop a win forever. A player with no possible move misses the turn. After 200 turns each the game is a tie.

## Levels

Easy looks one move ahead and plays any forward move about a third of the time. Medium plans two of its own moves. Hard also reads five moves of both sides while the two sides are still mixed, and plans four of its own once they have passed each other. At tables of three or more every level plans only its own moves. No level overlooks a win.

## Motion

A marble travels its way hop by hop, 150 ms each and at most 0.9 s. Reduced motion shows the result at once; the line of the way stays.

## Full-screen

The star grows with the height of the screen. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A hole is named by its row from the top and its place in that row, as the player sees the board, and by the marble in it. The turn, the instruction, the last move and the marbles home are announced together; with several computers their moves are announced in one piece when it is a person's turn again. Machine-draft copy stays marked until a native tester corrects it.

## Data

For two players the level, the rules and the win streaks are kept in `lumi.webgames.chinese-checkers.v1`. The number of players and the settings of larger tables are kept in `lumi.webgames.chinese-checkers.table.v1`. A shared link holds the rules and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
