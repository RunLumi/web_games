# How well do you know me? — A note passed in class

## Player promise

Answer up to ten questions about yourself, send one link, and find out which friend knows you best. The questions are ready to tap, or write your own. No account, no app, nothing uploaded.

## Who it is for and how they arrive

Someone who wants to play with people they know: friends, a partner, family, a class or a team. Most arrive from the link a friend sent in a chat, which is the reason this game exists: one quiz goes to many people, each of them can send a score back, and each can make a quiz of their own. Others search for a “how well do you know me” quiz or a friendship quiz maker.

## Visual identity

A page torn from a school exercise book and passed under the desk: ruled paper, blue ink, a red margin line and a strip of yellow tape.

- Paper `#fffdf4`, rule `#c9d6ee`, ink `#1e2a63`, margin `#d9534f`, tape `#ffd95c`.
- An answer is a line of the page with a hand-drawn box around it. Right is green `#14663a` with a tick, wrong is red `#a4231d` with a cross, so colour is never the only sign.
- The score is one large figure over the tape.
- Geist for everything. Tabler outline icons.
- No sound. A card slides in when a screen opens, unless reduced motion is on.

## Rules

- A quiz has 3 to 10 questions. Each has one answer that is true for its maker.
- Ready questions have four answers. A question the maker writes has two to four.
- A friend answers each question once and sees at once whether it was right. The answers are kept in their browser, so opening the link again continues, and a finished quiz stays finished there.
- The score is the number of true answers.

## Link, scores and honesty

The quiz link (`#q=`) holds the maker's name, the questions and the true answers. A ready question travels as its number, so most links are short. The score link (`#r=`) holds the quiz, the friend's name and their answers. Nothing is uploaded, so the scoreboard is made on the maker's device from the score links they open. A friend has one line on it, known by a random number their browser makes for the quiz, and the scores stay when the maker changes a question. A result opened by someone who has not answered the quiz hides the true answers until they ask for them.

The answers are not secret: anyone who can read the link can find them, and a friend can clear their storage and try again. This is a game between friends, and the page says so.

Never remove, reorder or change the meaning of a ready question or answer in the locale files: links name them by number.

## Full-screen layout

The full-screen button is in the top corner. In full screen the page fills the window and scrolls, because the answers under a finished quiz are longer than a phone. Escape leaves, and a fixed CSS layout takes over where the browser refuses native full screen.

## Phone, keyboard and screen readers

One column. Answer buttons are at least 48 px high. Every control is a native button or input, in reading order. When a screen replaces the one with the focused button, focus moves to its heading. After a miss, a screen reader also hears the true answer. In right-to-left languages the margin line, arrows and send icon are mirrored.
