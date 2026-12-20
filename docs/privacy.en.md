# Privacy

[中文版](privacy.md)

## Translation

- Browser mode may download language packs. Translation runs on device without automatic remote fallback.
- Direct mode sends selections with nearby text or input for rewriting to the chosen model provider. Hover translation can automatically send unhighlighted words and context and can incur charges. Choose a trusted provider.
- Clicking 刷新列表 (Refresh list) sends the key currently entered to the selected provider to request model IDs. It sends no page content and does not save your settings.
- For DeepSeek, clicking 查询 API 余额 (Check API balance) sends the saved key to the official DeepSeek balance endpoint. This check sends no page content. Results appear only in Settings and are never stored or backed up.
- API keys are stored unencrypted in local extension settings. Access is restricted to trusted extension contexts. Switching modes retains the key. To remove it, clear the key field, choose browser mode and save.
- Selecting a topic under AI 深度解析 sends the term and the active explanation context to your configured provider on a cache miss. Topic responses share the explanation cache limits and stay separate from saved meanings.

## Direct lookup scope

Lean uses the selection and its sentence. Smart (default) also sends title (up to 180 characters), site name (100) and adjacent sentences (360 each). Deep uses title and site plus up to 800 characters on each side within the paragraph and 480 from each adjacent paragraph. A domain hint can be derived locally from this input or chosen manually. Lookups omit the source URL field. Page titles and text can themselves contain sensitive information.

After upgrading, manual lookups ask for one-time permission until you save the scope. Cancelling still sends the selection and sentence. Saving direct model settings also applies the chosen scope to enabled hover lookups. Unconfirmed hover and private web page lookups use Lean. Cancelling the separate 更多上下文 prompt sends no request. Provider charges and retention policies apply.

Neighboring excerpts are never stored as separate card or cache fields. Generated context, translations and secondary senses can quote them. A successful retry refreshes its cache entry. The preview requires confirmation to update the card. Automatic saving can fill an empty AI field and preserves existing explanations. Manual edits remain separate.

## Bilingual reading, writing and drills

In-page bilingual reading starts off and runs only on regular HTTP(S) pages. Browser translation runs locally. Direct mode requests confirmation, then sends one paragraph at a time to your provider according to the active mode. This includes paragraphs that scroll into view, hovered paragraphs or entire paragraphs touched by a selection. The last option can include text outside the selection. Requests omit page URLs and saved vocabulary. Closing the mode stops further requests and clears temporary translations. It cannot recall text already sent.

Clicking AI 批改 sends the target term and your own sentence to the provider. It omits the saved context and source. The extension retains drafts and feedback only for the current exercise. Both sentence feedback and paragraph translations may incur fees and stay out of the explanation cache and card database. Check the provider’s retention policy.

The notebook and drills run locally. Backups include flags, dismissals, daily drill counts and misses. Dismissal preserves history. Deleting a card clears its local records.

## Speech and copying

Otter uses browser speech synthesis and prefers local voices matching the selected accent. Some system voices may send spoken text to an online service. Automatic reading is off by default. Clicking 复制 writes the selection to the clipboard. Otter does not read clipboard contents. Speech and view preferences stay local.

## Highlights and reviews

Highlights are enabled by default on regular HTTP and HTTPS pages. Content scripts match unmastered terms and levels locally. Highlighting sends no page content to a model. Sites may detect which text is highlighted. Disable this feature globally or per host in Settings. Excluded hostnames stay in local settings. Private windows and excluded sites skip saved-card previews and encounter counts.

Inflection matching uses a bundled index. Hovering over a highlight reads a single local card’s definition, original sentence, source site, save date and learning state without contacting a model. IPA comes from the offline dictionary. The set of cards already counted in a document stays in memory. Only the cumulative count is stored. Otter keeps no encounter URLs, page text or timestamps for individual visits. Database backups include mastery levels, last review dates and counts.

FSRS scheduling, cloze grading and statistics run locally without model requests. Typed answers stay in the exercise UI. Only the card ID, local date and pass/fail result are submitted. Backups include card schedules, practice dates, priority flags and daily rating and cloze records. Deleting a card removes its local study history. Previously exported backups retain their data. Daily limits and refresher preferences live in local settings.

## Reading analysis and phrases

Opening Reading or clicking Reanalyze requests text from the active page in a regular window for local analysis in the popup or side panel. This is independent of automatic highlighting. The extension makes no model call for the report and discards preview text and results unless you save the article or open the immersive reader. Saving a suggested term adds that term, its sentence and source to the local database and future backups. The grouping preference stays in local settings.

Recognition, built-in glosses and Save phrase use local data. In direct mode, Explain phrase follows the explanation cache, transmission and automatic saving rules. It may send the canonical expression and selected context to your selected provider.

## Storage and downloads

By default, clicking Explain in a regular window saves the selection, sentence, explanation, page title and source URL to the local vocabulary database on success, including cache hits. Hover previews skip automatic saving. Turn off 解释后自动收藏 under 设置 → 收藏与缓存 to opt out. Clearing the cache leaves saved vocabulary intact.

By default, local extension storage caches up to 200 model explanations for reuse within seven days. Under 设置 → 收藏与缓存 → 解释缓存, you can adjust the lifetime (1–365 days) and capacity (1–2,000 entries). Entries have hashed identifiers, but the explanations may quote source text. Private tabs bypass this cache. Clear it in 设置 → 收藏与缓存. Backups exclude the cache and include explanations saved on vocabulary cards. Phonetic lookups use the bundled dictionary offline.

The vocabulary database lives in the current browser profile's OPFS. An offscreen document and a dedicated worker manage SQLite. The extension requests `unlimitedStorage` to prevent storage eviction. Removing the extension or profile can still remove its data.

Manual .db exports and opt-in automatic backups use the browser downloads permission to write SQLite files. Automatic backups use alarms to check for changes. Otter tracks only its recorded download ID. Unencrypted files contain vocabulary, context, meanings, sources, timestamps, labels, study records and saved articles. Settings and API keys are excluded. Removing the extension leaves downloaded files on disk.

The extension ships without analytics SDKs, ad trackers or provider credentials.

## Library and personalized exercises

Both 稍后阅读 and 沉浸阅读 save the page text, title, full source URL and difficulty summary locally. URLs can contain private parameters. The separate reader records sentence position, furthest progress and daily foreground seconds. Removing an article deletes its local reading history. Cards, downloads and remote copies remain. Dictation grading, vocabulary self-assessment and weekly summaries run locally. Playback uses the selected browser voice.

Direct translation in the reader sends paragraphs for translation. Generating questions sends the chosen excerpt (up to 5,000 characters per request). Answers are graded locally. AI stories send the selected words or phrases and difficulty. Provider charges may apply. Regular windows aggregate requests and available token counts by local date, provider and model, retaining the 1,000 most recently updated groups. Usage counters exclude prompts and keys. Private requests skip counting. Usage totals, rates and appearance preferences stay local and outside SQLite snapshots.

## Exports and sync

CSV, Markdown and Anki files are plain text and may contain sentences, sources and labels. Encrypted export protects a full snapshot locally with your passphrase. Lost passphrases cannot be recovered. The working database and scheduled backups remain unencrypted.

Only manual pushes and pulls contact your HTTPS file host. It can see connection metadata, file name, size, access times and any supplied login credentials. Use a separate app password. The encryption passphrase stays on device. Otter does not persist it or the connection credentials. Push reads an existing file first and asks before replacing it with an encrypted local snapshot. Manage access, retention and remote deletion with your storage provider.
