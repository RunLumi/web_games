# Gomoku — Jade Court

## Player promise

Five in a row, ready to play on first sight: against the computer, across a table on one phone, or slowly with a friend through links. The board is the whole screen's subject. Everything else stays in thin rows around it.

## Visual identity

A dark jade court with chalk-thin lines, unlike the white paper of Dots and Boxes and the hex board of Hex Path Blocker:

- Deep jade `#0a3733` around the board, jade `#0f4d48` on it, grid lines `#3c8078`.
- X is amber `#ffd27a`, O is mist white `#f1fffb`. The shapes differ, so color is never the only cue.
- The last move sits on a lighter jade square. A winning row turns to dark marks on mist squares.
- Opposite corners are cut differently (large and small radius) on the court and its buttons.

Use the supplied Geist face. No wood texture, no stones, no gradients, no sound.

## Board and touch

A 15 × 15 board gives squares of about 21 px on a 320 px phone, well below a fingertip. The square is therefore never the only touch target:

- A finger aims first. The first tap puts a faint mark on the square and lights its whole row and column. A second tap on the same square, or the full-width Place button (46 px high), plays it. Another square moves the aim.
- A mouse click or the Enter and Space keys play at once. Arrow keys move between squares; the board is one Tab stop.
- Every other control is at least 44 × 44 px.

## Controls

Opponent tabs sit above the board. Level, win streak and the blocked-five rule sit below it. They lock while a round is under way, so a stray tap cannot throw a game away; New game unlocks them. Undo against the computer takes back its reply too. A move that came in a friend's link cannot be undone.

## Motion

A mark lands in 140 ms. The computer waits at least 350 ms so its reply is seen. Reduced motion removes the landing.

## Full-screen

The board grows to the space left by the status and action rows and never drops below 18 rem. The court scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Squares are named by row and column with X or O. The board keeps its left-to-right order in right-to-left languages. Turn, waiting and result messages are announced together with the aimed square, the last move or the winning row. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the rule and the win streaks per level are kept in `lumi.webgames.gomoku.v1` on the device. A shared link holds the rule and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
