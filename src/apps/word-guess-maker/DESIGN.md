# Word Guess Maker — a secret in an airmail envelope

## Player promise

Type a secret word, send one link, and see whether your friend can guess it in six tries. Or guess today's word. No account, no app, nothing uploaded.

## Who it is for and how they arrive

Someone who wants to set a word for people they know: a birthday name, a trip, an inside joke, a class's new words. Most arrive from the link a friend sent, which is why this game exists: each word goes to someone, who can send their coloured squares back or on, and set a word of their own. Others search for a maker of word guessing games, or for a daily word game in their language.

## Why it differs from other makers

Makers found on 2 January 2027 through a web search (MyWordle, The Word Finder, PuzzleMe; not opened) take one word and are mostly made for the Latin alphabet. This one takes any script and any name without a word list, is in every game language, has a daily word with a picture hint, and does not put the word into the address in plain text.

## Visual identity

An airmail letter: cream paper `#fbf6ea`, a striped edge in red `#b3362f` and blue `#22518f`, and letters stamped on square tiles. Right is a green square `#17693f`, elsewhere an amber circle `#8a5600`, missing a dashed grey square: shape and text say it as well as colour. Tiles turn over once after a guess, unless reduced motion is on. No sound. Tabler outline icons.

## Rules

- A word fills 2 to 12 squares. Spaces and signs fill none. `src/lib/game/squares.ts` decides what one square holds in each language, as in the crossword maker.
- Six tries. Any letters of the right number are a guess: there is no word list.
- Marks count each letter of the word once.
- Today's word comes from the crossword maker's ready words of the page's language, at most 8 squares, with its picture as the hint. It changes at the player's midnight. A run of days counts solved days.

## Link and honesty

The link (`#w=`) holds the language, the word and the hint, packed and not encrypted. The page says so, and promises no secrecy. Guesses stay in the browser that made them.

## Full-screen layout

The full-screen button is in the top corner. In full screen the envelope fills the window and scrolls, because six rows of tiles, the field and the result are taller than a small phone. Escape leaves, and a fixed CSS layout takes over where the browser refuses native full screen.

## Phone, keyboard and screen readers

The word and each guess are typed into an ordinary text field, so every phone keyboard and input method works, and there are no letter keys to learn. Tiles shrink so that twelve squares fit 320 px. Each tile says its letter and mark, the last row is announced, and the result takes the focus.
