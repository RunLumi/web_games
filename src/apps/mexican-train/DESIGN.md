# mexican-train — design system

## Player, situation and why

A family or a friend group that knows Mexican Train, or just met it, on a phone: a round against the
computer with no install, account or ad, the same phone passed round a table, or a score sheet while they
play with real tiles. Search terms: "mexican train dominoes online free", "mexican train dominoes online
against computer" and "mexican train score sheet printable" (Google completes all three, read 3 January
2027; no volumes are known). Registry row G271. It is the mode that the phone app Dominoes Table has and the
browser game Dominoes does not.

Named rivals read on 3 January 2027: mexicantrain.com (three computers, double 12, printable sheet; no
difficulty levels or hints stated), dinogame.gg (1 to 3 computers, 13 or 4 rounds, saves the game; no
levels, hints or score sheet stated), mexicantrain.online (asks for an account; play with friends),
playingcards.io (a shared virtual table with no rules engine, English). Not found on the pages read: three
computer levels, a hint that says why, your longest train shown in the hand, a score sheet that adds up and
prints, other languages than English. No reading proves that no rival has them.

A short game is four rounds. A reason to come back or share: the saved game, the win streak per level, the
score sheet and a link that deals a friend the same tiles. Playtest evidence to get: five people finish a
round unaided.

## Visual identity

A railway platform at dusk: deep teal, brass rails with sleepers under every train, porcelain tiles with a
colour for each number, and a red flag for a train that is open. Not the clay courtyard of Dominoes and not
a green felt table.

## Palette and type

Teal `#12353e` to `#0b252c`, porcelain `#f8f6ee`, ink `#101f24`, brass `#e8b44a`, signal red `#c8322b`,
text `#eef7f6`. The site's Geist; scores large and heavy. No colour carries meaning alone: pips are counted
as well as coloured and can be shown as numbers, an open train says "Open" as well as turning red, a tile
that can be played is raised as well as edged, and a train it can go to fills with brass on a button that
names the train and its number.

## Board, motion and sound

One row for each train, the Mexican train first and your own nearest your hand: the owner, the newest tiles
reading away from the station, how many tiles it holds and its end as a button with the number to match.
Doubles stand across. Rows stay put and only their tiles change, which keeps a 320 px screen readable with
five trains. In the hand tiles lie flat, four to a row on a phone, each at least 44 px high. The one
movement is a short shake for a tile that does not fit and the raise of a playable tile; both stop under
reduced motion. There is no sound.

## Full-screen

A button toggles full screen, Escape leaves it, and a fixed-viewport fallback serves browsers without the
API.

## Accessibility and localization

Every tile, train end and control is a button with a name; numbers use the locale's digits. Each train has a
text label listing its tiles, its end and whether it is open. The status line is announced. Trains and the
hand read left to right in every language, like the physical game. On a shared phone one person's tiles are
not in the page while it changes hands, and they hide when the page is put away. All copy is machine-drafted
and not read by native speakers.

## Rules as built

Double-nine or double-twelve. The station is the highest double, one lower each round. With double twelve
fifteen tiles each; with double nine twelve, eleven or ten for two, three or four players. One tile a turn
on your own train, the Mexican train or a train marked open. Nothing fits: draw one, play it if it fits,
otherwise pass and your train is open until you play on it. A double is covered at once by its owner, then
by the next players in turn; it needs no cover when every tile with its number is on the table or when it
was the last tile. A round ends when a player has no tiles, or nothing can be played and the boneyard is
empty. Pips left count against you, blanks zero; after four rounds or one for each double the lowest total
wins.

## Computer

It is given one seat's view: its own tiles, the trains, how many tiles others hold and how many are left to
draw. Easy takes any legal move; Medium sheds heavy tiles, keeps off its own train while it can and covers
doubles it can; Hard searches for the longest train its hand can lay and plays the tiles that do not belong
to it first. The same position in the same deal gives the same answer, so a shared deal is fair. The hint is
the Hard choice from the player's own view, with its reason.

## Score sheet

For a game with real tiles: 2 to 8 names, one row for each double, pips typed into each cell, totals that
add up and the leader once no row is half written. It is kept in this browser, shares the standings as text
and prints as a blank or filled sheet.
