# Crossword Maker — Lido Tiles

## Player promise

Type your words and clues, and the crossword is ready to play, send or print. No account, and nothing is uploaded. Whoever has no words yet solves a picture crossword at once.

## Visual identity

A lido on a hot day: white tiles lie in turquoise water, and the numbers look like depth marks on the edge of the pool.

- Water `#8fdbe3` for the page, shallow water `#d8f3f5` for clues and buttons, white tiles, navy `#0b2b45` for letters and the delete key, coral `#a8211a` for the main button and the daily puzzle.
- The word that is being solved is pale yellow `#fff0a6`, the chosen tile is sun yellow `#ffc83d` with a navy frame, so colour is never the only sign. A letter from a hint is coral.
- Squares without a letter are not drawn: water shows there, not the black blocks of a newspaper.
- Geist for letters and clues, Geist Mono for numbers and the clock. No sound.

## Boards

| Level  | Words | Board at most |
| ------ | ----- | ------------- |
| Easy   | 5     | 8 × 8         |
| Medium | 8     | 10 × 10       |
| Hard   | 12    | 12 × 12       |

The ready puzzles have pictures (emoji) as clues, so they need no translated clues and no general knowledge. `pictures.ts` has the 103 pictures, `words/<locale>.json` the word for each, or nothing where a language has no everyday word for it.

`layout.ts` tries several orders of the words and keeps the best board: all words, then one connected board, then a small one. Two words never touch without crossing. A word that shares no letter with the others lies apart; on ready boards this is common only in Chinese, whose words share few signs. Boards are at least as tall as they are wide, for phones and paper.

`squares.ts` says what fills a square. Vowel signs and joined consonants stay with their letter. Accents are left out in English, Spanish, French, Portuguese, Italian, Dutch, Catalan and Galician, but Spanish Ñ and Catalan Ç stay. Japanese uses large katakana, Hebrew no final forms, Arabic the plain alef. Arabic vowel marks and Hebrew points are left out.

Changing how puzzles are made, the words or the pictures changes every link with a ready puzzle and the puzzle of the current day in that language. `tests/fixtures/crossword-maker.json` guards this. Links with a player's own words hold where each word lies and stay as they are, but `squares.ts` must go on reading them in the same way.

## Play

Tap a square and then the letters below the board; a second tap on the square changes the direction. The keys show the letters of the puzzle when there are at most 17, else those of the word with other frequent ones, always in the same order. So nobody needs a keyboard for the script, and no keyboard of the phone covers the board. A real keyboard works at once: keys of another script do nothing, and a vowel sign joins the letter before it. Japanese, Chinese and Korean need the letters on the screen. After a letter the next empty square is chosen, and after a word the next one that is not full.

The keys and the clue stay at the bottom of the screen while the board scrolls. Nothing says that a word is wrong before the board is full.

The board is one Tab stop. Arrow keys go from square to square. Each square says its letter, its place and its clues.

## Hints

A hint writes one right letter: over a wrong one in this word first, else in the chosen square, else anywhere. A time with hints is not kept as a best time.

## Own words

2 to 20 words with 2 to 15 letters, each with a clue of at most 120 characters. A pasted list fills the rows: one pair on each line, with a tab, a colon or a dash between. The link holds the title, the words, the clues and their places in its fragment, which browsers do not send to a server; the page says that anyone with the link can read them.

## Print

Two sheets: the empty puzzle with its clues, and the answers. Nothing else of the page is printed, and it needs no colour.

## Daily puzzle

The same for everyone who plays in one language on the same calendar day: 8 words from Monday to Friday and 12 at the weekend. Hints do not end the run of days.

## Motion

A letter from a hint drops in within 220 ms, and not at all with reduced motion. Nothing else moves.

## Full-screen

The board grows until it fills the width. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

Do not claim health or learning benefits. Screen readers say the name of a picture, which can be the answer. Machine-draft copy and words stay marked until a native tester corrects them.

## Data

In `lumi.webgames.crossword-maker.v1.<locale>`: one unfinished puzzle of each level and one from a friend, best times without hints, the run of days and the last choice. In `lumi.webgames.crossword-maker.own.v1`: the link of the last puzzle with own words, its letters, the time and the hints. What is typed in the form stays in the tab's session storage until the tab is closed. All of it stays on the device. A damaged link opens a normal puzzle and says so.
