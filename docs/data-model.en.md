# Vocabulary database

[中文版](data-model.md)

SQLite WASM uses the logical OPFS path `/otter.db`. Export a standard, standalone SQLite snapshot from the backup tab. The underlying OPFS pool files are internal to SQLite.

[words.ts](../extension/src/db/words.ts) defines and validates the schema. Files use `application_id` = `0x4f545452` (OTTR) and `user_version` = 5. The extension upgrades v1–v4 databases in a transaction and validates backups against the schema for their version on a read-only connection.

- `words.mastery` is `new` (default), `learning` or `mastered`. The nullable `reviewed_on` field stores the last self-rating date in local YYYY-MM-DD format.
- `words.encounters` holds a nonnegative integer for each card. New cards and cards migrated or imported from v1 or v2 start at zero. Different contexts have separate counts. Deleting a card removes its count. Merge preserves local counts for existing IDs. Replace uses the snapshot’s counts.
- `words.schedule` stores FSRS card JSON with difficulty, stability, state, repetitions, lapses, intervals and learning steps. Both `due` and `last_review` use Unix milliseconds. New and legacy cards have no schedule until their first rating. A legacy rating from today still counts toward today’s limit.
- `words.practiced_on` holds the last local cloze date. A miss sets `priority` to 1 until the next rating or a manual change to Mastered.
- `study_days` uses `(word_id, day)` as its primary key. Each local day stores the number of ratings (`ratings`), successful recalls (`remembered`) and a nullable cloze result (`cloze`, 0 incorrect, 1 correct). A card deletion cascades to these rows. Merge imports history for new IDs only. Replace restores the snapshot’s records. Earlier backups contribute no inferred scores.
- `words` stores UUIDs, words, sentences, translations, explanations, source URLs, sites, titles and millisecond timestamps. An index orders rows by descending `created_at` and `id`.
- `meta` stores a revision token updated on every successful change.

Version 5 adds two tables. Both cascade on card deletion. Merge imports their rows for new cards only. Replace restores the snapshot in full. The notebook still reads v4 review and cloze history from `study_days`.

- `focus_flags` uses `word_id` as its key. The `state` is `marked` (manually flagged) or `dismissed`. No row means automatic inclusion. A new miss clears a dismissal.
- `drills` stores `attempts` and `missed` per `(word_id, day)` using the local date. Drills leave `study_days` and schedules untouched.

Phrase cards store the canonical expression (such as `take … for granted`) in `words.word` and the actual sentence in `words.sentence`. Grouping preserves separate IDs and study histories. Article reports are never written to SQLite.

Preferences, model credentials and backup progress live separately in `chrome.storage.local`.
