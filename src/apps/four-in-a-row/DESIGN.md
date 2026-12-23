# Four in a Row — Biscuit Tray

## Player promise

One gesture, one disc. The board shows where a disc will land before it falls, so a loss is never a slip of the finger.

## Visual identity

A warm kitchen tray, apart from the nine sand courtyards of Ultimate Tic-Tac-Toe, the dark court of Gomoku and the white paper of Dots and Boxes:

- Peach `#ffe4d6` ground, cocoa `#4a2318` tray, cream `#fff6ef` behind the round holes.
- X is a mint-green disc `#0b5d55` and O a berry disc `#c22a5e`, each stamped with its white mark. The marks differ, so color is never the only cue.
- Honey `#ffc857` rings the newest disc, the winning row and the focused column.
- Round shapes everywhere: pill controls, soft corners, one flat shadow under the tray. No sound.

Do not use a blue board with red and yellow discs, or the name, the box or the look of any boxed version of this game. Never use a brand as a name or keyword.

Use the supplied Geist face.

## Board and touch

A whole column is one target, about 39 × 235 px on a 320 px phone and wider in full screen. A touch shows a pale disc where the move would land. Sliding moves it to another column, letting go drops it, and moving well away from the board cancels. Up and down swipes still scroll the page, and a second finger on the board cancels the move. A mouse shows the same pale disc and drops on click. Left and right arrows move between columns; Enter and Space drop. The board is one Tab stop. On the large board a column is about 30 px wide on that phone, which is why sliding matters.

## Controls

The controls, turns, links and streaks come from the shared `turn-game.tsx`, without its Place button. Opponent, level and board size lock while a round is under way; New game unlocks them. Undo against the computer takes back its reply too. A move that came in a friend's link cannot be undone.

## Motion

A disc falls behind the tray in 185 to 455 ms, longer for a lower space. The computer waits at least 350 ms so its reply is seen. Reduced motion removes the fall.

## Full-screen

The board grows to the space left by the other rows and never drops below 18 rem. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A column is named by its number, counted from 1 at the left, and lists its discs from the bottom up as X and O. Columns keep their left-to-right order in right-to-left languages. The turn, the last move and the columns of a winning row are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the board size and the win streaks per level are kept in `lumi.webgames.four-in-a-row.v1` on the device. A shared link holds the board size and the list of columns in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
