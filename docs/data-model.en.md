# Vocabulary database

[中文版](data-model.md)

SQLite WASM uses the logical OPFS path `/otter.db`. Export a standard, standalone SQLite snapshot from the backup tab. The underlying OPFS pool files are internal to SQLite.

[words.ts](../extension/src/db/words.ts) defines and validates the schema. Files use `application_id` = `0x4f545452` (OTTR) and `user_version` = 6. The extension upgrades v1–v5 databases in a transaction and validates backups against the schema for their version on a read-only connection.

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

Phrase cards store the canonical expression (such as `take … for granted`) in `words.word` and the actual sentence in `words.sentence`. Grouping preserves separate IDs and study histories. Previewing an analysis leaves the database unchanged.

Preferences, model credentials and backup progress live separately in `chrome.storage.local`.

## Version 6 · Articles and organization

The [migration](../extension/src/db/library.ts) adds two strict tables. Older cards start uncategorized. Article and label mutations update the backup revision.

- `library` identifies articles by `id` and deduplicates by full `url`. It stores title, site, plain text (up to 100,000 characters), level, word and unfamiliar counts, truncation and save time in milliseconds. `position` tracks the last sentence index, `progress` the furthest percentage and `days` a JSON map of local dates to foreground seconds. Saving the same URL reuses its snapshot. Cards match by source URL and survive article removal.
- `labels` is keyed by `word_id` and cascades on card deletion. Each card has one optional `book` and a JSON array of up to 12 unique `tags`. Each name is limited to 40 characters. Clearing both removes the row.
- Merge adds only new articles and labels for newly inserted cards. Replace rebuilds both tables from the snapshot. Restoring an older version with Replace leaves both empty. Decrypted files follow the same SQLite validation and import path.

## Contextual explanations (0.2.1)

Schema v6 is unchanged. The structured response is serialized as searchable text in `words.explanation`. Confirming a retry updates that field. Manual edits in `words.translation` retain display priority. Context strength and acceptance live in extension preferences.
