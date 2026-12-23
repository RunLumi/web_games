# Nine Men's Morris — Mill Yard

## Player promise

One of the oldest board games, playable at once. The line under the turn always says what to do now: place, move, fly or take. Four sets of rules cover the versions people know, from a short game with 6 pieces to 12 pieces with diagonal lines.

## Visual identity

A sunlit mill yard with grain-yellow ground and round millstones, apart from the red cloth of Checkers, the moss of Mancala, the blue lake of Reversi and the cocoa tray of Four in a Row:

- Flour `#fff5dc` ground, marigold `#f6bd4a` board, one flat shadow `#a86a0c` under it, and lines in dark ink `#3a2203`.
- Flour-white stones `#fffaf0` that move first, and deep teal stones `#0f4c5c` with grooves, so color is never the only cue.
- Leaf green `#a8e05f` marks what can be played: the rim of a stone that can move, and a small dot on a point it can go to. White was tried first and looked like more stones.
- Poppy red `#c2281d` appears only for a mill: the line that was made, and a ring and a cross on every piece that may be taken.
- The piece just taken stays as a faint ghost until the next move.
- No sound.

Do not use wood grain, parchment, medieval lettering, or the look of any boxed or video game version.

Use the supplied Geist face.

## Board and touch

Tap an empty point to place a piece. Later, tap a piece and then a point. The only piece that can move is already chosen. On a 320 px phone the board fills the width, and each point is a 44 px target. Arrow keys go to the next point in that direction, Enter and Space choose and play. The board is one Tab stop.

Dots beside each name show the pieces still to be placed; the number counts all pieces a side has left.

## Controls

The controls, turns, links and streaks come from the shared `turn-game.tsx`, without its Place button and with a list of rules. Opponent, level and rules lock while a round is under way; New game unlocks them. Undo steps back from taking a piece to choosing one. A move that came in a friend's link cannot be undone.

## Rules in use

| Rules            | Points | Extra lines | Flying with three pieces |
| ---------------- | ------ | ----------- | ------------------------ |
| 9 pieces         | 24     | none        | yes                      |
| 9 pieces, no fly | 24     | none        | no                       |
| 6 pieces         | 16     | none        | no                       |
| 12 pieces        | 24     | diagonals   | yes                      |

A new mill takes one piece, also when one move makes two mills. A piece in a mill is safe unless all pieces of its side are in mills. A side with two pieces left, or with no move, loses. A game is a tie when a position comes up three times, after 50 moves each without a piece being taken, or when the board is full. Some tournament rules for Morabaraba add limits on re-making a mill and a shorter tie count; these are left out. The Zulu page starts with 12 pieces, every other page with 9.

## Levels

Easy plays at random about a third of the time and otherwise looks one move ahead. Medium looks three moves ahead. Hard looks as far as 250,000 positions reach.

## Motion

A placed stone settles in 180 ms and a moved one slides in 240 ms. Reduced motion shows both at once.

## Full-screen

The board widens on large screens. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A point is named by its row and column on the grid and the piece on it. The turn, the instruction, the last move and the pieces left are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the rules and the win streaks per level are kept in `lumi.webgames.nine-mens-morris.v1` on the device. A shared link holds the rules and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
