# Ultimate Tic-Tac-Toe — Nine Courtyards

## Player promise

A game everyone half knows, with one rule that is hard to explain and easy to see. The board always answers two questions: where may I play now, and where will this move send my opponent?

## Visual identity

Nine tiled courtyards on warm sand, in daylight, unlike the dark court of Gomoku and the white paper of Dots and Boxes:

- Sand `#f3e4cc` ground, cream `#fffaf0` tiles, plum `#2e1b3f` lines and text.
- X is cobalt `#1b3fb0`, O is brick `#a83216`. The shapes differ, so color is never the only cue.
- Boards open for this move have cream tiles, plum lines and a marigold `#ffc13b` edge. The others sink into the sand.
- A won board is sealed with one large white mark on its winner's color. The small marks stay faintly visible.
- Nearly square corners and flat fills. No gradients, wood or stone texture, and no sound.

Use the supplied Geist face.

## Showing where a move leads

The square under the finger, mouse pointer or keyboard focus marks its target board with a dashed frame, and a line under the board names it. If that board is finished, every open board gets the frame. This line keeps its height when empty, so nothing jumps.

## Board and touch

Squares are about 31 px on a 320 px phone, below a fingertip. A finger therefore aims first: the first tap shows a faint mark and the target board, and a second tap or the full-width Place button (46 px high) plays it. A mouse click or the Enter and Space keys play at once. Arrow keys cross all nine boards; the whole board is one Tab stop. Every other control is at least 44 × 44 px.

## Controls

The controls, turns, links and streaks come from the shared `turn-game.tsx`, as in Gomoku. Opponent, level and the tie rule lock while a round is under way; New game unlocks them. Undo against the computer takes back its reply too. A move that came in a friend's link cannot be undone.

## Motion

A mark lands in 160 ms. The computer waits at least 350 ms so its reply is seen. Reduced motion removes the landing.

## Full-screen

The board grows to the space left by the status and action rows and never drops below 18 rem. The court scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A square is named by its board and its place, both counted from 1, with X or O. Boards keep their left-to-right order in right-to-left languages. The turn, the open boards, the last move and the board it leads to are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the tie rule and the win streaks per level are kept in `lumi.webgames.ultimate-tic-tac-toe.v1` on the device. A shared link holds the rule and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
