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
