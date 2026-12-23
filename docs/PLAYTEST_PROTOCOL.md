# First-wave playtest protocol

Use this before adding more games or exporting to a portal. Test five people per game on their own phones. Include first-time players and do not explain the rules.

## Session

1. Give the player the game's URL and say: “Play one round. Tell me when you finish or get stuck.”
2. Start timing when the page becomes usable. Do not coach, point at controls or correct a move.
3. Stop when the round ends or the player asks for help. Record help as a fail for the unassisted-finish measure.
4. Afterward ask: “What was unclear?”, “Would you play again or send this to someone? Why?” Record the player's words.

Do not record names, email addresses or account identifiers. Notes are enough. Do not record audio or video unless the participant explicitly agrees.

## Game tasks

| Game                        | Give only this task                                                               |
| --------------------------- | --------------------------------------------------------------------------------- |
| Dots and Boxes              | Play a round with the other person beside you.                                    |
| Mental Math Sprint          | Start a round and answer until it ends.                                           |
| Custom Word Group Puzzle    | Create a puzzle, open its link on another phone and solve it.                     |
| Secret Word Party           | Set up three players, pass the phone, then finish the discussion and reveal.      |
| Trap the Cat Hex Puzzle     | Block the cat until the round ends.                                               |
| Vietnamese Daily Word Guess | Make guesses without help. After play, check the answer list as a native speaker. |

For Vietnamese word review, check every answer candidate in the [review queue](../src/apps/vietnamese-daily-word-guess/content/answer-review.csv) for commonness, natural spelling and fairness. Mark rejects with a short reason. Do not treat the accepted-guess list as an answer list.

## Record

| Game | Locale | Phone and browser | First action (seconds) | Finished without help? | Asked to replay/share? | Confusion, defect or word notes |
| ---- | ------ | ----------------- | ---------------------: | ---------------------- | ---------------------- | ------------------------------- |
|      |        |                   |                        |                        |                        |                                 |

## Pass bar

A game passes only when four of five players finish a round without help, first action is under two seconds on a mid-range phone, at least three ask to replay or share, and there are no unresolved critical bugs. If it fails, fix the observed issue and repeat with five new players. Keep locale correction status at `machine-draft` until native review is complete for that game's published packs.
