# Extension architecture

[中文版](architecture.md)

- Content scripts provide selection, hover and rewrite controls. The browser Translator API runs in the document so that a click can activate the first language pack download.
- The popup displays vocabulary, preferences and diagnostics. Backup management opens in an extension tab so that a file picker does not dismiss the UI.
- The Manifest V3 service worker checks message origins, routes model and database requests, monitors downloads and manages alarms. Content scripts receive the translation mode, hover preference and speech settings. Eligible pages also request unmastered terms and levels for the CSS Custom Highlight API. Only the extension UI can change levels and record reviews.
- An on-demand offscreen document owns download Blob URLs and a dedicated worker. That worker runs the bundled SQLite WASM engine using the OPFS `opfs-sahpool` VFS and serializes SQL on one connection.

## Backup flow

Writes update a revision token in the same transaction. Automatic backup compares that token with the last successfully downloaded snapshot. Changes during a download remain eligible for the next backup.

The backup tab passes a temporary file Blob URL to the offscreen document. A read-only in-memory connection checks the application ID, version, schema and integrity. Bound statements copy only known columns in one transaction. Replacement verifies the live revision again to avoid overwriting changes after confirmation.
