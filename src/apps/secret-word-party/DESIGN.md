# Secret Word Party — Lantern Room

## Player promise

Deal one private word to each person on a shared phone. One player, the imposter, receives a related word, only a hint, or no word. Everyone describes their word, talks, votes in person, and reveals the cards together.

## Visual identity

Lantern Room feels like a warm after-hours card table. It is distinct from Paper Arcade's bright sketchbook, Pulse Club's instrument panel, and Puzzle Post's printed postcard:

- Aubergine ink `#261a35`, dusk plum `#49345f`, lantern amber `#f3bd52`, and soft lavender `#d9c8ed`.
- Private word cards use a warm lilac face with a gold reveal mark; pass screens use a closed-eye icon and a clear player number.
- The final undercover card adds a coral X and the localized role label; color never carries the role by itself.
- Use large, quiet type and open space. Avoid detective props, police tape, copied trade dress, or a character illustration.

## Pass-and-play flow

- A round has 3–12 players. Deal the same word to every player except one.
- The group chooses what that player sees. **Similar word** (the start setting): the other word of the pair, and the card must not show that it is different. **Hint**: the card says “You are the imposter” and gives the other word as a hint. **No word**: the same card without a hint. These cards keep the lilac face, so a glance from the side does not give the role away. The choice stays until the page closes.
- Either word of a pair can go to the undercover player, so remembering a pair never gives the role away.
- A group plays every pair once before any pair returns, and the last pair of one pass is left out of the next. The played list stays in memory and is gone when the page closes.
- Large languages carry 24 pairs, the others four. Prefer everyday things that are clear when read alone: avoid a word with a second common meaning, and never use a word in two pairs.
- The pass screen shows only who holds the phone and a reveal action. Mount one private word only after that player taps Reveal.
- Hide and unmount the word before the next handoff. If the page becomes hidden while a card is open, hide it before returning.
- After everyone has seen a word, the group discusses and votes out loud. The app reveals all players and their words only after a deliberate reveal action.
- No timer, network room, account, or score. Word pairs are original machine-draft content in each locale pack and need native review.

## Full-screen

Use the shared native Fullscreen API hook. Keep the current player, private card or handoff button, and Escape exit visible on a 320 px phone screen. A CSS viewport fallback must preserve the card without horizontal page overflow.

## Motion, sound, and access

- No sound. Use a single 140 ms card lift when a word is revealed and no motion while handing off.
- Respect `prefers-reduced-motion`; private words appear without a transition.
- Use native buttons, numbered player labels, visible focus, and polite status updates. Keyboard users can activate Reveal and Hide with Enter or Space.
- Use logical layout properties. Keep card text left-to-right so each localized word reads naturally in RTL pages.

## Privacy and performance

The deal and word pairs stay in local memory; nothing is encoded in a URL or sent to a service. Private content is not rendered before a player reveals it, and the pass screen replaces it before the next person sees the phone. Use DOM and CSS only.
