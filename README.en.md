# <img src="extension/icons/icon48.png" width="36" alt=""> Otter · English reading and writing in Chrome

[中文版](README.md) · [Install](#install) · [Reading and review](#from-reading-to-review) · [Reading center](#reading-center-and-immersive-reader) · [Personalized study](#personalized-study-and-weekly-report) · [Reading analysis](#contexts-and-reading-analysis) · [Bilingual reading](#bilingual-reading) · [Writing and mistakes](#sentence-practice-and-mistake-notebook) · [Context strength](#context-strength-and-retries) · [Model access and rewriting](#model-access-and-rewriting) · [Backups](#backups-and-recovery) · [Build from source](#build-from-source)

Select an English phrase, check its meaning in Simplified Chinese and save it with the sentence you found it in. When you come across another form of the word, hover over its highlight to recall the original sentence and meaning.

**Saving words and using Chrome’s built-in translator require no API key.** Add your own model key for contextual explanations, rewrites and sentence feedback. The extension interface is in Chinese.

![Selecting “drift apart” on a page about sea otters opens the Save and Translate controls and a Chinese translation](docs/screenshots/reading.png)

## Install

1. Unzip `otter-extension.zip` into a folder you plan to keep. If you have the source code, [build the extension](#build-from-source) first.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the extension folder containing `manifest.json`. For a source build, choose `build/extension/`.
4. Pin Otter from Chrome’s Extensions menu and refresh any English pages you already have open.

Otter requires Chrome 116+. On-device English-to-Chinese translation uses the [Translator API](https://developer.chrome.com/docs/ai/translator-api) in desktop Chrome 138+ on supported devices and pages. Your first click on 翻译 (Translate) may start a language pack download. If translation is unavailable, you can still save words. Otter won’t automatically send your text to a model provider.

## From reading to review

Try the sentence from the screenshot. Select **drift apart**, click 翻译 (Translate), then 保存 (Save). For a single word, you can also hover over it. Toggle 悬浮翻译 (Hover translation) under 设置 → 网页阅读 (Settings → Web reading).

> Otters are less likely to **drift apart** when they hold paws.

Use the speaker on the selection menu to hear the selection, 原句 to hear the full sentence, or 复制 to copy the selection. After you click 解释 (Explain) or 翻译 (Translate), look below the word or phrase for its American IPA. The speaker beside the term reads it aloud even when offline IPA is unavailable.

Under 设置 → 英文朗读, preview US or UK English and adjust the speed (0.5–2×), then click 保存设置. Automatic reading is off by default. Cards and daily reviews use the same voice preferences. Offline IPA remains American.

Open Otter from the toolbar. The bottom bar has four tabs labeled 词库 (Vocabulary), 阅读 (Reading), 练习 (Practice) and 统计 (Statistics). The gear at the top right opens Settings. Find extension details under 高级与诊断 (Advanced and diagnostics).

- **Browse vocabulary.** The menu next to 我的词库 switches between 紧凑列表 (compact list), 完整卡片 (full cards) and 语境分组 (group by term). Otter remembers the last view. In the compact list, click a term to expand the card or use the speaker directly. The button beside Search reverses the date order.
- **Add your own meaning.** In browser mode, translate first and then click Save to include the result with the sentence and source. You can also save directly, then click ＋ 添加释义 or the pencil to add or edit your own note.
- **Find the sentence.** Search for `paws` to bring back the phrase. Search also matches words, meanings and sources. Click the speaker to hear the pronunciation. Cards show offline American IPA from the bundled [CMUdict](https://github.com/cmusphinx/cmudict), including for existing entries. Speech remains available for words outside the dictionary.
- **Return to the article.** Click the source link at the bottom of a card. Otter opens the page and tries to locate and highlight the phrase.
- **Delete a card.** Click the trash icon at the top right of the card, then click 确认删除. Cards for the same word in other sentences or on other pages stay in your vocabulary.

<p align="center">
  <img src="docs/screenshots/vocabulary.png" width="31%" alt="Compact vocabulary with a view menu, search and mastery filters">
  <img src="docs/screenshots/study.png" width="31%" alt="Daily review and cloze progress">
  <img src="docs/screenshots/settings.png" width="31%" alt="Grouped settings for reading, study, translation, storage and diagnostics">
</p>

### Recognize and save expressions

Try selecting only **took** in the sentence below.

> We **took** their help for granted until the kelp disappeared.

![Selecting took reveals the expression take … for granted with its meaning and a separate Save phrase button](docs/screenshots/phrase.png)

- Click 收藏短语 (Save phrase) to keep **take … for granted**, its Chinese gloss, the original sentence and the source. The toolbar’s Save button still saves the selection alone. The speaker plays the phrase as written.
- With highlights enabled, *take our friendship for granted* will match the saved expression as a whole. During cloze practice enter the entire missing text, including the object.
- The offline phrase list covers common phrasal verbs, idioms and collocations. It can miss unfamiliar patterns and suggest unintended meanings. In direct mode, click 解释短语 for an explanation in context. This follows your cache and automatic saving preferences and may incur provider charges.

### Reading center and immersive reader

On a regular English page open 阅读 → 当前网页. Choose 沉浸阅读 to open a separate reader tab or 稍后阅读 to save it for later. **Both actions store extracted plain text and source information locally.** The same URL reopens the saved snapshot. To replace it, remove the old article first. Removal clears its progress and reading history and keeps vocabulary cards.

![The reader tab with bilingual paragraphs, highlighted vocabulary and sentence playback controls](docs/screenshots/reader.png)

- Switch between 英文 (English), 双语 (bilingual) and 点译 (reveal a paragraph on demand). Use Aa 排版 for font size, spacing, width and paper color. Hover over a highlight for the saved meaning or select text to translate, listen or save with context.
- Select a sentence and press 朗读 to start continuous speech with highlighting and scrolling. Jump, change speed, repeat one sentence, or select 逐句跟读 to stop after each sentence. Press play to start the next sentence. 隐藏原文 hides the text. Resuming a manual pause restarts the current sentence.
- In 阅读库, search titles or filter by source, difficulty and progress. The progress bar shows the furthest point. Reopening returns to the last recorded sentence. You can mark short pieces finished. The vocabulary estimate combines unmastered matches and preview candidates at save time. Expand 本文收藏词汇 for cards sharing the URL or choose 本文专项 to drill them.
- AI 阅读理解 generates three multiple-choice questions for the article or a selected excerpt of up to 5,000 characters. Answers are graded locally with explanations. Check model output against the passage.

The reader uses the article analysis extraction limits. Complex layouts and pages that load in stages may yield incomplete text. Only save material you are entitled to keep.

### Contexts and reading analysis

<p align="center">
  <img src="docs/screenshots/contexts.png" width="320" alt="Three uses of run grouped under one heading with separate mastery levels">
  <img src="docs/screenshots/reading-level.png" width="320" alt="Reading analysis with a sample CEFR estimate, word counts and key vocabulary">
</p>

**Compare uses of a word.** Choose 语境分组 from the vocabulary view menu. Expand a group to compare sentences and sources, edit meanings, change levels or delete individual cards. Search and filters apply before grouping. Each group shows the highest encounter count among matching cards. Every card retains its own review schedule. Choose 紧凑列表 or 完整卡片 to return to individual cards.

**Preview an article.** Open 阅读 (Reading) on an English web page in a regular window. The panel shows the English word count, estimated time at 180 words per minute, distinct saved terms matched and how many of those are still active. Expand 词汇分布 for the CEFR breakdown or 建议预习 for suggested terms. Expand a term to see it in context or save a suggested word with its sentence. 定位网页原文 takes you to the start of the article. Use 重新分析 after a dynamic page finishes loading.

**Interpreting the estimate.** The A1–C2 estimate uses offline vocabulary bands, word frequency and sentence length. The distribution counts occurrences of recognized words. Estimates are withheld below 30 English words or 50% coverage. Long pages are sampled. Layout, names and specialized terms can affect results. [See the method and data sources](docs/architecture.en.md#reading-analysis).

### Bilingual reading

On a regular English web page, open 阅读 → 全文双语. As you scroll, Chinese translations appear below English paragraphs in view. You can still select text, inspect highlights and save words. Click 原文 to remove translations. **Alt+Shift+B** on the page starts full reading or closes any active translation mode.

![English paragraphs with vocabulary highlights and Chinese translations underneath](docs/screenshots/bilingual.png)

- For a quick look, choose 悬浮译段 and hover over a paragraph for about half a second. Move away to hide the translation. To keep translations visible, select text and click 译段. This translates each entire paragraph touched by the selection.
- The default uses Chrome’s built-in translator. Select English text and click 翻译 first to prepare the language pack. Direct mode asks for confirmation before sending paragraphs to your provider and may incur charges. Avoid sensitive pages.
- Each paragraph can contain up to 5,000 characters. A session allows 100,000 requested characters and reuses identical translations. Click 重试 to resume after a service error. Closing the mode or reloading clears translations.

### Meeting saved words again

Save `drift apart` from the example above. On a page where the extension is active, hover over **drifted apart** in the next sentence.

> The two otters slowly **drifted apart** as the tide came in.

![Hovering over drifted apart reveals the saved phrase, pronunciation, original context, encounter count and actions](docs/screenshots/saved-hover.png)

- **Recognize forms.** The offline index covers common verb forms, plurals, comparatives and superlatives. Saving `run` also highlights `runs`, `ran` and `running`. Saving `running` works in reverse. Longer phrases win, with exact spellings preferred for matches of equal length. Coverage is partial and the index cannot distinguish different meanings of the same spelling.
- **Use a saved card.** Hover to see the saved meaning and sentence or play the pronunciation. Click 查看详情 to expand the text and source site. Use the numbered button to switch between contexts. Change the active card’s level or select 取消收藏 and confirm to remove just that card. Press Esc to dismiss.
- **Track encounters.** Each matching card gains one encounter when a highlight first enters the viewport. Multiple occurrences, inflections, scrolling and redraws count once per document. Reloading or opening a new page starts a new visit. Counts appear in the hover card and vocabulary list. Mastered cards keep their counts and stop accumulating encounters.
- **Choose where it runs.** The 高亮已收藏词汇 switch and site exclusions control matching, saved cards and counts together. Private windows skip these features. Hovering over a highlight reads local data without a model request, even when hover translation is off.

### Reading highlights and mastery

- **Read.** On regular web pages, orange marks new terms and blue marks terms in progress. Matching ignores case and handles phrases across inline formatting. Otter limits highlights to 200 per page and skips code and editable fields. Disable highlighting globally or on the current site under 设置 → 网页阅读, then save.
- **Track progress.** Select 生词 (New), 学习中 (Learning) or 已掌握 (Mastered) on each card. Filter below the search field. Cards for different contexts have independent levels. New takes precedence over Learning. Highlighting stops once all cards for the term are mastered.

### Spaced repetition, cloze practice and statistics

Select 练习 (Practice) in the bottom bar or click the review progress at the top. 今日练习 shows separate progress for 间隔复习 (Spaced review) and 原句填空 (Cloze). Start either task or resume the next available one. Scheduling, grading and statistics run locally without a model key.

<p align="center">
  <img src="docs/screenshots/fsrs.png" width="31%" alt="Four FSRS ratings and estimated intervals">
  <img src="docs/screenshots/cloze.png" width="31%" alt="A saved sentence with the target word hidden">
  <img src="docs/screenshots/statistics.png" width="31%" alt="Sample streak, mastery distribution, weekly calendar and frequently seen terms">
</p>

**Review.** Recall the meaning from the term and sentence, then click 显示释义. Each button previews the next interval. Choose 忘记 (Again) if you forgot the answer, 困难 (Hard) if recall took effort, 良好 (Good) for normal recall or 简单 (Easy) for effortless recall. FSRS saves each rating immediately and schedules the next review using that card’s history. Again sets the card to New. Successful recall moves active cards to Learning. You can mark a card Mastered manually without recording a rating.

**Cloze.** Supply the word or phrase as it appeared in the sentence. For a saved card *run* in *They ran home*, enter *ran*. Listen to the sentence or reveal the initials for a hint. Grading ignores case, extra spaces and straight versus curly apostrophes. A miss shows the answer, first difference and source link if available. It marks the card New and gives it review priority. Cloze results are separate from FSRS ratings. Otter skips mastered cards, sentences without context and ambiguous inflections.

**Daily plan.** Set the daily limit in 设置 → 学习计划 and click 保存设置. Each mode has its own allowance of 10 cards per local day by default, adjustable from 1 to 100. Reviews prioritize missed cloze items, then scheduled cards that are due, then new cards. Same-day repeats use no extra slots. Missed cards that need a new slot wait until tomorrow if the limit is reached. Mastered cards leave the queue by default. Optional refresher reviews wait at least 30 days after the last rating or initial save.

**Statistics.** Open 统计 to see today’s scores, the current streak and mastery distribution. Select dates on the weekly calendar. With at least two active days the week switches to a bar chart. Switch to 30 天 for a longer trend and click a bar for daily counts. Self-reported recall includes Hard, Good and Easy out of all ratings, including repeats. Cloze accuracy uses submitted answers only. Either activity counts toward the streak. The top five unmastered terms are ranked by lifetime encounters, taking the highest count across contexts. Click 查看全部 to see the rest.

### Sentence practice and mistake notebook

**Write with a saved term.** Configure 模型直连 under 设置 → 翻译方式 and save. In 练习 → AI 造句, choose a card, write a sentence and click AI 批改. For *We drift apart last summer.*, compare *We drifted apart last summer.* with the original. Check grammar, usage, the reason for the revision and a similar example with a Chinese translation. Listen, edit and resubmit, or click 下一词. Each submission sends just the target and your sentence and may incur charges. Leaving the exercise clears the draft and feedback.

<p align="center">
  <img src="docs/screenshots/feedback.png" width="31%" alt="Sentence feedback explaining why drift needs the past tense">
  <img src="docs/screenshots/notebook.png" width="31%" alt="Mistake notebook with category filters and per-card counts">
  <img src="docs/screenshots/drill.png" width="31%" alt="Recall drill with the meaning revealed and two rating buttons">
</p>

**Find weak words.** Open 练习 → 错题本 and expand a card for its sentence, meaning and daily history. Each context has its own counts. Mastered cards are hidden unless manually marked.

| Filter | When a card appears |
| --- | --- |
| 全部 (All) | One forgotten review, incorrect cloze or missed drill, or any category below |
| 反复遗忘 / 拼写困难 | At least two misses across reviews and drills / at least two incorrect cloze answers |
| 高频生词 / 长期未掌握 | At least three encounters while unmastered / still New after 14 calendar days |
| 易混淆 | Expand a vocabulary card and select 标记易混淆 to flag it manually |

**Practice a group.** Select a category and click 开始专项练习. Recall the meaning, reveal it, then rate your answer. Repeat just the misses at the end. Removing a card from the notebook preserves the card and its history. Restore automatic inclusion under 已移出, or miss the card again to bring it back. Drills run locally. Neither drills nor sentence practice affect daily limits, streaks, mastery or FSRS scheduling.

### Personalized study and weekly report

<p align="center">
  <img src="docs/screenshots/shelf.png" width="31%" alt="Filter the reading library by source, level and progress">
  <img src="docs/screenshots/story.png" width="31%" alt="A B1 story based on selected weak terms">
  <img src="docs/screenshots/weekly.png" width="31%" alt="Comparison of two seven-day periods">
</p>

| Entry | How it works |
| --- | --- |
| 练习 → 听写 | Dictate up to 10 terms or saved sentences, listen slowly, check spelling and repeat misses. FSRS remains unchanged. |
| 练习 → AI 短文 | Choose up to 10 terms manually or from the notebook and select an A1–C2 level. Generate a short story and listen to it. |
| 练习 → 词汇量评估 | Self-rate five random terms from each level. The estimate sums each band’s reported recognition rate times the band size. The level is the highest consecutive band with at least four known items starting at A1. This sample only covers the bundled vocabulary. |
| 统计 → 学习周报 | Compare the last seven days with the preceding seven for articles, focused reading time, cards saved, reviews and cloze attempts. Removing cards or articles affects totals. |
| 统计 → AI 用量与费用 | See input and output tokens by provider and model. Enter rates per million tokens to estimate costs. Missing usage is counted separately. Check your provider’s bill for actual charges. |

**Books and tags.** Expand a card to assign one custom book and up to 12 comma-separated tags. Clear and save to remove. Open 词书与标签 · 导出 to filter, drill or export the results. Anki imports the tab-separated text with front, back and tag columns. CSV and Markdown include meanings, sentences, sources and categories. Use a database backup to retain scheduling.

**Side panel and shortcuts.** The button beside Settings keeps Otter open alongside web pages. Settings offers system, light and dark themes. Use 快捷键 to change the default Alt+Shift+O (popup), Alt+Shift+S (side panel) and Alt+Shift+L (library) in Chrome. Rebind conflicting combinations there. Configure or disable the bilingual shortcut in 网页阅读.

Reading questions, stories and sentence feedback require direct model access and may incur fees. Story requests send selected terms and level. Quiz requests send the selected excerpt. Results stay in the current view.

## Model access and rewriting

Use a model when you need an explanation tailored to a sentence or want to compare several ways to phrase an idea.

1. Open **设置 → 翻译方式 → 模型直连** (Settings → Translation → Direct model access). Select OpenAI, DeepSeek or a custom OpenAI Chat Completions-compatible provider. Enter your API key, choose a model from the 模型名称 dropdown, then click 保存设置 (Save settings).
2. **While reading**, select a phrase and click 解释 (Explain). By default, Otter saves the selection, explanation, sentence and source to your vocabulary when the explanation succeeds, including cache hits. Look for 已保存 (Saved).
3. **Explore a word.** Start with the part of speech, short definition and contextual meaning. Expand AI 深度解析 on a card or in the selection popup. Choose collocations, roots and origins, synonyms, examples, a memory aid, base form, word family, tone or phrase detection. Each topic has its own cache entry. Opening an uncached topic can incur a model charge. Details leave saved meanings intact.
4. **While writing**, enter English text in a supported field and click **✦** in the lower-right corner. Compare professional, idiomatic, casual and tech-post versions. Click 替换原文 (Replace original) to apply a suggestion, or close the panel to keep your draft.

<table>
  <tr><th>Configure the model</th><th>Explain selections and rewrite text</th></tr>
  <tr>
    <td valign="top"><a href="docs/screenshots/model.png"><img src="docs/screenshots/model.png" width="320" alt="Provider, API key, model dropdown and Refresh list button in direct mode"></a></td>
    <td valign="top">
      <a href="docs/screenshots/explain.png"><img src="docs/screenshots/explain.png" width="502" alt="Cached explanation for billows with a Saved indicator"></a><br>
      <a href="docs/screenshots/writing.png"><img src="docs/screenshots/writing.png" width="502" alt="Purple sparkle button in the lower-right corner of a text box"></a><br>
      <a href="docs/screenshots/rewrite.png"><img src="docs/screenshots/rewrite.png" width="502" alt="The original draft and four alternative versions, each with a Replace original button"></a>
    </td>
  </tr>
</table>

OpenAI and DeepSeek include preset choices. After entering your key, click 刷新列表 (Refresh list) to request models for that key. Refreshing keeps your current selection. Check that the model supports Chat Completions. If a custom provider cannot list models, use 手动指定模型 ID (Enter model ID manually).

The screenshots use sample entries, translations and rewrites. For a custom endpoint, enter a base URL such as `https://example.com/v1` or the full `/chat/completions` URL. HTTPS is required outside loopback addresses.

### Context strength and retries

In *The library feels bloated*, a preceding paragraph about the AWS SDK helps identify a software library and a criticism of its complexity. Read the primary meaning and domain first. Expand 原句翻译 (sentence translation), 其他常见含义 (other senses) or AI 深度解析 (in-depth analysis) as needed. The screenshots use a sample model response.

<p align="center">
  <img src="docs/screenshots/contextual.png" width="68%" alt="Software development sense of bloated with translation and retry controls">
  <img src="docs/screenshots/context-strength.png" width="27%" alt="Smart is the default context strength">
</p>

Choose **设置 → 翻译方式 → 模型直连 → 上下文强度** and save the scope for direct model lookups. Browser translation stays on device.

| Mode | Additional input beyond the selection and its sentence |
| --- | --- |
| 精简 (Lean) | No page metadata or neighboring text. |
| **智能 (Smart, default)** | Page title, site name and one sentence on either side, up to 360 characters each, including across adjacent paragraphs. |
| 深度 (Deep) | Title, site, up to 800 characters on each side within the current paragraph and excerpts up to 480 characters each from adjacent paragraphs. |

After an upgrade, until you save the scope, manual lookups ask for permission to expand that request. Cancel to use Lean. Hover stays in Lean until you save settings. Some page layouts offer limited context.

- **Retry a sense.** Click 重新解释 to bypass the cache. Optionally change 自动识别领域 to software development, finance, medicine, law, academia, business or everyday life before retrying.
- **Include more context.** On a page or in the reader, 更多上下文 asks to use Deep for this request. It leaves your preference unchanged and is hidden when already using Deep. Card retries use saved information without reopening the source.
- **Keep a correction.** Preview the result, then confirm 更新已收藏释义 or 保存新释义 to store it. Manual edits retain display priority. Cancelling or a failed request leaves the card intact. Retries and larger inputs may incur charges.

**Automatic saves.** Repeating the same selection in the same sentence on the same page reuses one card. Your edits take precedence. Hover previews, private windows and failed requests skip automatic saving. To opt out, turn off 解释后自动收藏 under 设置 → 收藏与缓存 and click 保存设置.

**Explanation cache.** Otter shows 本地缓存 (Local cache) when it reuses an explanation for the same selection, sentence, context scope and content, domain, prompt version and model settings. Under 设置 → 收藏与缓存 → 解释缓存, set the lifetime (1–365 days, default 7) and capacity (1–2,000 entries, default 200). Click 保存设置 (Save settings) to apply changes, including 恢复默认 (Restore defaults). Age is measured from creation. Otter keeps the newest explanations when the limit drops. 清除缓存 (Clear cache) takes effect immediately and leaves saved vocabulary intact.

**Privacy and costs.** The key is stored unencrypted in the extension’s local settings. Depending on the feature, direct mode sends a selection with context, a rewrite draft, a paragraph, a target term with your sentence, a quiz excerpt or story terms with a difficulty level to the chosen provider. Switching to direct mode turns hover translation off. Enabling it can trigger billable requests as you move over unhighlighted words. [Read the privacy guide](docs/privacy.en.md).

## Backups and recovery

Otter stores vocabulary in SQLite WASM on the current browser profile’s private file system (OPFS). **Export your vocabulary before uninstalling Otter, deleting your profile or moving to another computer.** Open **设置 → 数据与备份** (Settings → Data and backups).

| Goal | Steps |
| --- | --- |
| Back up now | Click 导出 .db (Export). Find the timestamped file under `Otter/` in your downloads folder. |
| Schedule backups | Enable 自动备份 (off by default). When vocabulary changes, Otter backs it up at most once every 24 hours and keeps the latest seven automatic copies. |
| Move to another computer | Copy the `.db` file to the new device, select it in Otter and click 合并导入 (Merge). Local entries win when IDs match. |
| Restore a snapshot | Select the file, choose 替换整个词库 (Replace entire vocabulary) and confirm. Export your current vocabulary first if you want to keep it. |

<p align="center">
  <img src="docs/screenshots/backup.png" width="530" alt="Data and backups shows the export button, automatic backup folder, last backup time and restore options">
</p>

<details>
<summary>Backup timing, file locations and safety</summary>

- Otter checks for changes when you enable automatic backups, at browser startup and hourly while Chrome is running. Each profile rotates through `otter-1.db` to `otter-7.db` under its own `Otter/auto-xxxxxxxx/` folder. Manual exports are separate.
- Confirm the download if prompted. The backup page shows the latest successful backup time and filename.
- Database backups contain cards, original sentences, sources, study records and saved articles. They exclude your API key. Keep backups safe.
- **Export a backup before upgrading.** Otter upgrades SQLite v1–v5 databases and backups to v6 while preserving existing data. Restore new backups with a version supporting v6.

</details>

### Encrypted backups and device sync

Open 设置 → 数据与备份 and use a passphrase of at least 12 characters to export or restore an encrypted `.otter` file. Lost passphrases cannot be recovered. The encrypted file limit is 128 MB. Regular `.db` files and scheduled backups remain unencrypted.

1. Supply a trusted HTTPS/WebDAV file URL ending in `.otter`. The server must support GET, PUT, conditional writes and strong ETags. Enter a username and application password if needed.
2. Push a snapshot from the first device. Pull and import it on the other device using the same URL and passphrase. Connection details stay in the current backup page.
3. Merge adds only new card IDs and new article URLs. To transfer updated schedules, tags or progress for existing entries, back up the destination first and choose Replace. This overwrites the entire local card and reading library.
4. Sync is manual. Pull and check your data before pushing a snapshot that replaces the remote copy. Pull again if the remote version changes during a write.

## Build from source

Use Node.js 22.12+ and npm. From the repository root, run the following commands.

```sh
npm run install:extension
npm run build:extension
```

Follow the [installation steps](#install) using `build/extension/`. To update, rebuild in the same directory and reload Otter in Chrome’s extension manager. Changing the unpacked path can change the extension ID and storage location.

<details>
<summary>Testing, packaging and custom output paths</summary>

```sh
npm run test:extension
npm run lint:extension
npm run pack:extension
```

CI runs on Ubuntu only. After packaging with the default paths, run `python3 scripts/verify-extension-zip.py` from the repository root to repeat the CI check. It uses the Python 3 standard library to verify CRCs, manifest version and required assets, then compare the ZIP with `build/extension/` file by file.

The ZIP is written to `build/releases/otter-extension.zip`. Alternatively, run `npm ci` and `npm run build` inside `extension/` to build into `extension/dist/`.

On Linux and macOS, run `./otter-extension.sh help` for options such as `./otter-extension.sh pack -o ~/Downloads` or `./otter-extension.sh pack -o /mnt/hgfs/Share --no-zip`.

</details>

[Store preparation](docs/store.en.md) · [Architecture](docs/architecture.en.md) · [Data model](docs/data-model.en.md) · [Build troubleshooting](docs/build-troubleshooting.en.md) · [Icons](docs/design-icons.md)
