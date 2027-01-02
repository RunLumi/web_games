# dominoes — design system

## Player, situation and why

An adult who knows dominoes and wants a round now, on a phone, without an install, an account or an ad: against
the computer, or against the person beside them on the same phone. Search terms: "dominoes online", "all fives
dominoes online free", "play dominoes vs computer" (Google completes all three, read 2 January 2027; no volumes
are known). Registry rows G268 (All Fives), G269 (Block) and G270 (Draw): three modes of one game, not three
pages. The same four-game idea is sold as the phone app Dominoes Table; this page is its first web version, with
its own look and code.

Named rivals read on 2 January 2027: Poki Domino (ads; no rules text beyond the goal), Playpager (one to three
computers; rules on the page; four languages), Playgama Domino Battle (Draw and Block; English). Not found on the
pages read: a table that counts the All Fives ends and shows what a tile would score, and two people on one phone
with hidden hands. Neither reading proves that no rival has them.

A round lasts two to five minutes. A reason to come back or share: the win streak per level, and a link that deals
a friend the same tiles with the points to beat. Playtest evidence to get: five people finish a round unaided.

## Visual identity

A clay courtyard table: warm terracotta, ivory tiles lying on it, gold for whatever may be acted on. No felt, no
wood grain, no green. Tiles are plain rounded ivory with dark round pips and a short brown seam.

## Palette and type

Clay `#8a4327` to `#6d321c`, ivory `#fbf3df`, ink `#2a180f`, gold `#ffc54d`, text on clay `#fff7ea`. The site's
Geist; scores large and heavy. No colour carries meaning alone: a tile that can be played is raised as well as
edged in gold and says "Can play"; the end for a chosen tile fills and is also offered as a button with its name and
number; a sum divisible by five turns gold and the points appear as "+10".

## Board, motion and sound

The line starts in the middle and runs both ways, turning before the edge and around tiles already there; the
spinner's arms run up and down. Tiles are placed in the order they were played, so none ever moves; the table only
zooms out as the line grows. Doubles lie across. Open ends are dashed squares that show the number needed. In the
hand tiles lie flat, four to a row on a phone and seven where there is room; every one is at least 44 px high and
wider than that. The one movement is a short shake for a tile that does not fit, and the raise of a playable tile;
both stop under reduced motion. There is no sound.

## Full-screen

A button toggles full screen, Escape leaves it, and a fixed-viewport fallback serves browsers without the API.

## Accessibility and localization

Every tile, end and control is a button with a name; numbers use the locale's digits. The drawing of the table has
a text label listing the line. The status line is announced. The table and the hand read left to right in every
language, like the physical game; names, notes and controls follow the page direction. One person's tiles are not in
the page while the shared phone changes hands, and they hide when the page is put away. All copy is machine-drafted
and not read by native speakers.

## Rules as built

Double-six set; seven tiles each, but five when three or four play Draw or All Fives, so that a boneyard is left. Draw and All Fives take one tile at a time from the
boneyard until one fits; Block passes. A round ends when a player has no tiles (they score the pips left in the
other hands) or everyone passes in a row (the lightest hand scores the others' pips less its own; equal lightest
hands score nothing). Games run to 100, All Fives to 150, checked after a round. All Fives: the first double is the
spinner, its short sides open once both long sides are covered, a double at an end counts both halves, and points
for the tiles left over are rounded to five. The lead passes round the table each round.

## Computer

It is given one seat's view: its own tiles, the table, how many tiles others hold, and who passed on what. Easy
takes any legal move; Medium scores, sheds doubles and heavy tiles and keeps a follow-up; Hard deals the hidden
tiles 32 ways that fit what it knows and plays each to the end. The same position in the same deal gives the same
answer, so a shared deal is fair.
