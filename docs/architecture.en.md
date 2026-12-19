# Extension architecture

[中文版](architecture.md)

- Content scripts provide selection, hover and rewrite controls. The browser Translator API runs in the document so that a click can activate the first language pack download.
- The popup displays vocabulary, exercises, statistics, preferences and diagnostics. Backup management opens in an extension tab so that a file picker does not dismiss the UI.
- The Manifest V3 service worker checks message origins, routes model and database requests, monitors downloads and manages alarms. Content scripts receive the translation mode, hover preference and speech settings. Only the extension review UI can submit self-ratings.
- An on-demand offscreen document owns download Blob URLs and a dedicated worker. That worker runs the bundled SQLite WASM engine using the OPFS `opfs-sahpool` VFS and serializes SQL on one connection.

## Highlights and local cards

1. The build combines the CMUdict word list with spelling rules and common irregular forms to create a compressed index. The service worker loads it on demand. Eligible tabs receive only active card IDs, terms, levels and available forms. Exact matches still work if the index fails to load.
2. Content scripts put terms and variants in a token trie. Longer matches win, with exact matches breaking ties. The CSS Custom Highlight API paints up to 200 ranges per document. Each range maps to card IDs. A hover fetches one card at a time and renders it in a closed shadow root, even if hover translation is off. Each reading request checks highlight settings, site exclusions and private browsing status.
3. Quick actions can change the level of an active card or remove it without submitting a review. These changes refresh vocabulary and page highlights. Visible encounters are deduplicated by card ID per document and batched in SQLite. Count changes refresh the vocabulary UI without triggering another page scan.

## Local study flow

1. The [scheduler](../extension/src/schedule.ts) bundles [ts-fsrs](../extension/public/licenses/ts-fsrs.txt) for FSRS-6 with 90% target retention, fuzz disabled and a single 10-minute step for learning and relearning. The popup preview and database share these parameters. Optional refresher reviews keep Mastered on Good or Easy. Hard or Again returns the card to regular study.
2. [Cloze generation](../extension/src/cloze.ts) reuses the offline inflection index and highlight matcher. Exact terms take precedence. Repeated instances of one answer share a blank response. If several inflections match without an exact term, the sentence is skipped. The popup compares answers locally.
3. The service worker accepts ratings, cloze results and activity requests only from the extension UI and reads the quota from local settings. The database checks the date, allowance and review eligibility, including the expected repetition count, in the transaction that updates the card, daily record and revision. Duplicate submissions cannot inflate scores.
4. [Statistics](../extension/src/statistics.ts) fill gaps in the trend by local calendar date. Streaks count back from today, or yesterday if today is still empty. Mastery and frequent terms reflect the current vocabulary regardless of the selected period.

## Backup flow

Writes update a revision token in the same transaction. Automatic backup compares that token with the last successfully downloaded snapshot. Changes during a download remain eligible for the next backup.

The backup tab passes a temporary file Blob URL to the offscreen document. A read-only in-memory connection checks the application ID, version, schema and integrity. Bound statements copy only known columns in one transaction. Replacement verifies the live revision again to avoid overwriting changes after confirmation.
