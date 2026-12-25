# Perfect Circle — Ink Observatory

## Player promise

Draw five loops, see how close each one comes to a circle, and keep a local record. One bright stroke carries the whole game; the screen stays quiet while the hand is moving.

## Visual identity

Ink Observatory treats the drawing pad like a small instrument for plotting a new moon. It uses a deep aubergine field, vellum labels and a sharp chartreuse stroke. That dark astronomical palette and the single ink line are distinct from Aim Trainer's mint radar and target rings, the optician's light box in Schulte Table, and the paper boards in the strategy games.

- Night ink `#171326`, raised plum `#27213d`, vellum `#f2eddc`, chartreuse `#d9ff65`, and muted lavender `#9288be`.
- Score and stroke use chartreuse; the crosshair and non-scoring guides use lavender at low contrast. State is also marked by filled attempt lozenges and a visible number.
- Geist for labels and Geist Mono for percentages and attempt counts. The instrument face uses rounded geometry, while labels stay compact and aligned to a clear baseline.
- No sound, external imagery, gradients that carry meaning, or flashing effects. The orbit marks are decorative and hidden from assistive technology.

## Drawing and scoring

The square pad is one pointer surface with `touch-action: none`; pointer capture keeps a stroke intact if a finger reaches the edge. The player draws anywhere in the pad, so the score reflects radial consistency and loop shape rather than whether the line followed a preset guide. Five accepted loops make a run; a partial or open path can be tried again without consuming an attempt.

Scoring first places points at even distances along the stroke, so drawing speed changes nothing, and finds the circle that fits them best. It then measures how much their distance from its center varies, the gap between the stroke ends, and the largest uncovered angular arc. A near-perfect closed loop reaches 100. A half-loop, straight line, tiny mark, or unfinished open path is rejected and scores no attempt. Scores are rounded to whole percentages.

## Input and layout

Pointer and touch draw directly on the pad. With the pad focused, arrow keys move the pen, Enter or Space starts and finishes a stroke, and Escape cancels it. The pad keeps a generous square target and scales down before surrounding labels wrap. Full screen grows the drawing area to the available viewport; Escape and the same control exit, with the shared CSS viewport fallback for browsers that decline the native API.

## Full-screen

The drawing instrument owns the viewport edge to edge, removes its card frame and keeps the score, pad and exit control inside safe-area insets. The square pad grows up to 69% of viewport height in landscape or 78% of viewport width on a phone; score and controls stay visible beside it on short landscape screens and stack above it on narrow portrait screens. The native fullscreen API and fixed-position fallback share the same layout rules, and Escape exits either mode.

## Feedback, persistence and sharing

Five small chart marks show accepted loops. The latest percentage appears as a single large figure; the finished average is the run score. The best average and completed run count stay in versioned local storage. Sharing sends only the game name and final percentage, with no path, device identifier or account.

The game does not call a drawing skill a health or intelligence test. Motion is limited to a short score reveal; reduced-motion settings remove it. Keep focus visible, use text and fill as well as color, and announce accepted or rejected strokes without narrating every pointer sample. Locale-specific titles and summaries remain marked machine-draft until native review.
