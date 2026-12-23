# Reversi — Night and Day

## Player promise

You always see what a move does before you make it. Dots mark every square you can use, and pointing at one outlines the discs it will turn over.

## Visual identity

A lake between night and day, apart from the dark court of Gomoku, the sand courtyards of Ultimate Tic-Tac-Toe, the peach tray of Four in a Row and the white paper of Dots and Boxes:

- Pale mist `#e9ebfb` ground, blue water `#5168d8` board with fine darker lines.
- Dark discs `#1b1440` carry a pale ring, light discs `#fff8e6` a small amber center. The center marks differ, so color is never the only cue.
- Sun yellow `#ffd84d` rings the newest disc, the pointed square and the discs about to turn.
- Round pills for every control and one flat shadow under the board. No sound.

Do not use a green felt board, or the name, the box or the look of any boxed version of this game. Never use a brand as a name or keyword.

Use the supplied Geist face.

## Board and touch

The eight columns fill a phone from edge to edge: 39 px squares at 320 px and 46 px at 375 px. On the smaller screens a tap reaches the nearest playable square within 22 px of its center, so every playable square has a target of at least 44 px unless another playable square is nearer. A tap plays. Resting a finger for almost half a second only shows the discs that would turn. Swipes scroll the page. A mouse shows the same outline and plays on click. Arrow keys move between squares; Enter and Space play. The board is one Tab stop.

## Controls

The controls, turns, links and streaks come from the shared `turn-game.tsx`, without its Place button. Opponent, level and board size lock while a round is under way; New game unlocks them. Undo against the computer takes back its replies too. A move that came in a friend's link cannot be undone.

## Missed turns

A side without a move misses its turn. The line above the board says who, and keeps its place when it is empty so the board does not move.

## Motion

A new disc settles in 160 ms and turned discs widen in 320 ms. The computer waits at least 350 ms so its reply is seen. Reduced motion removes both.

## Full-screen

The board grows to the space left by the other rows. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A square is named by its row and column, counted from 1 at the top left, and by the disc on it. The order stays left to right in right-to-left languages. The turn, the last move, both scores and a missed turn are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the board size and the win streaks per level are kept in `lumi.webgames.reversi.v1` on the device. A shared link holds the board size and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
