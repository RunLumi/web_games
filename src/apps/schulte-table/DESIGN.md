# Schulte Table — Light Box

## Player promise

You always know which number to find and how you stand against the run you are racing. Nothing on the screen gives away where a number is.

## Visual identity

An optician's light box: black figures on a lit panel, set in a pale mint room. It stands apart from the dark instrument panel of Mental Math Sprint, the blue lake of Reversi, the ruled paper of Sea Battle and the moss of Mancala:

- Mint `#cfe9e4` room, lit panel `#fbfffd`, ink `#0d2422`, thin lines `#7fa8a1`.
- The red and green of an eye chart: green `#0a6b45` for Start and your own pace, red `#b5162b` for the red count.
- A red number is white on a filled red square and a black one is dark on a light square, so the two counts differ in lightness as well as colour.
- Square corners, 2 px ink frames, no shadows and no sound.
- Geist Mono for every figure, Geist for words.

## Table and touch

The squares touch each other with no gaps, so no tap falls between them. On a phone the table runs from edge to edge: a 7 × 7 square is 44 px at 320 px. A found number turns pale and stays in place. A second tap on it does nothing. A wrong tap shakes the square, draws a frame around it and is counted; it costs only the time it took.

The numbers are hidden until Start, because the clock begins when they appear. The arrow keys move between squares; Enter and Space tap. The table is one Tab stop and reads from left to right in every language.

## The race

With a saved run, or a table from a friend, two bars show how many numbers each run has found so far. The rival's bar is striped. The bars never show a place in the table. On a friend's table the friend is the rival, and that run is not saved as a best time, because the same link can be opened again.

## Settings

Size and order sit below the table and the row above it has a fixed height, so the table does not move during a round. The number to find is drawn like the square it is on. Misses are a cross and a number there, because a word leaves too little room for the labels in many languages. Size and order lock while the clock runs. Changing them leaves a friend's table.

## Motion

A miss shakes for 300 ms and a bar grows in 120 ms. Reduced motion removes both. The clock stops while the page is hidden.

## Full-screen

The table grows to the space left by the other rows. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Make no claim about health, intelligence or reading speed. The number to find, each miss and the result are announced; the running clock is not. When a round ends the focus moves to the result, so a repeated Enter cannot start the next one. In the red and black order each square names its colour. Machine-draft copy stays marked until a native tester corrects it.

## Data

The fastest run for each size and order and the last settings are kept in `lumi.webgames.schulte-table.v1` on the device. A shared link holds the size, the order, the seed of the table and the time of each step in its fragment, which browsers do not send to the server. A damaged link opens a normal game.
