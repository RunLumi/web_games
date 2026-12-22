# Language coverage audit

Checked 22 December 2026 against the user goal to support the 86 biggest languages. This audit does not change public routes.

## Method

The public [2026 list of 100 most-spoken languages](https://unscramblex.com/most-spoken-languages-2026) ranks estimated total speakers (first and second language) using Unicode CLDR 49 language shares and UN World Population Prospects 2024 population estimates. It separates varieties such as Cantonese, Wu and Min Nan from Mandarin, and Arabic dialects from Standard Arabic. Multilingual people can count once for each language they speak.

The repository currently has 86 locale IDs but 83 distinct base language subtags across those IDs. Spanish, Portuguese and Chinese each have two regional or script routes. `npm run i18n:status` confirms six games have 86/86 packs; all remain `machine-draft`.

This comparison matches a ranking entry when its base language subtag matches a current locale's BCP 47 language subtag. Chinese script routes count as Mandarin coverage; `pa` counts as Punjabi and `fil` as Filipino (Tagalog). Those matches do not prove dialect or script quality. A native review is still required.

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
|   23 | Wu Chinese         | —                    |  No   |
|   24 | Cantonese          | —                    |  No   |
|   25 | Korean             | `ko`                 |  Yes  |
|   26 | Egyptian Arabic    | —                    |  No   |
|   27 | Filipino (Tagalog) | `fil`                |  Yes  |
|   28 | Gujarati           | `gu`                 |  Yes  |
|   29 | Italian            | `it`                 |  Yes  |
|   30 | Pashto             | `ps`                 |  Yes  |
|   31 | Thai               | `th`                 |  Yes  |
|   32 | Kannada            | `kn`                 |  Yes  |
|   33 | Nigerian Pidgin    | —                    |  No   |
|   34 | Malayalam          | `ml`                 |  Yes  |
|   35 | Odia               | `or`                 |  Yes  |
|   36 | Levantine Arabic   | —                    |  No   |
|   37 | Amharic            | `am`                 |  Yes  |
|   38 | Oromo              | —                    |  No   |
|   39 | Hausa              | `ha`                 |  Yes  |
|   40 | Sindhi             | —                    |  No   |
|   41 | Xiang Chinese      | —                    |  No   |
|   42 | Polish             | `pl`                 |  Yes  |
|   43 | Min Nan Chinese    | —                    |  No   |
|   44 | Algerian Arabic    | —                    |  No   |
|   45 | Malay              | `ms`                 |  Yes  |
|   46 | Bhojpuri           | —                    |  No   |
|   47 | Burmese            | `my`                 |  Yes  |
|   48 | Hakka Chinese      | —                    |  No   |
|   49 | Uzbek              | `uz`                 |  Yes  |
|   50 | Sundanese          | —                    |  No   |
|   51 | Moroccan Arabic    | —                    |  No   |
|   52 | Azerbaijani        | `az`                 |  Yes  |
|   53 | Dutch              | `nl`                 |  Yes  |
|   54 | Yoruba             | `yo`                 |  Yes  |
|   55 | Sudanese Arabic    | —                    |  No   |
|   56 | Igbo               | `ig`                 |  Yes  |
|   57 | Saraiki            | —                    |  No   |
|   58 | Malagasy           | —                    |  No   |
|   59 | Awadhi             | —                    |  No   |
|   60 | Cebuano            | `ceb`                |  Yes  |
|   61 | Ukrainian          | `uk`                 |  Yes  |
|   62 | Somali             | —                    |  No   |
|   63 | Gan Chinese        | —                    |  No   |
|   64 | Bavarian           | —                    |  No   |
|   65 | Nepali             | `ne`                 |  Yes  |
|   66 | Maithili           | —                    |  No   |
|   67 | Romanian           | `ro`                 |  Yes  |
|   68 | Nyanja             | —                    |  No   |
|   69 | Assamese           | —                    |  No   |
|   70 | Madurese           | —                    |  No   |
|   71 | Rangpuri           | —                    |  No   |
|   72 | Haryanvi           | —                    |  No   |
|   73 | Magahi             | —                    |  No   |
|   74 | Marwari            | —                    |  No   |
|   75 | Isan               | —                    |  No   |
|   76 | Nigerian Fulfulde  | —                    |  No   |
|   77 | Chhattisgarhi      | —                    |  No   |
|   78 | Zulu               | `zu`                 |  Yes  |
|   79 | Khmer              | `km`                 |  Yes  |
|   80 | Sinhala            | `si`                 |  Yes  |
|   81 | Kazakh             | `kk`                 |  Yes  |
|   82 | Deccani            | —                    |  No   |
|   83 | Shona              | —                    |  No   |
|   84 | Akan               | —                    |  No   |
|   85 | Wolof              | —                    |  No   |
|   86 | Swedish            | `sv`                 |  Yes  |

Direct base-language-code match: **50 of 86**. Missing from the candidate ranking: **36**.

## Decision needed

“86 biggest languages” needs a ranking rule. The user can choose total speakers (L1+L2), native speakers (L1), or the existing 86 locale targets. If total L1+L2 speakers is intended, the current routes do not meet the target. Adding the missing 36 while keeping existing locale routes preserves current SEO URLs but produces more than 86 locales.
