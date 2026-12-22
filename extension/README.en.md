# Otter · Chrome extension

[中文](README.md) · [Installation and usage](../README.en.md)

Run `npm ci` in this directory to install dependencies. Use `npm run dev` for development or `npm run build` for a production build. Load the generated `dist/` folder in Chrome.

See the [root build and packaging instructions](../README.en.md#build-from-source) and the [icon generation guide](../docs/design-icons.md).

To build into a shared directory, set `EXTENSION_SHARED_ROOT` and run `npm run build:shared` or `npm run pack:shared`. The default shared directory is `/mnt/hgfs/Share`.

## Popup regression checks

Run `npm run lint`, `npm test` and `npm run build` here. Load the build and check [popup navigation](../design.en.md#popup-navigation) at widths of 320 and 390 px.

- Switch between compact, full-card and grouped views. Reopen the popup to check persistence. Expand a long entry and scroll to its sentence, editing and deletion controls.
- Open an English article. Check the reading breakdown, suggested terms and saving. Use the progress shortcut to complete a review and a cloze question. Compare today’s scores with period totals in Statistics.
- Save a daily plan and check progress after returning to Practice. Leave edited voice preferences without saving to check the discard prompt. Open Data and backups in its own tab.
- Test full, hover and selected paragraphs, new page content and Alt+Shift+B on a page with hidden text, code and editable fields. Verify highlights and original text after closing. Declining direct mode must send no paragraph request.
- Test setup, failed feedback, retry and card changes in AI 造句. Verify that only the term and draft reach the provider.
- Miss a review or cloze item. Check notebook filters, manual flags, dismissal and re-entry. Complete a drill and retry the misses. Verify unchanged daily progress and scheduling, then check history after backup restore.

## 0.2.0 acceptance checks

1. Open the side panel on an English article. Switch tabs, verify analysis and save the same URL twice. Expect a single item. Play and shadow sentences in a separate tab, change the type size and select a sentence halfway through a long article. Reopen and check the sentence number and first utterance. Advance one sentence and scroll to the bottom to verify completion in the library.
2. Drill one article’s cards. Filter by book and tag and export CSV, Markdown and Anki. Check dictation, self-assessment, weekly summaries and dark mode.
3. Use a test model for stories, reading questions and missing usage. Cancel direct translation consent and verify no translation request leaves the browser.
4. In a temporary profile, check old database migration, encrypted round trips, wrong passphrases and remote revision conflicts. Back up before replacing. See the [submission checklist](../docs/store.en.md).

## 0.2.1 contextual lookup checks

Use a test provider and two adjacent paragraphs containing “The AWS SDK library works.” and “The library feels bloated. Initially, it was implemented in C++.” Double-click bloated in the second paragraph.

1. Smart should include the previous paragraph’s final sentence and the next sentence. Insert a hidden element and a form. Check that neither hidden text nor a source URL field reaches the provider. Switch to Lean and verify the absence of title, site and adjacent sentences.
2. Change the title to verify cache isolation. Select a domain and retry to bypass the cache. Cancelling the additional context request should send nothing.
3. Retry on a page, in the reader and from a saved card. Add a manual note and verify that cancellation preserves the original and confirmation updates only the model field.
