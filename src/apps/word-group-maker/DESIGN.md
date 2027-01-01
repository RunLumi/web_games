# Word Grouping Game — Puzzle Post

## Player promise

Play a ready word puzzle at once, or make one from your own ideas and send one link. The recipient sees a mixed 4 × 4 word board and groups four related words at a time.

## Visual identity

Puzzle Post treats a custom puzzle like a bright printed postcard. It differs from Paper Arcade's sketchbook and Pulse Club's dark instrument panel:

- Cream `#fff7df` paper, ink `#18323c`, postcard teal `#007f79`, and marigold `#ffbf45`.
- Coral `#e56c57` marks a wrong group; use an X icon and text with it, never color alone.
- Each solved group gets a separate pastel panel: teal, lavender, peach, or blue, with its title and four words visible.
- Use Geist for headings and labels. Give word tiles sturdy rounded corners and a printed-card edge, without copying another puzzle's layout or colors.

## Ready puzzles

- The first button plays a ready puzzle. The maker follows below it under its own heading, so both visitors find their task on one screen.
- `word-packs/<locale>.json` holds eight everyday groups of five words. A seed draws four groups and four words from each. No word may fit two groups.
- English, Spanish, Portuguese, German and Turkish also have finished puzzles with decoys: words that seem to fit two groups, while only one full solution exists. Each is used once per visit before the everyday groups.
- The pack loads when the player asks for a puzzle, so the page source never holds its answers.
- A finished round offers a new puzzle, a link to this puzzle, and the maker.

## Daily puzzle

- English, German, Spanish, Portuguese, French, Italian, Turkish, Dutch, Polish, Swedish and Russian have a daily puzzle, in `daily-packs/<locale>.json`. A language gets one only with at least 30 hand-made puzzles, so nobody meets a repeat within a month. They are separate from the ready puzzles, so a ready one never spoils a day.
- The puzzles follow each other in file order, one per calendar day on the player's own clock. Everyone with the same date and language gets the same board. Add new puzzles at the end; each addition also changes which puzzle belongs to the current day, and unfinished guesses of that day start again.
- In every daily puzzle some words seem to fit two groups, but only one full solution exists. Check this for each new puzzle.
- The daily puzzle is the first button where it exists, and the ready puzzle becomes the second. After the round the first button shares the result: one row of coloured squares per guess, with no words and no link to the answers.
- `lumi.webgames.word-group-maker.daily.v1.<locale>` keeps the day's guesses, whether the round is finished, the last solved day, the days in a row and the best run. A loss or a missed day ends the run. Nothing is sent.

## Creation and play

- The maker has four clear group panels. Each contains a short title and one four-line word field; touch targets are at least 44 × 44 px.
- The solver uses a 4 × 4 grid of word tiles, a four-slot selection count, a mistake counter, and one check button.
- Four correct groups end the round. Four wrong guesses reveal the solution. A tap removes a selected word.
- Show the answer-in-link disclosure before making or sharing a puzzle link. The puzzle and solution are readable by anyone who has that link.
- Keep labels short and use a check icon for found groups. Put detailed instructions below the game.

## Full-screen

Use the shared native Fullscreen API hook. Keep the puzzle tiles, selection count, mistake counter, check button, and Escape exit visible at 320 px width. A CSS viewport fallback must preserve the 4 × 4 grid without horizontal page overflow.

## Motion, sound, and accessibility

- No sound. Use a brief 120 ms tile fill for selection and a short coral X for a wrong guess.
- Respect `prefers-reduced-motion`; the selected state and count remain clear without movement.
- Use native buttons for tiles and inputs for authoring. Support Tab, Space, and Enter. Use `aria-pressed` for selected words and a polite status for a checked group.
- Keep the grid order left-to-right so word direction stays readable in RTL pages; use logical properties for controls and cards.

## Localization and link state

In a custom puzzle, the creator provides all 16 words and four group labels in their own language. Ready puzzles use the page's language. A compressed, versioned payload lives in the URL fragment. It contains the answer, has strict byte and shape limits, and is not a private channel. The game makes no network request with puzzle content. A link pasted into a tab that already shows the game opens at once, and Back returns to what was there before: the maker, the finished link, or a puzzle with its progress.

## Performance budget

Use DOM and CSS only. No image, account, database, or game server. Only the daily puzzle uses local storage. Keep link state under 8 KB before compression and validate it before rendering.
