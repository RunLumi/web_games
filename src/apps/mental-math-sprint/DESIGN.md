# Mental Math Sprint — Pulse Club

## Player promise

Turn one minute of spare time into a clean mental warm-up. The equation, timer and score should be clear before the first tap.

## Visual identity

Pulse Club uses a dark instrument-panel look that contrasts with Dots and Boxes' paper sketchbook:

- Midnight `#101827` for the play surface and deep ink `#0b1020` for the outer frame.
- Signal lime `#c8f75a` for time, focus and correct answers.
- Electric violet `#8772ff` for the question card and controls.
- Soft coral `#ff7185` for a missed-answer pulse; never use color alone to mark correctness.
- Geist for labels; Geist Mono for the timer, equation and score.

Use sharp panels, thick numerals and a restrained grid of tiny marks. No soft paper texture, decorative character, long instructions, sound or confetti. Keep color fields large and text short.

## Play layout

- Place timer and score in one compact row. Show the 60-second countdown as both numerals and a progress bar.
- Make the equation the visual center, at least 56 px on a phone and larger on wide screens.
- Put four answer buttons in a 2 × 2 grid. Each hit target is at least 52 × 52 px; answers use equal visual weight.
- Use an icon for the timer; keep the score in large numerals.
- Use no text toast for each answer. The score and streak update in place; the next equation appears immediately.
- Put a small maximize icon in the header. In full screen, enlarge the equation and answer grid while keeping the timer and exit button visible.

## Full-screen

Use the shared native Fullscreen API hook with an Escape exit and CSS viewport fallback. The answer controls and timer must remain visible at small viewport heights.

## Motion and access

Show a brief lime outline for a correct answer and coral for a miss. Respect `prefers-reduced-motion`; the score and next question remain clear without animation. Pause countdown updates while the tab is hidden. Provide keyboard activation for all four answer buttons, semantic names for the equation and timer, and an Escape exit from full screen.

## Localization and share

Keep numerals locale-aware but arithmetic symbols unchanged. Show short labels for score, streak and seconds. The shared text contains the game name, the score and a link. After a round with points, the link's fragment (`#c=`) holds the question seed and the score to beat, so a friend answers from the same seed. Difficulty still follows each player's own score, so the numbers can differ once the scores do; do not call them identical questions. Browsers do not send the fragment to the server; do not send answers, seeds or gameplay events anywhere else.

A challenge is shown without sentences: a target icon with the score on the start screen, `score/target` during the round, and the target with a check, equals or cross mark at the end. "New game" leaves the challenge. A damaged link opens a normal game.

## Performance budget

Use DOM and CSS only. No image or audio assets, no backend, no accounts and no persistent history. Keep the first question and answers interactive in the initial game chunk.
