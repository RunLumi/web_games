# Mancala — Moss Garden

## Player promise

You never have to count. Point at a pit, or hold a finger on it, and the board outlines where the last stone will land. Every move is then shown stone by stone, so a reply is never a mystery.

## Visual identity

A mossy garden with smooth hollows and bright pebbles, apart from the dark court of Gomoku, the blue lake of Reversi, the cocoa tray of Four in a Row and the white paper of Dots and Boxes:

- Pale mist `#eef3dd` ground, moss `#4f6b2a` board, deep hollows `#25350f`.
- Pebbles in cream, coral, sky and honey. Their colors mean nothing; the number in every pit and store is what counts.
- Sun yellow `#ffd23f` outlines the pit being filled, the place where the last move ended and, dashed, the place where a move would end.
- Each side has its number in a dark or a light disc, so color is never the only cue.
- Soft, rounded shapes and one flat shadow under the board. No sound.

Do not use a folding wooden board with glass beads, or the name, the box or the look of any boxed version of this game. Never use a brand as a name or keyword.

Use the supplied Geist face.

## Board and touch

On a phone the two stores lie above and below the pits, so all six pits of a row fit 320 px and are at least 44 px wide. From 700 px the stores stand at the ends. Your own pits and store are always the near ones, also when you move second or open a friend's link. A tap plays. Resting a finger for almost half a second only shows where the move ends. Swipes scroll the page. A mouse shows the same outline and plays on click. Left and right arrows move along a row, up and down change rows; Enter and Space play. The board is one Tab stop.

## Controls

The controls, turns, links and streaks come from the shared `turn-game.tsx`, without its Place button. Opponent, level and avalanche mode lock while a round is under way; New game unlocks them. Undo against the computer takes back its replies too. A move that came in a friend's link cannot be undone.

## Rules in use

Six pits a side, four stones in each. A last stone in your own store gives another turn. In the usual game a last stone in an empty pit of your own goes into your store together with the stones opposite, if there are any. In avalanche mode a last stone in a filled pit picks that pit up and carries on, and nothing is taken. When one side has no stones left to play, the other side keeps its own.

## Levels

Easy mostly plays at random. Medium looks two moves ahead and Hard as far as 150,000 positions reach. In avalanche mode both look only two moves ahead, and Medium also misses some of its extra turns: a deep search takes about 35 of the 48 stones in its first turn, before the player has moved, and that is no game.

## Motion

One stone every 130 ms, every 55 ms while more than 16 steps are waiting, and every 25 ms while more than 60 are. A tap on a pit during a move finishes it at once and plays nothing. Reduced motion shows the finished move with its last place outlined.

## Full-screen

The board widens on large screens. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A pit is named by its owner, its number from 1 to 6 in the direction of play, and its stones. The direction of play stays the same in right-to-left languages. The turn, the last move, both scores and an extra turn are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the mode and the win streaks per level are kept in `lumi.webgames.mancala.v1` on the device. A shared link holds the mode and the list of moves in its fragment, which browsers do not send to the server. Opened links are replayed move by move and ignored when any move is illegal.
