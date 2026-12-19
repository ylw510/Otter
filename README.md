# <img src="extension/icons/icon48.png" width="36" alt=""> Otter · 浏览器英语助手

[English](README.en.md) · [快速安装](#快速安装) · [划词与复习](#从划词到复习) · [模型直连与改写](#模型直连与改写) · [备份与恢复](#备份与恢复) · [从源码构建](#从源码构建)

在英文网页上选中一个短语，查看中文译文，连同原句一起收藏。下次即使只记得其中一个词，也能搜到当时的原句。

Otter 是一个独立的 Chrome 扩展。**划词收藏和浏览器内置翻译无需 API Key，也无需启动服务器。** 配置自己的模型密钥后，还可以结合上下文查词、改写英文。

![在介绍海獭的文章中选中 drift apart，点击「翻译」查看「逐渐分离」，旁边可直接保存](docs/screenshots/reading.png)

## 快速安装

1. 解压 `otter-extension.zip`，把文件夹放在准备长期保留的位置。只有源码时，先[构建扩展](#从源码构建)。
2. 在 Chrome 地址栏打开 `chrome://extensions`，开启右上角的「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择包含 `manifest.json` 的扩展目录。从源码构建时选择 `build/extension/`。
4. 在浏览器工具栏的扩展程序菜单中固定 Otter，刷新已打开的英文网页。

扩展要求 Chrome 116 或更高版本。要用内置英译中，请使用桌面版 Chrome 138 或更高版本，且设备和网页需支持 [Translator API](https://developer.chrome.com/docs/ai/translator-api)。首次使用时，点击「翻译」可能会触发语言包下载。如果内置翻译不可用，仍可收藏词汇，Otter 不会自动把文本发送给模型服务商。

## 从划词到复习

试着选中下面这句话里的 **drift apart**，点击「翻译」查看译文，再点击「保存」。如果只想查一个单词，把鼠标停在单词上即可，悬浮翻译可在「设置」中开关。

> Otters are less likely to **drift apart** when they hold paws.

点击工具栏上的 Otter 图标，打开「我的词汇」。

- **补充释义**　使用浏览器内置翻译时，先翻译再保存，译文会随原句和来源一起收藏。也可以直接收藏，之后点击「＋ 添加释义」或铅笔图标编辑。
- **找回原句**　试着搜索 `paws`，就能找到包含它的词条。也可以按单词、释义或来源搜索，点击喇叭听发音。词卡使用随插件打包的 [CMUdict](https://github.com/cmusphinx/cmudict) 显示美式音标，已有词条也可离线查音标。未收录的词只提供朗读。
- **回到原文**　点击卡片底部的来源链接，Otter 会打开网页并尝试定位、高亮原来的短语。
- **删除收藏**　点击词卡右上角的垃圾桶图标，再点击「确认删除」。同一个词在其他原句或网页中的收藏会保留。

<p align="center">
  <img src="docs/screenshots/vocabulary.png" width="390" alt="我的词汇中，drift apart 和 kelp 都带有释义、原句、发音按钮和来源链接">
  <img src="docs/screenshots/settings.png" width="390" alt="设置页选中浏览器内置翻译，悬浮翻译已开启，下方是数据与备份入口">
</p>

### 阅读高亮与每日复习

- **阅读时**，普通网页会自动用橙色标出生词，用蓝色标出学习中的词。英文短语可以跨越加粗等行内格式。匹配忽略大小写，每页最多 200 处，跳过代码、输入框和可编辑区域。在「设置」中可关闭高亮，或只在当前网站停用，点击「保存设置」生效。
- **管理掌握程度**，用词卡上的下拉框选择「生词」「学习中」或「已掌握」。用搜索框下方的按钮筛选。不同原句的词卡分别记录状态。相同词语优先显示生词颜色，全部掌握后停止高亮。
- **今日复习**，点击「我的词汇」右侧的进度按钮。先读单词和原句，试着回忆，再点「显示释义」。选择「不认识」「模糊」「认识」会分别设为生词、学习中和已掌握。每次选择后立即保存。
- 每个本地自然日最多复习 10 张词卡。优先安排未复习过的词卡，再按上次复习日期从早到晚排列。已掌握的卡片退出复习，随时可以在词库里改回。手动修改掌握程度不算答题。

## 模型直连与改写

需要解释一句话里的具体含义，或想比较几种英文写法时，可以选用模型直连。

1. 打开 **设置 → 模型直连**，选择 OpenAI、DeepSeek 或兼容 OpenAI Chat Completions 的自定义服务，填写 API Key，从「模型名称」下拉框选择模型，点击「保存设置」。
2. **阅读时**，选中短语，点击「解释」。解释成功后，Otter 默认将选词、释义、原句和来源加入「我的词汇」，按钮会显示「已保存」。命中本地缓存也会收藏。
3. **写作时**，在支持的网页输入框里写下英文，点击右下角的 **✦**。比较「专业」「地道」「日常」「科技推文」四种建议，点击「替换原文」应用选中的版本。关闭面板会保留原文。

<table>
  <tr><th>在插件里配置模型</th><th>划词解释和输入框改写</th></tr>
  <tr>
    <td valign="top"><a href="docs/screenshots/model.png"><img src="docs/screenshots/model.png" width="390" alt="模型直连设置中的服务商、API Key 输入框、模型下拉框和刷新列表按钮"></a></td>
    <td valign="top">
      <a href="docs/screenshots/explain.png"><img src="docs/screenshots/explain.png" width="502" alt="点击解释后，billows 显示本地缓存和已保存"></a><br>
      <a href="docs/screenshots/writing.png"><img src="docs/screenshots/writing.png" width="502" alt="英文输入框右下角的紫色星形改写按钮"></a><br>
      <a href="docs/screenshots/rewrite.png"><img src="docs/screenshots/rewrite.png" width="502" alt="AI 改写面板显示原文和四种写法，每种写法都可以替换原文"></a>
    </td>
  </tr>
</table>

OpenAI 和 DeepSeek 提供常用模型选项。填好密钥后，点击「刷新列表」可查看服务商为该密钥返回的模型。刷新会保留当前选择，使用前请确认模型支持 Chat Completions。自定义服务不支持列出模型时，可点击「手动指定模型 ID」。

截图中的词条、译文和改写结果使用示例数据。自定义服务可填写 `https://example.com/v1` 或完整的 `/chat/completions` 地址，除本机外必须使用 HTTPS。

**自动收藏**　同一网页、同一句里的同一选词只保留一张词卡，手动编辑的释义优先显示。悬浮预览、无痕窗口和失败的请求不会自动收藏。可在「设置 → 模型直连」关闭「解释后自动收藏」，然后点击「保存设置」。

**解释缓存**　词语、原句和模型配置相同时，Otter 会复用本机保存的解释，并显示「本地缓存」。在「设置 → 模型直连 → 解释缓存」中可调整有效期（1–365 天，默认 7 天）和最多保留的条数（1–2000 条，默认 200 条）。点击「保存设置」后，有效期从解释生成时算起，超出上限时优先保留最新的解释。「恢复默认」后也需保存。「清除缓存」立即生效，不影响已收藏的释义。

**隐私与费用**　密钥明文保存在本机扩展设置中。直连会把选词和原句或待改写文本发送给所选服务商。切换到直连时，悬浮翻译默认关闭，开启后停留在单词上也会发起请求，可能产生费用。[查看隐私说明](docs/privacy.md)

## 备份与恢复

词库通过 SQLite WASM + OPFS 保存在当前浏览器配置中。**卸载插件、删除浏览器配置或换电脑前，请先导出词库。** 打开 **设置 → 数据与备份** 即可操作。

| 你想做什么 | 操作 |
| --- | --- |
| 立即备份 | 点击「导出 .db」，在下载目录的 `Otter/` 中找到带时间戳的数据库文件。 |
| 定期备份 | 打开默认关闭的「自动备份」。词库有变化时，每 24 小时最多备份一次，循环保留最近 7 份。 |
| 把词库带到另一台电脑 | 将 `.db` 文件复制到新电脑，在 Otter 中选择该文件，点击「合并导入」。相同 ID 的词条保留本机版本。 |
| 恢复到某次备份 | 选择备份文件，选中「替换整个词库」并确认。此操作会覆盖本机词库，建议先导出当前版本。 |

<p align="center">
  <img src="docs/screenshots/backup.png" width="530" alt="数据与备份页面显示词库大小、导出按钮、自动备份目录、上次备份时间和两种恢复方式">
</p>

<details>
<summary>备份时间、文件位置与安全</summary>

- 开启自动备份时、浏览器启动时和运行期间每小时检查一次。每个浏览器配置使用独立的 `Otter/auto-xxxxxxxx/` 目录，依次写入 `otter-1.db` 到 `otter-7.db`，之后从第一份开始覆盖。手动导出不参与轮换。
- 如果浏览器要求确认下载，请按提示保存。可在备份页核对上次成功时间和文件名。
- 备份包含词条、释义、原句和来源网址，不含 API Key。文件未加密，建议另存一份到可信设备。请使用 Otter 导出的数据库恢复，导入失败会保留原词库。
- 首次打开时会自动升级 Otter 的第 1 版 SQLite 词库，已有词条标为生词。也支持导入第 1 版备份。新备份含掌握程度和最近复习日期，需要使用新版扩展恢复。升级前建议先导出一份备份。

</details>

## 从源码构建

准备 Node.js 22.12+ 和 npm，在仓库根目录运行以下命令。

```sh
npm run install:extension
npm run build:extension
```

回到[安装步骤](#快速安装)，加载 `build/extension/`。更新时在同一路径重新构建，再到扩展程序页面点击重新加载。更换路径可能改变扩展 ID，导致浏览器使用另一份存储空间。

<details>
<summary>测试、打包和自定义输出目录</summary>

```sh
npm run test:extension
npm run lint:extension
npm run pack:extension
```

压缩包生成在 `build/releases/otter-extension.zip`。也可在 `extension/` 中运行 `npm ci` 和 `npm run build`，产物位于 `extension/dist/`。

Linux 和 macOS 可运行 `./otter-extension.sh help` 查看参数，例如 `./otter-extension.sh pack -o ~/Downloads` 或 `./otter-extension.sh pack -o /mnt/hgfs/Share --no-zip`。

</details>

[架构](docs/architecture.md) · [数据模型](docs/data-model.md) · [构建排查](docs/build-troubleshooting.md) · [扩展图标](docs/design-icons.md)
