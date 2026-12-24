# Sequence Memory — Stained Glass

## Player promise

You always know whether to watch or to repeat, how long the sequence is and which score you are chasing. A mistake shows the light that was due, and the sequence can be watched once more.

## Visual identity

A round-headed chapel window in a sandstone wall: dark coloured panes set in lead, lit from behind one at a time. It stands apart from the mint light box of the Schulte Table, the dark instrument panel of Mental Math Sprint and the lanterns of Sea Battle Solitaire:

- Sandstone `#ece4d6`, lead `#24222b`, candle gold `#ffdc6b` for the one main action, wine `#7a1531` for progress and focus.
- 3 × 3 and 4 × 4 panes are all cobalt and light up in gold, so only the place matters.
- The four large panes have a colour and a shape each: wine circle, green triangle, cobalt square, amber diamond. A lit pane turns from dark to nearly white and its shape is filled, so nothing depends on colour alone. The layout, colours and notes are our own and copy no toy.
- Pills and round buttons, no shadows, Geist Mono for figures.

## Window and touch

On a phone the window runs almost from edge to edge: a pane of 4 × 4 is over 65 px at 320 px. The score, the task and the window keep their places during a game. Panes read from left to right in every language. The window is one Tab stop: arrow keys move, Enter and Space tap, and on up to nine panes the digits 1 to 9 tap directly.

## Light and time

A step takes 0.62 s and in long sequences down to 0.42 s, with a dark gap after each. That stays below three flashes a second. Lights switch at once and nothing moves, so reduced motion needs no second version. A page that was hidden during the playback shows the sequence again from its first step. There is no time limit for an answer.

## Two players

One phone, no playback: a player repeats the sequence and adds one light, and the other has watched the taps. The first mistake loses.

## Sound

Off until the player turns it on; the choice is then kept. Each pane has its own soft note from a pentatonic scale (a major chord on four panes). Sound is never needed.

## Full-screen

The window grows to the space left by the other rows. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Make no claim about health, intelligence or a trained memory, and name no toy or test brand. After each playback a screen reader hears the numbers of the panes, then the task; after a mistake it hears which pane was wrong and which was due. When a game ends the focus moves to the score, so a repeated Enter cannot start the next one. Machine-draft copy stays marked until a native tester corrects it.

## Data

The longest sequence for each board and order, and the last settings, are kept in `lumi.webgames.sequence-memory.v1` on the device. A shared link holds the board, the order, the seed and the score in its fragment, which browsers do not send to the server. A damaged link opens a normal game.
