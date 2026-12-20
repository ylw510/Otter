# Chrome Web Store submission kit

[中文版](store.md) · [Installation](../README.en.md#install) · [Privacy](privacy.en.md)

## Listing draft

**Otter**

Save English words in context, listen to articles in a dedicated tab and practice through spaced review, cloze and dictation.

Select an unfamiliar expression to hear it, translate it or save it with its sentence. The next time it appears, hover over the highlight to recall where you first saw it.

- Check an article’s difficulty and key terms in the side panel. Save it for later or open a separate reader. Adjust typography, shadow one sentence at a time or hide the text to practice listening.
- Fill gaps in saved sentences and practice dictation. Spaced review uses your ratings to schedule the next session. Drill by article, book or tag and check weekly progress.
- Export to Anki, CSV or Markdown. Encrypt your library locally and manually sync with your own HTTPS file host.

The interface is in Simplified Chinese. Saving, library access and review require no account. Browser translation requires a supported Chrome build and language pack. Optional direct model features send relevant content to the provider you configure with your own key. Provider charges may apply.

## Assets and package

| Use | File |
| --- | --- |
| Icon | [128 × 128 PNG](../extension/icons/icon128.png) |
| Small promotional tile | [440 × 280 PNG](store/promo.png) |
| Reading center and practice | [1280 × 800 PNG](store/center.png) |
| Reader tab | [1280 × 800 PNG](screenshots/reader.png) |

From the repository root run `npm run install:extension`, `npm run lint:extension`, `npm run test:extension` and `npm run pack:extension`. Upload `build/releases/otter-extension.zip` with manifest.json at its root. Upload media separately. Check dashboard fields against the current English manifest description.

## Single purpose and permissions

Otter helps users learn vocabulary and expressions from English pages they read. The extension bundles scripts, dictionaries and SQLite WASM. Model responses are treated as data.

| Permission | Purpose |
| --- | --- |
| `<all_urls>` | Selection tools, highlights, analysis and writing help across the sites users read, plus user-selected model and storage endpoints. |
| `storage` | Preferences, model credentials, cache, usage counters and backup status. |
| `offscreen`, `unlimitedStorage` | Host the SQLite worker and temporary download URLs and reduce eviction risk for OPFS cards and articles. |
| `alarms`, `downloads` | Check scheduled backup conditions, save snapshots and monitor Otter’s backup jobs. |
| `sidePanel` | Keep vocabulary, reading, practice and statistics alongside web pages. |

## Before submission

- Load the extracted package in a fresh Chrome profile and run the [acceptance checks](../extension/README.en.md#020-acceptance-checks). Reviewers can save an English selection, open 阅读 → 沉浸阅读 and review it via 练习 without signing in. Check upgrades, native voices, shortcuts and a real storage service in a separate test profile.
- Verify version, developer contact details, support URL, public privacy policy URL and asset rights. Use the [data flow guide](privacy.en.md) to disclose page content, selections, URLs, typed text, study data, credentials and optional third-party transfers. Otter includes no advertising trackers or third-party analytics SDK.
- Inspect screenshots and package for private data, keys and test configuration. Confirm distribution and publishing settings before submitting through a developer account. Building the repository only generates files.
