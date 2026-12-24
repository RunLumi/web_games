# Mobile Aim Trainer — Neon Cartography

## Visual identity

For a phone player who wants a quick warm-up, this is a clean 30-target touch benchmark. The aim field feels like a compact radar instrument: find the bright mark, tap it, and watch a route of small waypoints fill. There are no weapons, game characters, imported art, ads, or score claims.

## Palette and type

The shell uses warm chalk (`#f5f3e8`) and deep ink (`#181824`) so it sits apart from the directory. The play field is a night violet-black with a high-luminance citron target (`#d5fb42`). Coral (`#ff587a`) marks misses. State also changes shape and border, never color alone. Headings use the site Geist face; timer and counters use Geist Mono with tabular numerals.

## Shapes and icons

The target is a three-ring instrument with a solid center, oversized touch area, and quiet halo. The field has a faint square coordinate grid and a center glow. The ready screen previews the target as an orbit object with small plotted marks. Tabler Target, Bolt, Clock, Check and X icons carry the compact control and result cues. No image assets or game-brand likenesses are used.

## Motion and sound

The target halo breathes slowly and the start button has a short press response. A hit or miss gets a brief inset border pulse. Motion stops under `prefers-reduced-motion`. The game is silent by default; there are no audio assets.

## Full-screen layout

The playfield remains square so the target geometry and pointer coordinates match in portrait and landscape. At phone widths the field fills the available width while preserving safe margins; larger screens cap it at 35 rem. The full-screen layout centers the play loop, includes safe-area padding, and switches to a two-column landscape arrangement on short viewports. Native full screen is provided by the shared hook, with its viewport fallback and Escape exit.

## Input and accessibility

Pointer taps and mouse clicks use the visible target ring. A blank-field tap records a miss. Arrow keys move a visible reticle; Space or Enter fires. Shift plus an arrow moves farther. The target is also a 44 px or larger button for direct keyboard and assistive-technology activation. Start, retry, share and full-screen controls use localized names. The progress HUD and result icons have text equivalents, and the result receives focus when a run ends.

## Localization

The board has no embedded words. Number formatting follows the active route locale. Ready, retry, result, share and full-screen controls use the game locale pack. Layout allows translated labels to wrap, and the target stays centered relative to the playfield in RTL locales.
