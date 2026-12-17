# Data model (server)

English | [中文版](data-model.md)

SQLite is used by default (`DATABASE_URL`), with SQLAlchemy models in `server/app/models/`.

## Main tables

- `words`: vocabulary item, context, explanation, translation, source metadata, and creation time

Legacy tables and scheduling columns remain untouched. New databases create only the `words` table. The pagination index covers owner, creation time and ID. New rows store identical context and sentence text once. Responses fall back to the sentence when the context is absent.

## Extension storage

The service worker reads and writes words in IndexedDB (database `otter`, table `words`). The extension uses `chrome.storage.local` for configuration.
