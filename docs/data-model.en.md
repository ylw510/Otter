# Vocabulary database

[中文版](data-model.md)

SQLite WASM uses the logical OPFS path `/otter.db`. Export a standard, standalone SQLite snapshot from the backup tab. The underlying OPFS pool files are internal to SQLite.

[words.ts](../extension/src/db/words.ts) defines and validates the schema. Files use `application_id` = `0x4f545452` (OTTR) and `user_version` = 1.

- `words` stores UUIDs, words, sentences, translations, explanations, source URLs, sites, titles and millisecond timestamps. An index orders rows by descending `created_at` and `id`.
- `meta` stores a revision token updated on every successful change.

Preferences, model credentials and backup progress live separately in `chrome.storage.local`.
