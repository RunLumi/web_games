# Language coverage audit

Checked 22 December 2026 against the user goal to support the 86 biggest languages. The registry now includes every entry in the adopted total-speaker ranking while retaining the previous locale URLs.

## Method

The public [2026 list of 100 most-spoken languages](https://unscramblex.com/most-spoken-languages-2026) estimates total first- and second-language speakers using Unicode CLDR 49 language shares and UN World Population Prospects 2024 population estimates. CLDR's country shares describe people recorded as speaking and using a language; they are not a global census. It separates varieties such as Cantonese, Wu and Min Nan from Mandarin, and Arabic dialects from Standard Arabic. Multilingual people can count once for each language they speak. Speaker estimates and language/dialect boundaries differ by source; this is the adopted routing benchmark, not a universal taxonomy.

The repository has 122 locale route IDs and 119 distinct base language subtags. Spanish, Portuguese and Chinese each retain two regional or script routes. The 86 ranked language targets map to 86 route IDs; 36 additional locale routes preserve the previous long-tail coverage. Six published games have complete machine-draft packs for all 122 routes.

This comparison maps every ranking entry to its locale route. Chinese script routes count as Mandarin coverage; `pa` counts as Punjabi and `fil` as Filipino (Tagalog). A route match does not prove natural dialect or script quality. Native review is still required.

## Top-86 comparison

| Rank | Language           | Current locale route | Match |
| ---: | ------------------ | -------------------- | :---: |
|    1 | English            | `en`                 |  Yes  |
|    2 | Mandarin Chinese   | `zh-hans`, `zh-hant` |  Yes  |
|    3 | Hindi              | `hi`                 |  Yes  |
|    4 | Spanish            | `es-419`, `es-es`    |  Yes  |
|    5 | Standard Arabic    | `ar`                 |  Yes  |
|    6 | French             | `fr`                 |  Yes  |
|    7 | Urdu               | `ur`                 |  Yes  |
|    8 | Bengali            | `bn`                 |  Yes  |
|    9 | Portuguese         | `pt-br`, `pt-pt`     |  Yes  |
|   10 | Punjabi            | `pa`                 |  Yes  |
|   11 | Russian            | `ru`                 |  Yes  |
|   12 | Swahili            | `sw`                 |  Yes  |
|   13 | Indonesian         | `id`                 |  Yes  |
|   14 | German             | `de`                 |  Yes  |
|   15 | Japanese           | `ja`                 |  Yes  |
|   16 | Telugu             | `te`                 |  Yes  |
|   17 | Marathi            | `mr`                 |  Yes  |
|   18 | Javanese           | `jv`                 |  Yes  |
|   19 | Persian            | `fa`                 |  Yes  |
|   20 | Tamil              | `ta`                 |  Yes  |
|   21 | Vietnamese         | `vi`                 |  Yes  |
|   22 | Turkish            | `tr`                 |  Yes  |
|   23 | Wu Chinese         | `wuu`                | Yes   |
|   24 | Cantonese          | `yue`                | Yes   |
|   25 | Korean             | `ko`                 |  Yes  |
|   26 | Egyptian Arabic    | `arz`                | Yes   |
|   27 | Filipino (Tagalog) | `fil`                |  Yes  |
|   28 | Gujarati           | `gu`                 |  Yes  |
|   29 | Italian            | `it`                 |  Yes  |
|   30 | Pashto             | `ps`                 |  Yes  |
|   31 | Thai               | `th`                 |  Yes  |
|   32 | Kannada            | `kn`                 |  Yes  |
|   33 | Nigerian Pidgin    | `pcm`                | Yes   |
|   34 | Malayalam          | `ml`                 |  Yes  |
|   35 | Odia               | `or`                 |  Yes  |
|   36 | Levantine Arabic   | `apc`                | Yes   |
|   37 | Amharic            | `am`                 |  Yes  |
|   38 | Oromo              | `om`                 | Yes   |
|   39 | Hausa              | `ha`                 |  Yes  |
|   40 | Sindhi             | `sd`                 | Yes   |
|   41 | Xiang Chinese      | `hsn`                | Yes   |
|   42 | Polish             | `pl`                 |  Yes  |
|   43 | Min Nan Chinese    | `nan`                | Yes   |
|   44 | Algerian Arabic    | `arq`                | Yes   |
|   45 | Malay              | `ms`                 |  Yes  |
|   46 | Bhojpuri           | `bho`                | Yes   |
|   47 | Burmese            | `my`                 |  Yes  |
|   48 | Hakka Chinese      | `hak`                | Yes   |
|   49 | Uzbek              | `uz`                 |  Yes  |
|   50 | Sundanese          | `su`                 | Yes   |
|   51 | Moroccan Arabic    | `ary`                | Yes   |
|   52 | Azerbaijani        | `az`                 |  Yes  |
|   53 | Dutch              | `nl`                 |  Yes  |
|   54 | Yoruba             | `yo`                 |  Yes  |
|   55 | Sudanese Arabic    | `apd`                | Yes   |
|   56 | Igbo               | `ig`                 |  Yes  |
|   57 | Saraiki            | `skr`                | Yes   |
|   58 | Malagasy           | `mg`                 | Yes   |
|   59 | Awadhi             | `awa`                | Yes   |
|   60 | Cebuano            | `ceb`                |  Yes  |
|   61 | Ukrainian          | `uk`                 |  Yes  |
|   62 | Somali             | `so`                 | Yes   |
|   63 | Gan Chinese        | `gan`                | Yes   |
|   64 | Bavarian           | `bar`                | Yes   |
|   65 | Nepali             | `ne`                 |  Yes  |
|   66 | Maithili           | `mai`                | Yes   |
|   67 | Romanian           | `ro`                 |  Yes  |
|   68 | Nyanja             | `ny`                 | Yes   |
|   69 | Assamese           | `as`                 | Yes   |
|   70 | Madurese           | `mad`                | Yes   |
|   71 | Rangpuri           | `rkt`                | Yes   |
|   72 | Haryanvi           | `bgc`                | Yes   |
|   73 | Magahi             | `mag`                | Yes   |
|   74 | Marwari            | `mwr`                | Yes   |
|   75 | Isan               | `tts`                | Yes   |
|   76 | Nigerian Fulfulde  | `fuv`                | Yes   |
|   77 | Chhattisgarhi      | `hne`                | Yes   |
|   78 | Zulu               | `zu`                 |  Yes  |
|   79 | Khmer              | `km`                 |  Yes  |
|   80 | Sinhala            | `si`                 |  Yes  |
|   81 | Kazakh             | `kk`                 |  Yes  |
|   82 | Deccani            | `dcc`                | Yes   |
|   83 | Shona              | `sn`                 | Yes   |
|   84 | Akan               | `ak`                 | Yes   |
|   85 | Wolof              | `wo`                 | Yes   |
|   86 | Swedish            | `sv`                 |  Yes  |

Mapped ranking entries: **86 of 86**. Each now has a locale route and game pack; the copy is machine-draft and remains due for native tester review.

## Coverage limits

“Biggest” depends on the ranking and on how dialect continua are divided. This implementation uses the public CLDR/UN total-speaker estimate and keeps all earlier locale URLs. The game packs are marked machine-draft. `vietnamese-daily-word-guess` still uses a Vietnamese word bank in every UI locale; its title and copy identify that limit. Full directory and category UI packs remain available in English and Vietnamese only.
