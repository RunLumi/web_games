# Snakes and Ladders — Printed Cloth

## Player promise

Throw, climb and slide with 2 to 6 people on one screen or against the computer. Or make the board yourself: your questions, your ladders and snakes, to play, send or print. No account, and nothing is uploaded.

## Visual identity

The game comes from India, and the board looks like cotton printed by hand with wooden blocks.

- Raw cotton `#f7e6cf` for the cloth, `#fffaf0` and `#f3dcb9` for the squares, plum ink `#2a1a2e` for numbers and text.
- Madder red `#a3203c` for the frame and the main button, indigo `#2c3c8c` for making a board, turmeric `#ffd257` for squares with a question.
- Snakes are indigo, leaf green or madder, with a row of stitched dots, a round head and a tongue. Ladders are brown wood with rungs. Shape tells them apart, not colour.
- Six pieces: red, blue, green, violet, orange and black. Each has its number on it, and so has its button in the list of players.
- Numbers and question marks lie above snakes and ladders with a pale edge, so nothing hides them.
- Geist for everything. No sound.

## Boards

| Size    | Squares | Ladders | Snakes | Average throws of a ready board |
| ------- | ------- | ------- | ------ | ------------------------------- |
| 6 × 6   | 36      | 3       | 3      | 18 at most                      |
| 8 × 8   | 64      | 5       | 5      | 30 at most                      |
| 10 × 10 | 100     | 7       | 7      | 42 at most                      |

Ready boards come from a seed. Ladders and snakes do not cross and keep clear of each other's ends. The average number of throws is worked out from the board, not tried: each square gives one equation. It counts one player's throws and leaves out questions.

A link holds the whole board, never a seed, so the generator may change without changing a board that was sent.

## Rules

The piece starts in front of square 1. A throw that is too high bounces back from the last square; this can be turned off. A six gives another throw only when that is turned on. Ladders and snakes do not follow one another, because no square belongs to two of them. A board on which a piece could be stuck for good is refused.

The die is thrown with the random numbers of the browser, and a number that would favour the low faces is thrown again.

## Own boards

- Up to 40 questions or tasks, one on each line, 100 characters at most, and together no more than one link can hold (8 KB, about 2,700 Chinese characters). `12: text` chooses the square; the others are spread evenly. `text | answer` adds an answer that stays hidden until someone asks for it.
- Times tables and sums are added with one tap and need no translation.
- Ladders and snakes are typed as `4-25, 27-5`. Digits of every script count. The board beside the form follows at once. With other ladders and snakes, a question on one of their squares looks for a new one.
- On a question, “Done” keeps the piece where it is and “Go back” returns it to where the throw began. The computer reads no questions.

## Board and touch

Every move is one large button under the board, in the colour of the player whose turn it is, so the board needs no touch and its squares can be small: 31 px on 10 × 10 at 320 px. Tapping a player lets the computer play for them. Space and Enter throw. The board is one picture for screen readers, which hear its ladders and snakes, and after each throw the player, the number, the squares and the ladder or snake.

## Print

The button, and the print command of the browser while the game is open, give the board on one page with short questions in the squares. Answers and questions of more than 36 characters (18 in Chinese, Japanese and Korean) go to a second page. Snakes and ladders are grey, so they need no colour.

## Motion

The die tumbles for half a second, the piece walks square by square and then glides along the ladder or snake. With reduced motion it is there at once. Nothing else moves. The computer waits while the page is hidden.

## Full-screen

The board grows until it fills the height that the buttons leave. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Do not claim learning benefits, and do not say that one game can be shared between phones: a link sends the board only. Chance decides everything, and there are no stakes. Machine-draft copy stays marked until a native tester corrects it.

## Data

In `lumi.webgames.snakes-and-ladders.v1`: the board on the table with its game, who the computer plays for, the two rules, the games won, and under `.own` the last board made here, also when it began as a friend's. Both stay on the device. A damaged link opens a normal board and says so.
