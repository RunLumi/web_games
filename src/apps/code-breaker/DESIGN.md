# Code Breaker — Button Tin

## Player promise

Find the secret row from the answers alone. Nobody loses: there is no last try, only fewer or more guesses. A player can also hide a code for a friend.

## Visual identity

A sewing tin: teal enamel `#0e5a5e` outside, a stitched linen tray `#f7ecd6` with the guesses, and round buttons in eight colours.

- Brass `#ffcf70` marks what to press next: the place to fill, “Check” and the daily code. Brick red `#a93218` rings the answer that a hint is about.
- Every colour has its own shape (red triangle, blue square, yellow diamond, green plus, purple ring, orange moon, white star, black bars), so nobody has to tell the colours apart.
- An answer is made of dots: full for the right place, a ring for the wrong place, a dash when nothing is right. The two are explained above the guesses all the time.
- Geist Mono for digits, row numbers and the clock, Geist for words. No sound.

The best-known board game with this idea is a brand. Do not use its name, its peg board or its box art, here or in translations.

## Rules

Four levels: 4 of 6 colours, each once at most; 4 of 6 with repeats; 5 of 8 with repeats; and 4 different digits from 0 to 9, the old paper game called bulls and cows. Each button of the code counts once in an answer, so a colour guessed twice is not counted twice.

After each guess the game says how many codes still fit every answer. It never says which. Where nothing repeats, a colour that is used again moves to the new place.

## Hints

The first tap says something, the second does it. If the row is full, the hint tells whether it can still be the code, and rings the first answer that it contradicts. If not, it shows a code that fits every answer and splits the others well. The shown code stands in the row, so it can also be checked or changed by hand. It is chosen from what the player can see, never from the secret code. A result with hints is not kept as a best one.

## Links

A seed gives a code. A shared result opens the same code with the number of guesses to beat. For “Make a code” the game looks for a seed that gives the chosen code, so both kinds of links look alike; all counts are 0 in the second one. The code cannot be read from the link at a glance, but somebody who runs the rules can work it out.

Do not change the order of the levels or how a seed gives a code: it changes every link already sent and the code of the current day. `tests/fixtures/code-breaker.json` guards this.

## Daily code

The same for everyone on the same calendar day: 4 of 6 with repeats from Monday to Friday, 5 of 8 at the weekend. Hints do not end the run of days.

## Touch and keyboard

Places are 50 px, keys at least 48 px high. A key fills the ringed place, then the ring moves to the next empty one; tapping a place moves the ring there. On a keyboard 1 to 8 are the colours in the order of the keys, 0 to 9 the digits, Backspace erases, the arrow keys move along the row, and Enter in the row checks it. The row reads from left to right in every language.

## Motion

The dots of an answer appear one after another in under half a second, and at once with reduced motion.

## Full-screen

The keys stay at the lower edge while a long list of guesses scrolls. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Every answer, hint and notice is announced; the running clock is not. A guess is read as the names of its colours, then both counts. At the end the focus moves to the result. Do not claim health or intelligence benefits. Machine-draft copy stays marked until a native tester corrects it.

## Data

One unfinished code of each level and one from a friend, the fewest guesses without hints, the run of days and the last choice are kept in `lumi.webgames.code-breaker.v1` on the device. A link holds the level, the seed, the time, the hints and the number of guesses in its fragment, which browsers do not send to the server. A damaged link opens a normal game.
