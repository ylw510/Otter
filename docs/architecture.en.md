# Extension architecture

[中文版](architecture.md)

- Content scripts provide selection, hover and rewrite controls. The browser Translator API runs in the document so that a click can activate the first language pack download.
- The [popup](../extension/src/popup/App.tsx) has four tabs for vocabulary, reading, practice and statistics. The gear opens grouped preferences and diagnostics. Backup management opens in an extension tab so a file picker cannot dismiss it.
- The Manifest V3 service worker checks message origins, routes model and database requests, monitors downloads and manages alarms. Content scripts receive the translation mode, hover preference and speech settings. Only the extension review UI can submit self-ratings.
- An on-demand offscreen document owns download Blob URLs and a dedicated worker. That worker runs the bundled SQLite WASM engine using the OPFS `opfs-sahpool` VFS and serializes SQL on one connection.

## Popup state

[useStudy](../extension/src/popup/useStudy.ts) keeps the header, vocabulary list and practice hub on the same review queue. It refreshes the cards on `WORDS_CHANGED` and recomputes due work on focus, at the next due time and at local midnight. The hub uses the same cloze rules as the exercise. An active exercise keeps a snapshot so saving an answer leaves feedback visible. The statistics tab and practice hub load activity on demand. Saving preferences updates the study limit and voice for the current popup.


## Highlights and local cards

1. The build combines the CMUdict word list with spelling rules and common irregular forms to create a compressed index. The service worker loads it on demand. Eligible tabs receive only active card IDs, terms, levels and available forms. Exact matches still work if the index fails to load.
2. Content scripts put terms and variants in a token trie. Longer matches win, with exact matches breaking ties. The CSS Custom Highlight API paints up to 200 ranges per document. Each range maps to card IDs. A hover fetches one card at a time and renders it in a closed shadow root, even if hover translation is off. Each reading request checks highlight settings, site exclusions and private browsing status.
3. Quick actions can change the level of an active card or remove it without submitting a review. These changes refresh vocabulary and page highlights. Visible encounters are deduplicated by card ID per document and batched in SQLite. Count changes refresh the vocabulary UI without triggering another page scan.

## Context grouping and phrase matching

- [Context grouping](../extension/src/contexts.ts) runs after search, filtering and sorting. Keys normalize case, whitespace and apostrophes. Distinct spellings and inflections stay separate. Group order follows the first matching card. Grouping performs no database writes.
- The [phrase list](../extension/src/phrases.ts) indexes expressions by their first word and its inflections. Selection offsets disambiguate repeated words. The longest expression covering the selection wins. An ellipsis allows one to five English words between fixed parts, stopping at punctuation and common clause boundaries. Selecting only the object does not suggest the enclosing expression.
- The [matcher](../extension/src/content/vocabularyMatcher.ts) activates patterns for saved entries in the built-in list only. Literal matches win ties. User text is always literal. Highlights, hover, encounters, cloze and reading analysis share matching rules.

## Reading analysis

1. The popup requests text from the active HTTP(S) page in a regular window. The content script verifies the sender and prefers a single visible article, then the main region or body. It skips editors, forms, code, navigation, hidden elements and extension controls. Paragraphs stay separate. Scanning stops at 30,000 nodes or 100,000 characters.
2. The [analysis module](../extension/src/readingLevel.ts) counts English tokens, resolving exact spellings before inflections. For multiple levels per spelling it uses the lowest. The estimate starts at the 90th percentile of recognized tokens. It rises by one band, capped at C2, if mean sentence length reaches 24 words or if B2+ words outside the common list account for at least 12% of recognized tokens. Below 30 words or 50% coverage no estimate is shown. This heuristic has no official CEFR calibration.
3. Matched saved terms are grouped, with New taking precedence over Learning. The panel lists up to 20 active terms and 12 suggested words. Suggestions include B2+ and less common B1 vocabulary outside saved matches, ordered by occurrence count. Analysis does not increment encounters.
4. The [bundled list](../extension/public/reading/levels.txt) combines English levels from [cefr-analyzer 0.1.1](https://www.npmjs.com/package/cefr-analyzer/v/0.1.1) ([MIT](../extension/public/licenses/cefr-analyzer.txt)) and the first 5,000 words from [popular-english-words 1.0.2](https://www.npmjs.com/package/popular-english-words/v/1.0.2) ([ISC](../extension/public/licenses/popular-english-words.txt)). For maintenance, extract `src/vocabulary/dict.ts` and `words.js` from the respective npm packages and run `node extension/scripts/prepare-reading.mjs path/to/dict.ts path/to/words.js`. Normal builds use the checked-in list.

## Bilingual reading and sentence feedback

[Bilingual reading](../extension/src/content/bilingual.ts) shares the article root and text exclusions. Full mode uses IntersectionObserver to queue visible blocks and MutationObserver to batch updates. Hover waits 550 ms. Selection mode translates intersecting paragraphs. Translations live in closed shadow roots. Closing disconnects observers, removes notes and discards late responses.

The [paragraph translator](../extension/src/content/paragraphTranslator.ts) reuses identical translations within a session and waits for manual retry after a service error. The content script calls browser translation or sends `TRANSLATE_PARAGRAPH` serially. The service worker restricts paragraph messages to regular web pages and `COACH_SENTENCE` to extension pages. Both bypass explanation caching and automatic saving.

## Local study flow

1. The [scheduler](../extension/src/schedule.ts) bundles [ts-fsrs](../extension/public/licenses/ts-fsrs.txt) for FSRS-6 with 90% target retention, fuzz disabled and a single 10-minute step for learning and relearning. The popup preview and database share these parameters. Optional refresher reviews keep Mastered on Good or Easy. Hard or Again returns the card to regular study.
2. [Cloze generation](../extension/src/cloze.ts) reuses the offline inflection index and highlight matcher. Exact terms take precedence. Repeated instances of one answer share a blank response. If several inflections match without an exact term, the sentence is skipped. The popup compares answers locally.
3. The service worker accepts ratings, cloze results and activity requests only from the extension UI and reads the quota from local settings. The database checks the date, allowance and review eligibility, including the expected repetition count, in the transaction that updates the card, daily record and revision. Duplicate submissions cannot inflate scores.
4. [Statistics](../extension/src/statistics.ts) fill gaps in the trend by local calendar date. Streaks count back from today, or yesterday if today is still empty. Mastery and frequent terms reflect the current vocabulary regardless of the selected period.

The [notebook](../extension/src/weakWords.ts) combines review misses, incorrect cloze answers and drills by card ID with manual flags, encounter counts and age in local calendar days. `GET_MISTAKES` reads only days with errors or drills. `FOCUS_ACTION` updates flags or drills and the backup revision. Drills snapshot the filtered list and can repeat just the missed cards.

## Backup flow

Writes update a revision token in the same transaction. Automatic backup compares that token with the last successfully downloaded snapshot. Changes during a download remain eligible for the next backup.

The backup tab passes a temporary file Blob URL to the offscreen document. A read-only in-memory connection checks the application ID, version, schema and integrity. Bound statements copy only known columns in one transaction. Replacement verifies the live revision again to avoid overwriting changes after confirmation.

## Reading center, side panel and reader tab

The popup and `panel.html` share App and its four navigation items. Chrome commands open the popup, side panel or `#library`. The current-page view listens for tab activation and completed loads and ignores stale replies. Saving an article puts only its ID in the new tab’s `#reader=` fragment. Text comes from SQLite.

The [reader](../extension/src/reader/Reader.tsx) uses Intl.Segmenter within paragraphs, the inflection matcher and browser speech synthesis. Playback and resume use sentence indices. The timer and focus and visibility events trigger progress writes. Translations and questions stay in the current view. Article cards match by source URL. Both article and category filters reuse notebook drills.

[Exercises](../extension/src/popup/pages/Exercises.tsx) grade dictation locally and sample the bundled levels for self-assessment. Stories and questions use the direct model through `LESSON`. [Weekly reports](../extension/src/popup/pages/Reports.tsx) compare consecutive seven-day windows. [Usage aggregation](../extension/src/background/usage.ts) serializes local writes and counts responses missing token totals separately.

## Encrypted snapshots

The [Web Crypto module](../extension/src/db/encrypted.ts) derives an AES-256-GCM key with PBKDF2-SHA256 at 600,000 iterations. The file holds `OTTER01` (also authenticated as additional data), a random 16-byte salt, random 12-byte IV, ciphertext and authentication tag, up to 128 MiB total. SQLite validation follows decryption. Extension pages release temporary Blob URLs after use.

Push reads and decrypts an existing file first. A 404 permits creation with `If-None-Match: *`. Overwriting requires confirmation and a strong ETag for `If-Match`. On conflict, pull again before choosing how to proceed. Preconditions cover the interval between that read and write. There is no automatic reconciliation or deletion propagation.

## Contextual explanations

[Page extraction](../extension/src/content/passage.ts) anchors visible text to the selection Range and uses Intl.Segmenter. Only nearby sibling blocks are considered across paragraphs. Forms, code blocks and hidden elements are skipped. Reader selections use sentence indices. Saved cards use existing metadata. The [input builder](../extension/src/explainContext.ts) limits fields and sizes. The worker narrows private, unapproved hover and stale requests.

The [cache](../extension/src/background/explanationCache.ts) hashes `explain-v3`, strength, topic, model settings and effective model input. Ordinary concurrent calls share work. Refresh bypasses hits and in-flight calls. Older replies cannot overwrite newer results. Failures leave a good cached answer intact. Bump the version when changing prompt semantics.
