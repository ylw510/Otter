# 扩展架构

[English](architecture.en.md)

- 内容脚本显示划词菜单、悬浮翻译和改写界面。在页面中调用浏览器 Translator API，以便首次下载语言包时响应用户点击。
- [弹窗](../extension/src/popup/App.tsx)底部固定词库、阅读、练习和统计四个入口。右上角的齿轮打开分组设置，调试信息在「高级与诊断」内。备份管理在独立的扩展标签页打开，选择文件时不会因为弹窗失焦而中断。
- Manifest V3 Service Worker 校验消息来源，负责模型直连、词库请求、下载状态和备份定时器。内容脚本获取翻译方式、悬浮开关和朗读偏好。只有扩展内的复习页可以提交复习自评。
- 离屏文档按需创建，持有专用 Worker 和用于下载的 Blob URL。SQLite WASM 在该 Worker 中使用 OPFS 的 `opfs-sahpool` 文件系统，单个连接串行处理 SQL。扩展打包所有脚本与 WASM，无需运行时下载 SQLite。

## 弹窗状态

[useStudy](../extension/src/popup/useStudy.ts) 为顶部进度、词库和练习页提供同一份词卡和复习队列。收到 `WORDS_CHANGED` 后重新读取词库，恢复焦点、到达下次复习时间或本地跨日时重新计算任务。练习首页与原句填空使用相同的选题规则。答题过程中保留本轮队列快照，避免提交后立即跳过反馈。练习首页和统计页按需读取学习记录。保存设置后，当前弹窗同步更新学习计划和朗读偏好。

## 阅读高亮与本地词卡

1. 构建时用 CMUdict 词表、拼写规则和常见不规则词形生成压缩词形表。Service Worker 惰性加载该表，只向允许高亮的标签页返回未掌握词卡的 ID、词语、掌握程度和可用词形。词形表加载失败时保留原词匹配。
2. 内容脚本将词形和原词放入同一棵前缀树，按最长匹配、原词优先的顺序取词。CSS Custom Highlight API 标出的范围与词卡 ID 对应，每页最多 200 处。悬浮命中后只查询当前卡片，关闭自动悬浮翻译仍然可用。词卡在封闭的 Shadow DOM 中渲染。所有读写都会复核高亮设置、站点和无痕状态。
3. 快捷操作只能改变未掌握卡片的级别或删除该卡，不提交复习自评。修改会通知词库和各标签页更新。遇见次数按文档内的词卡 ID 去重，分批写入 SQLite。计数只刷新词库界面，避免重复扫描网页。

## 词汇分组与短语识别

- [语境分组](../extension/src/contexts.ts) 在搜索、掌握程度筛选和排序之后执行。分组键统一大小写、空格和英文撇号，保留不同拼写和词形。分组顺序跟随首张匹配卡片。该视图不修改数据库。
- [短语表](../extension/src/phrases.ts) 按首词及其常见变形建立索引。识别使用选区在原句中的位置，优先选择覆盖选区的最长匹配。省略号允许插入 1–5 个英文词，排除标点和部分从句边界。单独选中宾语不会触发外层搭配。
- [高亮匹配器](../extension/src/content/vocabularyMatcher.ts) 只为已收藏的内置表达式启用对应规则，同长度优先字面匹配。用户文本始终按字面处理。悬浮、遇见次数、原句填空和阅读分析复用同一套匹配逻辑。

## 阅读分析

1. 弹窗向当前普通 HTTP(S) 网页请求正文。内容脚本校验扩展来源，优先取唯一可见的 `article`，其次取 `main`、主区域或正文。跳过编辑区、表单、代码、导航、隐藏元素和扩展界面。最多扫描 30,000 个节点或 100,000 个字符，保留段落边界。
2. [分析模块](../extension/src/readingLevel.ts) 统计英文词次，先查分级词表，再利用离线词形表回退。一个拼写有多个级别时取最低级。按已识别词次的第 90 百分位估级。平均句长至少 24 词，或已识别词次中有至少 12% 为常用词表之外的 B2 及以上词汇时，上调一级，最高 C2。少于 30 词或覆盖率低于 50% 时不估级。这是阅读提示，未经过官方 CEFR 测评校准。
3. 已收藏词条按词汇分组，优先标记生词，其次学习中。最多展示 20 个尚未掌握的匹配词，以及 12 个建议预习的词。候选来自未被收藏匹配覆盖的 B2 及以上词汇和非常用 B1 词汇，优先展示文中出现次数较多的词。阅读分析本身不增加遇见次数。
4. [本机词表](../extension/public/reading/levels.txt) 使用 [cefr-analyzer 0.1.1](https://www.npmjs.com/package/cefr-analyzer/v/0.1.1) 的英文词级数据（[MIT](../extension/public/licenses/cefr-analyzer.txt)）和 [popular-english-words 1.0.2](https://www.npmjs.com/package/popular-english-words/v/1.0.2) 的前 5,000 个常用词（[ISC](../extension/public/licenses/popular-english-words.txt)）。维护时从两份 npm 包中分别提取 `src/vocabulary/dict.ts` 和 `words.js`，运行 `node extension/scripts/prepare-reading.mjs path/to/dict.ts path/to/words.js` 重新生成。常规构建直接使用仓库中的词表。

## 双语阅读与造句

[双语阅读](../extension/src/content/bilingual.ts) 复用正文定位和排除规则。全文模式用 IntersectionObserver 维护可见队列，MutationObserver 合并处理正文变化。悬浮模式等待 550 毫秒，选区模式按相交段落翻译。译文用独立的封闭 Shadow DOM 显示。关闭时断开观察器、移除译文并丢弃迟到的响应。

[段落翻译器](../extension/src/content/paragraphTranslator.ts) 在每轮阅读中复用相同原文的译文，服务失败后等待手动重试。内容脚本串行调用浏览器翻译或发起 `TRANSLATE_PARAGRAPH`。Service Worker 限制段落请求来自普通网页，限制 `COACH_SENTENCE` 来自扩展界面。两者独立于词条解释缓存和自动收藏。

## 本地学习流程

1. [排程模块](../extension/src/schedule.ts) 使用随扩展打包的 [ts-fsrs](../extension/public/licenses/ts-fsrs.txt) 实现 FSRS-6，目标记忆保持率为 90%，关闭随机扰动，学习与重新学习步长均为 10 分钟。弹窗预览和数据库写入共用同一套参数。已掌握词汇开启低频复习后，选择「良好」或「简单」保留已掌握状态，选择「困难」或「忘记」则重新加入常规学习。
2. [填空出题](../extension/src/cloze.ts) 复用本地词形表和网页匹配器，优先匹配收藏原词。同一答案重复出现时同时挖空。没有原词且匹配到多个不同变形时跳过。答案在弹窗内比较。
3. Service Worker 仅接受扩展界面的评分、填空和统计请求，从本机设置读取额度。数据库在同一事务中核对日期、额度、到期时间和复习次数，写入词卡、每日记录及备份版本标记。重复提交不会重复计分。
4. [统计模块](../extension/src/statistics.ts) 以本地自然日补齐趋势中的空日期。连续学习天数从今天往前算，今天尚未学习时从昨天开始。掌握分布和高频词使用当前词库，不受趋势时间范围影响。

[错题本](../extension/src/weakWords.ts) 按词卡 ID 汇总复习遗忘、填空错误和专项练习，结合手动标记、遇见次数与本地日历天数分类。`GET_MISTAKES` 只读取有错误或加练的日期。`FOCUS_ACTION` 更新标记或专项记录并触发备份版本变更。练习时冻结筛选结果，下一轮可只保留本轮未记住的词。

## 备份流程

数据库写入和版本标记在同一事务中提交。自动备份比较当前标记与最近一次成功备份的标记。每份快照携带导出时的标记，下载期间新增的内容仍会触发后续备份。

备份页面将选择的文件通过临时 Blob URL 交给离屏文档。导入先在只读内存连接中验证数据库标识、版本、结构与完整性，再将允许的列用参数绑定写入本机数据库。替换前会复核本机版本，避免覆盖用户确认之后发生的变更。

## 阅读中心、侧边栏和独立阅读页

弹窗与 `panel.html` 共用 App 和四项导航。快捷键通过 Chrome commands 打开弹窗、侧边栏或 `#library`。阅读中心将网页分析和本机阅读库分开。当前网页视图监听标签切换与加载完成，忽略过期请求。保存后只把文章 ID 放入新标签页的 `#reader=`，正文从 SQLite 读取。

[阅读页](../extension/src/reader/Reader.tsx) 使用 Intl.Segmenter 在段落内分句，复用词形匹配和浏览器语音。播放、定位和恢复共用句子序号。定时器与可见性、焦点变化触发进度保存。双语译文和试题留在当前视图。阅读库按来源网址关联词卡，文章词和分类词都复用错题本的专项练习。

[练习](../extension/src/popup/pages/Exercises.tsx) 在本机核对听写，从分级词表抽样自评。短文和阅读理解经 `LESSON` 调用直连模型。[周报](../extension/src/popup/pages/Reports.tsx) 对比连续两个七天窗口。[用量汇总](../extension/src/background/usage.ts) 串行更新本机统计，缺少 Token 数据的请求单独计数。

## 加密快照

[加密模块](../extension/src/db/encrypted.ts) 使用 Web Crypto，以 PBKDF2-SHA256（600,000 次）派生 AES-256-GCM 密钥。文件依次包含 `OTTER01`（同时用作附加认证数据）、16 字节随机盐、12 字节随机 IV、密文和认证标签，总长最多 128 MiB。解密后仍检查数据库格式。快照通过扩展内部的临时 Blob URL 传递，使用完释放。

推送先读取并解密已有文件。服务器返回 404 时使用 `If-None-Match: *`，已有文件则需用户确认并以强 ETag 做 `If-Match` 条件写入。冲突时停止，重新拉取后再决定如何处理。条件写入保护本次读取至上传期间的变更。设备之间没有自动合并或删除传播。

## 语境解释

[网页取文](../extension/src/content/passage.ts) 按实际 Range 在可见文本中定位选词，使用 Intl.Segmenter 分句。跨段只检查同级相邻正文，跳过表单、代码块和隐藏内容。阅读页按句子序号提取。词卡使用已有来源信息。[请求构造器](../extension/src/explainContext.ts) 统一限制字段与长度，后台在无痕、未授权悬浮和设置不匹配时收窄范围。

[缓存](../extension/src/background/explanationCache.ts) 根据 `explain-v3`、强度、解析主题、模型配置和实际模型输入生成散列键。普通请求合并并发读取。重新解释绕过命中与在途请求，迟到的旧响应不会替换新结果。失败保留原缓存。修改提示词语义时同步升级版本标识。
