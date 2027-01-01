# Word Search — Highlighter Pens

## Player promise

Find the words, or make a puzzle from your own and send or print it at once. No account, and nothing is uploaded.

## Visual identity

A puzzle page lies on a desk pad the yellow of a highlighter, with a tin of six pens.

- Pad yellow `#ffe9a8` for the page, cream `#fffdf5` for the board, violet ink `#211a3f` for letters, violet `#57289c` for the main button, the daily puzzle and the choice.
- Six pens: yellow `#ffd83d`, pink `#ffb0cf`, green `#a5e89a`, blue `#9bd9ff`, orange `#ffc08a` and violet `#d2bcff`. A found word gets a broad round stroke below its letters. Strokes that cross mix.
- The word in the list takes the colour of its stroke, a tick and a line through it, so colour is never the only sign.
- No lines between the squares: a grid would hide the letters.
- Geist for letters and words, Geist Mono for the clock. No sound.

## Boards

| Level  | Board   | Words | Directions                |
| ------ | ------- | ----- | ------------------------- |
| Easy   | 8 × 8   | 6     | across and down           |
| Medium | 10 × 10 | 8     | and the two diagonals     |
| Hard   | 12 × 12 | 12    | all eight, also backwards |

A direction is drawn before a place, or most words would lie across. Empty squares get letters from the words of the language, as often as they occur there. No word of a ready puzzle stands on the board twice, and short rude words in large languages are filled again.

Each language has eight themes of 14 words in `words/<locale>.json`, and "Mixed" draws from all of them. `letters.ts` splits words into squares: vowel signs and joined consonants stay with their letter. It does not use `Intl.Segmenter`, because browsers disagree about joined consonants.

Changing how puzzles are made, or the words, changes every link already sent and the puzzle of the current day in that language. `tests/fixtures/word-search.json` guards this. Links with a player's own words hold the finished board and never change.

## Board and touch

Letters fill the phone from edge to edge: 39 px squares on 8 × 8 and 26 px on 12 × 12 at 320 px. A drag snaps to the nearest of the eight directions, so the finger need not be exact, and the letters under it are shown above the board. Two taps, on the first and the last letter, do the same. Both directions count, and so does any other place where the word stands.

The board is one Tab stop. Arrow keys go from square to square, and Space or Enter chooses the first and the last letter. Arabic, Hebrew and their neighbours start at the right.

## Hints

The first press rings the square where the next word of the list starts. The second one marks the word. A time with hints is not kept as a best time.

## Own words

2 to 20 words with 2 to 15 letters, one on each line or separated by commas. Spaces and hyphens stay in the list and are left out on the board. The board grows up to 16 × 16 when words need room. With very few letters a short word can stand there twice; each place counts. A list of both directions follows most of its words. “Clear” takes the marks away for the next player. The link holds the title, the board and the words in its fragment, which browsers do not send to a server; the page says that anyone with the link can read them.

## Print

The button, and the print command of the browser, give two sheets: the puzzle with its words, and the answers. Nothing else of the page is printed. The strokes on the answers are grey, so they need no colour.

## Daily puzzle

The same for everyone who plays in one language on the same calendar day: another theme every day, 10 × 10 from Monday to Friday and 12 × 12 at the weekend. Hints do not end the run of days.

## Motion

A new stroke darkens in 300 ms, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the screen. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Found words, misses, hints and the result are announced; the running clock is not. Each square says its letter, row and column. When the last word is found the focus moves to the result. Do not claim health or learning benefits. Machine-draft copy and word lists stay marked until a native tester corrects them.

## Data

In `lumi.webgames.word-search.v1.<locale>`: one unfinished puzzle of each theme and level and one from a friend, best times without hints, the run of days and the last choice. In `lumi.webgames.word-search.own.v1`: the link of the last puzzle with own words, what is found in it, the time and the hints. Both stay on the device. A damaged link opens a normal puzzle and says so.
