# Bingo Caller and Cards — Village Hall

## Player promise

One person calls, everyone else gets a card of their own from one link. The caller draws 1 to 75, 1 to 90 or words you typed, reads them aloud on request and checks a card by its five-letter code. Print as many cards as the room needs. No account, no player limit, nothing is uploaded.

## Who it is for and how they arrive

A host: someone with a party, a class, a family call or a club night. They search for a bingo caller, a bingo card generator or bingo to play with friends, then send one link to the group. Each person who opens it is a new visitor, which is why this game was chosen.

## Visual identity

A village hall on bingo night: green felt table, cream cards and a round ink dauber.

- Felt `#0f3d36` and `#0a2b26`, card cream `#fff8e7` with rule `#d9cba6`, ink `#16202a`.
- The dauber is a raspberry `#a3134f` disc stamped over the square, with the number in white on it. Brass `#ffd166` is the main button, the called number and a finished line. A finished line also gets a dark border, so colour is not the only sign.
- The called number sits in one big ball with a raspberry rim. It drops in unless reduced motion is on.
- Geist for everything. Card codes are in the system's monospace letters. Tabler outline icons.
- Sound is off until the caller turns it on, and uses the voice of the device.

## Rules

- 1 to 75: a 5 × 5 card with the letters B I N G O, fifteen numbers under each letter, and a free middle. Rows, columns and the two diagonals are lines. Marking every number is a full card.
- 1 to 90: a ticket of 3 rows and 9 columns with 15 numbers, five in each row. Columns hold 1–9, 10–19 and so on up to 80–90. A row is a line; then two lines; then the full card.
- Own words: 9 to 75 words or short phrases of up to 40 characters. From 9 the card is 3 × 3 (free middle), from 16 it is 4 × 4, from 25 it is 5 × 5 (free middle).

On a phone the 90-number ticket shows the five numbers of a row side by side, because nine columns would leave squares too small for a finger. The printed ticket keeps the blank squares.

## Link, cards and fairness

The link holds the kind of game, a number that names the set, the title and the words. It does not hold the order of the calls: that is drawn on the caller's device, so nobody with the link can know what comes next. It does not hold a card code either: every phone draws its own from the browser's random numbers.

A card is made from the set and its code, so the caller's device can rebuild it. The check counts only numbers that were called, whatever the player marked. There is no server, so the page cannot know whether someone opened several cards: as at a real table, the caller decides.

Cards that were sent or printed stay good: "New round" keeps the set, each of the three kinds keeps its own round while another is on the table, and the same list of words again is the same set. A phone that has marked a square offers no other card for that game. Opening the check stops the automatic calls.

## Full-screen layout

The full-screen button sits at the top. In full screen the felt fills the window and scrolls; from 768 px wide the card and the ball grow. Escape leaves, and a fixed CSS layout takes over where the browser refuses native full screen.

## Saved data

The caller's rounds (set, order, number of calls, own card, the last list of words) and the cards of the last five invitations, only in this browser.

## Accessibility

Squares are buttons with a pressed state and at least 44 × 44 CSS px on the screen sizes tested. On a card of words the squares grow downwards and the letters shrink until the longest word fits; on a narrow phone a very long word can still be divided. The called number, the card's state and a checked card are announced. Everything works with the keyboard. The list of called numbers marks them by background and weight and says so to screen readers.
