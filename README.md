# The Tokenizer Tax

AI charges some languages more than others for the exact same sentence. This site measures Article 1 of the Universal Declaration of Human Rights in 444 languages with three tokenizers (GPT-4, Llama 3 and GPT-4o) and maps the results against the world's 6,742 living spoken languages.

Live site: https://jlconnolly01-star.github.io/tokenizer-tax/

By James Connolly, AI and Global Languages, Virginia Tech, Fall 2026.

## What's here

- `index.html`, `app.js`: the page.
- `tokenizer.js`: the three tokenizers, running in the browser.
- `data/langs.json`: one row per measured language, with its Article 1 text and token counts.
- `data/gray.json`: living languages with no copy of the Declaration in the collection.
- `data/k4.bin`, `data/k4o.bin`, `data/llama-extra.bin`: tokenizer vocabularies.
- `scripts/`: the Python and Node scripts used to build and check the data. Paths inside them point to the machine they ran on.

## Sources

UDHR in Unicode (eric-muller/udhr), Glottolog 5.4, OpenAI tiktoken, Meta's Llama 3 tokenizer, Unicode CLDR population estimates via langcodes, and Wikimedia's list of Wikipedia editions via Pywikibot. Full citations are at the bottom of the page.

Third-party licenses for d3, topojson-client, world-atlas and the fonts are in `licenses/`.
