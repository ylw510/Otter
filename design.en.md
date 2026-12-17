# Otter design

[中文版](design.md)

Otter keeps vocabulary, reading and writing in one browser extension. Users can opt into direct model access for contextual explanations and multi-style rewrites.

1. **Local by default.** Translate English into Chinese on device. The user chooses when to enable remote model calls.
2. **Portable vocabulary.** Store words in SQLite WASM on OPFS. Support standard SQLite exports, imports and scheduled backups. Keep model keys separate.
3. **Controlled recovery.** Merge by default. Confirm full replacement. Preserve live data on validation or write failure.

See [architecture](docs/architecture.en.md), [database format](docs/data-model.en.md) and [privacy](docs/privacy.en.md).
