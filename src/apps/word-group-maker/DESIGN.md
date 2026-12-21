# Custom Word Group Puzzle — Puzzle Post

## Player promise

Make a small word puzzle from your own ideas, then send one link. The recipient sees a mixed 4 × 4 word board and groups four related words at a time.

## Visual identity

Puzzle Post treats a custom puzzle like a bright printed postcard. It differs from Paper Arcade's sketchbook and Pulse Club's dark instrument panel:

- Cream `#fff7df` paper, ink `#18323c`, postcard teal `#007f79`, and marigold `#ffbf45`.
- Coral `#e56c57` marks a wrong group; use an X icon and text with it, never color alone.
- Each solved group gets a separate pastel panel: teal, lavender, peach, or blue, with its title and four words visible.
- Use Geist for headings and labels. Give word tiles sturdy rounded corners and a printed-card edge, without copying another puzzle's layout or colors.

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

The creator provides all 16 words and four group labels in their own language. A compressed, versioned payload lives in the URL fragment. It contains the answer, has strict byte and shape limits, and is not a private channel. The game makes no network request with puzzle content.

## Performance budget

Use DOM and CSS only. No image, account, database, storage, or game server. Keep link state under 8 KB before compression and validate it before rendering.
