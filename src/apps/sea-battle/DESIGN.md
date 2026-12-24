# Sea Battle — Squared Paper

## Player promise

The game people play on squared paper at the back of an exercise book, without the paper. Ships are already placed, so one tap starts a game. Four sets of rules cover the versions people know, and the computer never looks at your ships.

## Visual identity

A page from a school exercise book, apart from the mill yard of Nine Men's Morris, the blue lake of Reversi and the red cloth of Checkers:

- Paper `#fdfcf3` with pale blue squares `#a9c9e8`, on a ruled page with a red margin.
- Everything the player owns is in ballpoint blue `#1b2a6b`; ships are hatched by hand-drawn strokes.
- Red pencil `#c8102e` appears only for damage: a cross for a hit, a pink square with a cross for a sunk ship, a line through a ship in the list. A miss is an ink dot, so color is never the only cue.
- Straight corners, ink outlines, no shadows except under a ship that is being dragged.
- No sound.

Do not use radar screens, metal panels, pegs, photographs of warships, or the look of any boxed or video game version.

Use the supplied Geist face.

## Placing ships

A legal fleet is always on the board. Drag a ship to move it; tap it to turn it around the square that was tapped, or to the nearest place where it fits. A ship over a wrong place turns red and goes back when it is let go. With the keyboard, arrow keys move a ship and jump over others, Enter and Space turn it.

## Shooting

The other sea is large and the player's own sea is small below it, or beside it on wide screens. A tap shoots at once. On a 320 px phone a square of the 10 × 10 sea is about 31 px wide, smaller than the 44 px we aim for: ten columns cannot be wider there. Squares have no gaps and light up under the finger, and moving the finger away cancels the shot. The small board has squares of 39 px on the same phone. Arrow keys walk the sea, Enter and Space shoot. The sea is one Tab stop.

## Two people on one phone

The other player's name and one button cover the screen between turns. No ship is drawn, named or described in the page until that button is pressed. Leaving the page or locking the phone brings the cover back.

## Rules in use

| Rules       | Sea     | Ships                        | Ships may touch | Shots                        |
| ----------- | ------- | ---------------------------- | --------------- | ---------------------------- |
| 5 ships     | 10 × 10 | 5, 4, 3, 3, 2                | yes             | one                          |
| 10 ships    | 10 × 10 | 4, 3, 3, 2, 2, 2, 1, 1, 1, 1 | no              | again after a hit            |
| Salvo       | 10 × 10 | 5, 4, 3, 3, 2                | yes             | one for each own ship afloat |
| Small board | 8 × 8   | 4, 3, 3, 2                   | yes             | again after a hit            |

A sunk ship is announced with its length. With 10 ships the squares around a sunk ship are marked as empty and take no shot. In a salvo each result is shown at once. Pages in Russian, Ukrainian, Polish and other languages where people learn the game with 10 ships start with those rules; all others start with 5 ships.

## Levels

The computer gets the same view as a player. Easy often forgets a ship it has hit. Medium finishes ships but searches at random. Hard counts, for every square, how many ways the ships still afloat could cover it.

## Challenge

After a win against the computer, the shared link holds the rules, the seed of the computer's fleet and the number of shots. The friend looks for the same fleet. A player's own ships are never in a link. Challenge games do not count for the win streak, because the link can be opened again once the fleet is known.

## Motion

A new mark lands in 200 ms. Reduced motion shows it at once.

## Full-screen

The seas grow with the screen. The game scrolls when a short screen cannot hold every row. Escape and the same button leave full screen; a CSS viewport mode covers browsers that refuse it.

## Copy, access and review

A square is named by its row and column and the mark on it. The turn and the latest shot are announced together. Machine-draft copy stays marked until a native tester corrects it.

## Data

The level, the rules and the win streaks per level are kept in `lumi.webgames.sea-battle.v1` on the device. Ships and shots are never stored or sent.
