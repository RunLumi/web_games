# Vietnamese Daily Word Guess — Cedar Grid

## Player promise

Make six guesses at today's Vietnamese word. Tone marks count as part of a letter, and the board shows the exact positions that match.

## Visual identity

Cedar Grid uses the colors of a shaded garden at noon. It is distinct from Paper Arcade's paper grid, Pulse Club's instrument panel, Puzzle Post's printed tiles, Lantern Room's party cards and Beacon Trace's midnight hex board:

- Forest `#173b32`, rice `#f5f0e4`, jade `#187660`, saffron `#e3aa42`, and muted stone `#626d70`.
- Correct tiles use a jade face and a check mark. Present letters use saffron and a round dot. Absent letters use stone and an X. The patterns reinforce the colors.
- The six-tile board uses flat rice-paper faces, fine forest lines and a compact daily marker. Keep the input above the board so the first action is visible on small phones. Avoid black-and-green Wordle styling, copied trade dress, illustrations or a mascot.
- Use the supplied Geist typeface. Keep each action line short and leave the diacritics space to breathe.

## Play and input

- The answer has six Vietnamese grapheme clusters. A composed letter with tone marks is one tile, including when the keyboard supplies decomposed Unicode.
- Accept six-letter words from the licensed Vietnamese list. A fixed, versioned seed assigns the 87 answer candidates to UTC days; the cycle repeats after 87 days.
- Keep six rows visible. The entry field uses the device keyboard so players can type Vietnamese tone marks; the submit target is at least 44 × 44 px.
- On a win or after six guesses, reveal the answer. Do not show it in the live state while a round is active. Keep one day's guesses on the device only; replace that round when the UTC date changes.
- The answer bank and daily order are public client-side data. This is a casual puzzle, not an anti-cheat boundary.
- The answer bank is a mechanically filtered licensed draft, not a native-approved list. The source and GPL-2.0 terms are in `content/SOURCES.md` and the site's notices page.

## Full-screen, motion and access

- Use the shared native Fullscreen API hook. Keep the board and entry field inside the portrait viewport; Escape exits.
- Keep Vietnamese tiles, input and revealed answers left-to-right on right-to-left locale pages.
- Show the day as a UTC ISO date so static HTML and browser hydration stay identical across locale runtimes.
- Use a brief 120 ms fill only when guess marks appear. Respect `prefers-reduced-motion`; do not animate the board position.
- Use semantic inputs and buttons, a visible focus state, one accessible label for each tile, and a polite result announcement.
- No sound, timer, remote request, account or cross-day history.

## Performance

Use DOM tiles and CSS only. Load the small local word bank in the route's game bundle. Do not fetch puzzle state, guesses or answers from a service.
