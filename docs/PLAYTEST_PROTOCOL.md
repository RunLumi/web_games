# Published-game playtest protocol

Use this for every published game before claiming playtest readiness. Test five first-time players per game on their own phones. Include first-time players and do not explain the rules.

## Session

1. Give the player the game's URL and say: “Play one round. Tell me when you finish or get stuck.”
2. Start timing when the page becomes usable. Do not coach, point at controls or correct a move.
3. Stop when the round ends or the player asks for help. Record help as a fail for the unassisted-finish measure.
4. Afterward ask: “What was unclear?”, “Would you play again or send this to someone? Why?” Record the player's words.

Do not record names, email addresses or account identifiers. Notes are enough. Do not record audio or video unless the participant explicitly agrees.

## Game tasks

| Game                        | Give only this task                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------- |
| Dots and Boxes              | Play a round against the computer or the person beside you.                           |
| Mental Math Sprint          | Start a round and answer until it ends.                                               |
| Word Grouping Game          | Solve a ready puzzle, then make one and solve its link on another phone.              |
| Secret Word Party           | Set up three players, pass the phone, then finish the discussion and reveal.          |
| Trap the Cat Hex Puzzle     | Block the cat until the round ends.                                                   |
| Vietnamese Daily Word Guess | Make guesses without help. After play, check the answer list as a native speaker.     |
| Gomoku                      | Play a game of Gomoku against the computer or another person on one phone.            |
| Ultimate Tic-Tac-Toe        | Play a game of Ultimate Tic-Tac-Toe against the computer or another person.           |
| Four in a Row               | Play the standard board to a result; then try a few moves on the large board.         |
| Reversi                     | Play the small board to a result against the computer or another person.              |
| Mancala                     | Play one game to a result; then try a few moves in avalanche mode.                    |
| Checkers                    | Play one game to a result with the rules you know; say if a rule surprised you.       |
| Nine Men's Morris           | Play one game to a result; say when you first understood what a mill does.            |
| Sea Battle                  | Two people share one phone to a result; say if you ever saw the other ships.          |
| Schulte Table               | Play three 5 × 5 tables; say what the two bars above the table mean.                  |
| Backgammon                  | Play one game to a result with the rules you know; say when a turn ends.              |
| Sea Battle Solitaire        | Solve one 6 × 6 puzzle; say what the numbers mean and why you marked a square.        |
| Sequence Memory             | Play one game to a mistake; say how you knew when to watch and when to tap.           |
| Nonogram                    | Finish one 5 × 5 and one 10 × 10 picture; drag, and say what a hint told you.         |
| Hashi                       | Solve one 7 × 7 and one 8 × 11 puzzle; swipe, and say what a hint told you.           |
| Kakuro                      | Solve one 6 × 6 and one 8 × 10 puzzle; use a note, and say what a hint told you.      |
| Code Breaker                | Break one easy code, then make one for a friend; say what the dots told you.          |
| Star Battle                 | Solve one easy puzzle; say what a cross means and how a star gets there.              |
| Futoshiki                   | Solve one easy 5 × 5 puzzle; say which side of a sign has the larger digit.           |
| Binary Puzzle               | Solve one easy 6 × 6 puzzle; say why one cell had to be 0.                            |
| Killer Sudoku               | Solve one easy 6 × 6 puzzle; say what the small number in a dotted cage means.        |
| Jigsaw Sudoku               | Solve one easy 6 × 6 puzzle; say what the coloured areas are for.                     |
| Number Path                 | Solve one easy 6 × 6 puzzle; say what the thick bars are for.                         |
| Tents and Trees             | Solve one easy 6 × 6 puzzle; say where a tent may not stand.                          |
| Sliding Number Puzzle       | Solve one 3 × 3 puzzle; say what happens when you tap a tile two away from the gap.   |
| Sliding Block Puzzle        | Solve one puzzle; say when you first knew how a boat moves and whether a hint helped. |
| Snakes and Ladders          | Two people play one game; make a board with three questions and send it.              |
| Word Search                 | Find three words of an easy puzzle; make one with your own words.                     |
| Crossword Maker | Solve an easy picture crossword; make one with three own words and clues and send it. |
| Minesweeper                 | Clear one 9 × 9 board; put a flag, and say what a mine and a hint told you.           |
| Chinese Checkers            | Play the short game to a result; say what the lines on the board showed you.          |

## Phone checks

During the five sessions for each game, record the exact phone and browser. Include a mid-range phone. After the unassisted round, check rotation to landscape and back, background and return, and reduced-motion mode. If the game has two simultaneous sides, check two-finger play; if it has hidden pass-and-play information, verify that the previous player's secret is hidden before handoff. Use `N/A` only when a check does not apply to that game.

## Automated screen and route review

Before each release, run `npm run verify` and `npm run test:e2e`. The browser suite should:

- Open every game in every registered locale at 320 px, including right-to-left routes, and check hydration, localized controls, full-screen entry and Escape exit, and horizontal overflow.
- Open every game at 320, 375, 768 and 1440 px in normal and full-screen layouts. Confirm visible controls remain at least 44 × 44 px, the playable board stays usable, and no text or control is clipped.
- Complete a real round from first action through result in each game's own browser test. Check reset, undo or resume, sharing and privacy when that game provides them.
- Exercise touch and keyboard input, reduced motion, console errors and unexpected requests. Confirm no game state leaves the browser.
- Verify every language choice is a footer anchor to the same game path, carries the correct locale, and agrees with the page's canonical and `hreflang` metadata. Keep the header free of a language dropdown.

Automation can find broken layouts and interactions. It cannot replace the five unassisted player sessions or native review of machine-draft translations.

For Vietnamese word review, check every answer candidate in the [review queue](../src/apps/vietnamese-daily-word-guess/content/answer-review.csv) for commonness, natural spelling and fairness. Mark rejects with a short reason. Do not treat the accepted-guess list as an answer list.

## Record

| Game | Locale | Phone and browser | First action (seconds) | Finished without help? | Rotate/background/reduced motion | Multi-touch/privacy check | Asked to replay/share? | Confusion, defect or word notes |
| ---- | ------ | ----------------- | ---------------------: | ---------------------- | -------------------------------- | ------------------------- | ---------------------- | ------------------------------- |
|      |        |                   |                        |                        |                                  |                           |                        |                                 |

## Pass bar

A game passes only when four of five players finish a round without help, first action is under two seconds on a mid-range phone, at least three ask to replay or share, the applicable phone checks pass, and there are no unresolved critical bugs. If it fails, fix the observed issue and repeat with five new players. Keep locale correction status at `machine-draft` until native review is complete for that game's published packs.
