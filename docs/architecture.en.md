# Extension architecture

[中文版](architecture.md)

- Content scripts provide selection, hover and rewrite controls. The browser Translator API runs in the document so that a click can activate the first language pack download.
- The popup displays vocabulary, preferences and diagnostics. Backup management opens in an extension tab so that a file picker does not dismiss the UI.
- The Manifest V3 service worker checks message origins, routes model and database requests, monitors downloads and manages alarms. Content scripts receive the translation mode, hover preference and speech settings. Only the extension review UI can submit self-ratings.
- An on-demand offscreen document owns download Blob URLs and a dedicated worker. That worker runs the bundled SQLite WASM engine using the OPFS `opfs-sahpool` VFS and serializes SQL on one connection.

## Highlights and local cards

1. The build combines the CMUdict word list with spelling rules and common irregular forms to create a compressed index. The service worker loads it on demand. Eligible tabs receive only active card IDs, terms, levels and available forms. Exact matches still work if the index fails to load.
2. Content scripts put terms and variants in a token trie. Longer matches win, with exact matches breaking ties. The CSS Custom Highlight API paints up to 200 ranges per document. Each range maps to card IDs. A hover fetches one card at a time and renders it in a closed shadow root, even if hover translation is off. Each reading request checks highlight settings, site exclusions and private browsing status.
3. Quick actions can change the level of an active card or remove it without submitting a review. These changes refresh vocabulary and page highlights. Visible encounters are deduplicated by card ID per document and batched in SQLite. Count changes refresh the vocabulary UI without triggering another page scan.

## Backup flow

Writes update a revision token in the same transaction. Automatic backup compares that token with the last successfully downloaded snapshot. Changes during a download remain eligible for the next backup.

The backup tab passes a temporary file Blob URL to the offscreen document. A read-only in-memory connection checks the application ID, version, schema and integrity. Bound statements copy only known columns in one transaction. Replacement verifies the live revision again to avoid overwriting changes after confirmation.
