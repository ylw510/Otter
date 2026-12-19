# 词库格式

[English](data-model.en.md)

扩展使用 SQLite WASM 和 OPFS。数据库逻辑路径为 `/otter.db`。请通过「数据与备份」获得标准的单文件 SQLite 快照。OPFS 内部的文件由 SQLite 管理，不能直接当作备份。

表结构和校验逻辑见 [words.ts](../extension/src/db/words.ts)。文件的 `application_id` 为 `0x4f545452`（OTTR），`user_version` 为 3。第 1、2 版 SQLite 词库在事务中自动升级。导入时按对应版本校验旧表结构，原文件保持只读。

- `words.mastery` 取值为 `new`（默认）、`learning`、`mastered`。`reviewed_on` 为最近一次自评的本地日历日期（YYYY-MM-DD），从未自评时为空。
- `words.encounters` 是每张词卡的累计遇见次数，为非负整数。新卡片和从第 1、2 版升级或导入的词卡默认为 0。不同原句独立计数，删除词卡会同时删除其计数。合并导入时，相同 ID 保留本机次数，替换时使用备份的次数。

- `words` 存储 UUID、词条、原句、释义、解释、来源 URL、站点、标题及毫秒时间戳。索引按 `created_at` 和 `id` 降序排列。
- `meta` 记录当前词库版本标记。每次成功修改都会更新该标记。

设置、模型密钥和自动备份进度保存在 `chrome.storage.local` 中，不进入数据库。
