# Otter design

[中文版](design.md)

Otter keeps vocabulary, reading and writing in one browser extension. Users can opt into direct model access for contextual explanations and multi-style rewrites.

1. **Local by default.** Translate English into Chinese on device. The user chooses when to enable remote model calls.
2. **Portable vocabulary.** Store words in SQLite WASM on OPFS. Support standard SQLite exports, imports and scheduled backups. Keep model keys separate.
3. **Controlled recovery.** Merge by default. Confirm full replacement. Preserve live data on validation or write failure.

## Popup navigation

The popup supports widths from 320 to 390 px. A fixed header shows review progress and the settings shortcut. The labeled tabs keep Vocabulary, Reading, Practice and Statistics in reach while the content scrolls. The vocabulary view menu and sort button serve different purposes. The practice hub separates the number of cards reviewed from cloze accuracy. Today’s scores stay visible above the selected statistics period.

Reading offers original, full bilingual and hover modes above the analysis. The selection menu translates individual paragraphs. Practice places sentence feedback and the mistake notebook below daily tasks. Feedback leads with the suggested revision. The notebook lets learners filter cards before exploring history or starting a drill.

Settings groups web reading, speech and the study plan together. Translation and cache preferences share a second group. Backup and diagnostics share the last group. Detail screens keep Save visible. Leaving an edited screen requires confirmation before discarding changes.

See [architecture](docs/architecture.en.md), [database format](docs/data-model.en.md) and [privacy](docs/privacy.en.md).

## Reading center and practice

The popup and side panel retain Vocabulary, Reading, Practice and Statistics. The reading center switches between the active page and the local library. Read now and Save for later share a notice that both save article text. Typography, translation and shadowing controls live in a separate reader tab.

[Side panel](docs/screenshots/panel.png) · [Dark mode](docs/screenshots/dark.png) · [Reader](docs/screenshots/reader.png)

Daily reviews and cloze tasks lead the practice page. Dictation, AI stories and vocabulary estimates have separate exercises. Statistics includes weekly reports and model usage. Settings groups appearance, shortcuts and migration.

[Dictation](docs/screenshots/dictation.png) · [Self-assessment](docs/screenshots/assessment.png) · [Weekly report](docs/screenshots/weekly.png)
