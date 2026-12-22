# 词库格式

[English](data-model.en.md)

扩展使用 SQLite WASM 和 OPFS。数据库逻辑路径为 `/otter.db`。请通过「数据与备份」获得标准的单文件 SQLite 快照。OPFS 内部的文件由 SQLite 管理，不能直接当作备份。

表结构和校验逻辑见 [words.ts](../extension/src/db/words.ts)。文件的 `application_id` 为 `0x4f545452`（OTTR），`user_version` 为 6。第 1–5 版 SQLite 词库在事务中自动升级。导入时按对应版本校验旧表结构，原文件保持只读。

- `words.mastery` 取值为 `new`（默认）、`learning`、`mastered`。`reviewed_on` 为最近一次自评的本地日历日期（YYYY-MM-DD），从未自评时为空。
- `words.encounters` 是每张词卡的累计遇见次数，为非负整数。新卡片和从第 1、2 版升级或导入的词卡默认为 0。不同原句独立计数，删除词卡会同时删除其计数。合并导入时，相同 ID 保留本机次数，替换时使用备份的次数。
- `words.schedule` 保存 FSRS 卡片的 JSON，包括难度、稳定性、阶段、复习和遗忘次数、间隔与学习步数。`due` 和 `last_review` 使用 Unix 毫秒时间戳。未评分及旧版词卡的排程为空，首次自评时建立排程。旧卡当天已自评时保留当日进度。
- `words.practiced_on` 记录最近填空的本地日期。`priority` 在填错时设为 1，下次提交自评或手动标为已掌握时清零。
- `study_days` 以 `(word_id, day)` 为主键，按本地日期记录评分次数 `ratings`、记得次数 `remembered` 和填空结果 `cloze`（空值为未作答，0 为错，1 为对）。删除词卡会级联删除这些记录。合并仅导入新增 ID 的学习记录，替换则整体恢复。旧备份不推算历史成绩。
- `words` 存储 UUID、词条、原句、释义、解释、来源 URL、站点、标题及毫秒时间戳。索引按 `created_at` 和 `id` 降序排列。
- `meta` 记录当前词库版本标记。每次成功修改都会更新该标记。

第 5 版新增两张表，均随词卡级联删除。合并导入时只添加新词卡的记录，替换时按备份整体恢复。第 4 版的复习和填空历史继续从 `study_days` 读取。

- `focus_flags` 以 `word_id` 为主键。`state` 为 `marked`（易混淆）或 `dismissed`（已移出）。无记录时按学习数据自动收录。再次遗忘或填错会清除移出状态。
- `drills` 以 `(word_id, day)` 为主键，存储本地日期的专项练习次数 `attempts` 和遗忘次数 `missed`。专项不写入 `study_days`，也不改排程。

短语使用 `words.word` 保存标准写法（如 `take … for granted`），`words.sentence` 保留实际原句。分组不会合并 ID 或学习记录。预览分析不会写入数据库。

设置、模型密钥和自动备份进度保存在 `chrome.storage.local` 中，不进入数据库。

## 第 6 版 · 阅读库与分类

[迁移脚本](../extension/src/db/library.ts) 新建两张严格类型表。旧词卡默认无分类。文章和分类更新同样会变更备份版本标记。

- `library` 用 `id` 标识文章，以完整 `url` 去重。保存标题、站点、纯文本（最多 100,000 个字符）、难度、总词数、未掌握数、截断标记和保存时间（毫秒）。`position` 保存最近句子序号，`progress` 取历史最高百分比，`days` 是本地日期到前台阅读秒数的 JSON 对象。重复保存同一网址沿用原快照。按来源网址关联词卡，移除文章不删除词卡。
- `labels` 以 `word_id` 为主键，随词卡级联删除。`book` 为一个词书名，`tags` 为最多 12 个去重标签的 JSON 数组，每个名称上限 40 字符。两项均为空时删除分类行。
- 合并只导入新文章和新增词卡的分类。替换会清空现有阅读库与分类，导入旧版本时这两张表将为空。加密文件解密后沿用相同的 SQLite 校验和导入过程。

## 语境解释（0.2.1）

继续使用第 6 版。结构化模型回复在 `words.explanation` 中保存为可搜索的多行文本。确认重新解释只更新此字段，`words.translation` 仍保存用户编辑并优先显示。上下文强度及确认状态只在扩展设置中保存。
