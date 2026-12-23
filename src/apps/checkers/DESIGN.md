# Checkers — Picnic Cloth

## Player promise

These are the rules you grew up with. Checkers, damas, шашки and dama are not one game, so the page starts with the rules usual for its language and offers five others by name. Every piece that can move wears a bright rim, so a forced capture is never a riddle.

## Visual identity

A warm picnic cloth with thick, matte counters, apart from the dark court of Gomoku, the blue lake of Reversi, the cocoa tray of Four in a Row, the white paper of Dots and Boxes and the moss of Mancala:

- Peach `#fdeee6` ground, brick `#c8452f` and light peach `#ffdcc9` squares, one flat shadow `#8f2c1b` under the board.
- Plum counters `#2b1130` with a lilac ring, and cream counters `#fff7ea` without one, so color is never the only cue.
- A king carries a crown.
- Mint `#a9ffe4` marks what can be played: the rim of a piece that can move, and the dot on a square it can go to.
- The Turkish board has no checks: every square is used, so all are the same color with thin lines.
- No sound.

Do not use wood grain, a red and black box-lid look, or the name or look of any boxed version of the game.

Use the supplied Geist face.

## Board and touch

Your own pieces are always at the bottom, also when you move second or open a friend's link. Tap a piece and then a square, or drag the piece there. A piece in the middle of a capture, or the only one that can move, is already chosen. On a phone the squares of the 10 × 10 board are about 31 px, under the 44 px guideline, so a tap reaches the nearest playable square or piece within 22 px of its center. A finger that starts on a playable piece drags it; anywhere else it scrolls the page. Arrow keys move over the board as it is seen, Enter and Space choose and play. The board is one Tab stop.

## Controls

The controls, turns, links and streaks come from the shared `turn-game.tsx`, without its Place button and with a list of rules instead of a checkbox. Opponent, level and rules lock while a round is under way; New game unlocks them. Undo takes back one jump at a time inside a longer capture. A move that came in a friend's link cannot be undone.

## Rules in use

| Rules         | Board                 | Plain pieces take    | Kings        | Which capture                           |
| ------------- | --------------------- | -------------------- | ------------ | --------------------------------------- |
| American      | 8 × 8                 | forward              | one square   | any                                     |
| International | 10 × 10               | both ways            | any distance | the most pieces                         |
| Brazilian     | 8 × 8                 | both ways            | any distance | the most pieces                         |
| Russian       | 8 × 8                 | both ways            | any distance | any; crowned in the middle of a capture |
| Spanish       | 8 × 8, mirrored       | forward              | any distance | the most pieces, then the most kings    |
| Turkish       | 8 × 8, straight lines | forward and sideways | any distance | the most pieces                         |

A side that cannot move loses. A game is a tie when a position comes up three times, after 40 moves each without a capture or a plain move, and in Turkish rules when one piece each is left. National bodies have further endgame rules, such as shorter limits for three kings against one; these are left out. Italian, German, Czech and other house rules are not offered; those pages start with the nearest set.

## Levels

Easy plays at random about a third of the time and otherwise looks one move ahead. Medium looks three moves ahead. Hard looks as far as 120,000 positions reach. All follow captures to the end.

## Motion

A piece slides to its square in 220 ms, one jump after another. Reduced motion shows it there at once.

## Full-screen

The board widens on large screens. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A square is named by its row and column, its piece and whether it is a king. The turn, a forced capture, the last move and the pieces left are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the rules and the win streaks per level are kept in `lumi.webgames.checkers.v1` on the device. A shared link holds the rules and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
