# Shravya

**Can this page be read aloud in its own language?**

Shravya (ಶ್ರವ್ಯ, श्रव्य, శ్రవ్య: "audible") checks web pages in Indian languages for the mistakes that stop screen readers from reading them, and repairs the ones a program can repair safely.

It runs on the command line, as a plug-in for [axe-core](https://github.com/dequelabs/axe-core), or as a single page that works offline: `npm run build`, open `dist/index.html`, paste your HTML.

## Why

A web page says which language its text is in with a `lang` attribute. Many Indian-language pages keep the `lang="en"` of the template they were built from. A screen reader that believes the page then gives the text to an English voice.

What happens next depends on the language. We gave the open-source speech engine eSpeak NG 1.52 the names of 100 countries in each language, once marked correctly and once marked as English:

| Marked as English | Still said right | Said differently | Spelled out letter by letter |
|---|---|---|---|
| Odia, Sindhi, Telugu, Urdu | 0 | 0 | 100 |
| Assamese | 25 | 20 | 55 |
| Konkani | 0 | 100 | 0 |
| Nepali | 33 | 67 | 0 |
| Marathi | 63 | 37 | 0 |
| Hindi | 78 | 21 | 1 |
| Punjabi | 80 | 18 | 2 |
| Gujarati | 93 | 7 | 0 |
| Tamil, Bangla | 98, 99 | 2, 1 | 0 |
| Kannada, Malayalam | 100 | 0 | 0 |

The Odia word for India comes out as "Oriya letter B 2 D, Oriya letter B 3 E ...". Other speech engines behave differently; we measured this one because anyone can repeat it (`evidence/speech.py`).

Text typed in fonts from before Unicode, such as Kruti Dev or Nudi, is worse. "भारत सरकार" is stored as `Hkkjr ljdkj`, and no voice can read that whatever the page says.

## What it finds

| Rule | Example | Repaired by `--fix` |
|---|---|---|
| `lang` | Kannada text on a page marked English, or marked `ka` (that is Georgian), `kan`, `kannada` or `in` (Indonesian) | yes |
| `lang` | English paragraphs on a page marked Hindi | yes |
| `legacy-font` | Text in Kruti Dev, DevLys, Nudi, Baraha, Shree-Lipi and other pre-Unicode fonts | no, reported |
| `legacy-text` | The same text when the font is named somewhere we cannot see | no, reported |
| `vague-link` | Links called "ಇಲ್ಲಿ ಕ್ಲಿಕ್ ಮಾಡಿ", "यहाँ क्लिक करें", "click here" | no, reported |

A repair touches only `lang` attributes and `<span lang>` wrappers, uses as few of them as possible, and leaves every other byte of the file alone. When the text could be Hindi, Marathi or Nepali, Shravya asks instead of guessing.

## Use

Needs Node 22 or later.

```bash
npx github:abhibm360-sys/shravya page.html          # check
npx github:abhibm360-sys/shravya --fix page.html    # repair in place
npx github:abhibm360-sys/shravya --json *.html      # for scripts; exit code 1 means errors were found
```

```
notice.html: 6 of 6 pieces of Indian-language text carry the wrong language
  error   2:1      Kannada text is marked as English. Set lang="kn" on <html>. Then mark the part still in English (en).
                   "ಜಿಲ್ಲಾ ಪಂಚಾಯತ್ ಸೂಚನೆ"  and 4 more like it
```

With axe-core, in Playwright, Cypress or anything else that already runs it (`npm run build` makes the file):

```js
await page.addScriptTag({ path: "dist/shravya-axe.js" });
await page.evaluate(() => { shravya.register(axe); return axe.run(); });
```

## How well it works

**Against other checkers.** 15 pages with 73 planted problems and 22 correct pages, all in one browser (`cd bench && npm install && npm run bench`):

| | Found | False alarms |
|---|---|---|
| Shravya 0.1.0 | 68 of 73 | 0 |
| axe-core 4.14.1 | 5 | 0 |
| IBM Equal Access 4.0.36 | 5 | 0 |
| HTML_CodeSniffer 2.5.1 | 2 | 0 |

The others are good tools doing a different job: they check that a language code is present and valid, not that it matches the text. We wrote these pages ourselves, so read the table as a list of what each tool looks for, not as a score on real websites. On the first run, before two fixes, Shravya found 66 with one false alarm.

**On text we did not write.** Half of the interface strings in Chrome's own language packs, held back from development (`evidence/real-strings.mjs`):

- Sentences of six words or more: right for 99.5% of Hindi, 95.0% of Marathi, 99.4% of Bangla and 99.5% of Urdu. It said "unsure" for nearly all the rest and was wrong for 2 of 11,008.
- One- or two-word labels: it says "unsure" for 38 to 87% of them, depending on the language, and was wrong for 1 of 4,020. On a real page such labels take the language of the text around them.
- 0 of 324,742 strings in 55 languages were mistaken for text in a pre-Unicode font.

**The repair.** On 1,500 random pages the visible text never changed, nothing but `lang` was touched, nothing repairable was left, and a second run changed nothing. On 400 small random page structures the number of edits equals the minimum found by trying every possibility.

## What it does not do yet

- It does not notice Marathi marked as Hindi, or Assamese marked as Bangla: same script, wrong language. All four such cases in the bench are missed.
- It does not notice Hindi written in Latin letters and marked as English. The one such case in the bench is missed.
- On the command line it cannot see fonts named in external stylesheets. The axe-core plug-in can.
- It does not convert pre-Unicode text to Unicode. It tells you where a converter is needed.
- The font list and the "click here" lists were compiled from general knowledge. No fluent speaker has reviewed them yet (see `reviewed` in `data/vague-links.json`).

## Related work

Bhuiyan, Varvello, Zaki and Staicu measured 120,000 websites in twelve languages and found that over 40% of those in India and Bangladesh have less than 10% of their accessibility text in the local language ([arXiv:2508.18328](https://arxiv.org/abs/2508.18328)). Their tool Kizuki extends Lighthouse to check the language of image descriptions. Shravya covers the visible text, the language codes and the old fonts.

## Help

The rules live in `data/` as plain JSON. If you read Indian languages, checking one word list is the most useful thing you can do. Every change to behaviour comes with a test.

```bash
npm install && npm test        # 73 tests
npm run test:browser           # 15 more in Chrome
```

## How it was made

An AI coding assistant (Claude) wrote most of the code, tests and documentation, tests first. [OWNER: one true sentence on what you checked yourself, for example the Hindi, Kannada and Telugu lists.] Every number above comes from a script in this repository.

Code: MIT. Files in `data/`: CC0, use them in any project.
