# Vietnamese word data

`word-bank.json` is a mechanical subset of two files from [duyet/vietnamese-wordlist](https://github.com/duyet/vietnamese-wordlist), pinned to commit `688b0953c8cdb21ee090ce80b83cefdb052fe2cd`:

- `source/Viet39K.txt` supplies 87 daily answer candidates.
- `source/Viet74K.txt` supplies 332 accepted guesses and contains all 87 answers.

The filter accepts a whitespace-free entry made of letters and combining marks with exactly six Unicode grapheme clusters. The 87-answer pool is not frequency-ranked, repeats after 87 days, and does not remove every rare or technical term. A native Vietnamese reviewer still needs to check which entries make fair daily answers. The game is published as a review draft; do not treat the pool as a native-approved vocabulary list.

`answer-review.csv` is the native review queue. All candidates start as `pending`; mark a reviewed word `approved` or `rejected`, and give rejected words a short reason. Regenerate with `node scripts/build-vietnamese-word-bank.mjs`; the build keeps pending and approved answers and removes rejected answers from the daily pool.

The upstream `source/LICENSE-GPL-2.0.txt` is GNU GPL version 2. Line endings are normalized to LF in the retained source snapshots; the checksums below use that LF form. The derived `word-bank.json` is distributed under GPL-2.0. SHA-256 checksums:

- `source/Viet39K.txt`: `5c139a85964bf8980c6659418007e2ba5e3e5cc0098fe16c08f1bf5a6dd91ec5`
- `source/Viet74K.txt`: `48970e124c3fa451c404a88167a270369547e9f6132f8f24b3af8b1bcac2901d`
- `source/LICENSE-GPL-2.0.txt`: `db296f2f7f35bca3a174efb0eb392b3b17bd94b341851429a3dff411b1c2fc73`

Regenerate the subset with `node scripts/build-vietnamese-word-bank.mjs`.
