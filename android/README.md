# Otter Android 0.1.0

Android 8.0（API 26）起可用。无需更换输入法或开启无障碍服务。Otter 使用系统的 `ACTION_PROCESS_TEXT` 文字处理菜单。

## 第一次使用

1. 安装已签名的 APK，打开 Otter，点击右上角设置。
2. 选择 DeepSeek、OpenAI 或兼容 Chat Completions 的 HTTPS 服务，核对你的模型 ID，输入对应服务的 API Key，保存设置。保存时只做本地校验。服务商可能收取费用，ChatGPT 订阅不含 API 额度。
3. 在「英文改写」中点击「填入示例」，然后点击「生成四种英文表达」。模型会将中文译成英文，或润色已有英文。点击「复制」即可使用。

## 在其他应用中使用

- **写回复**　在输入框中长按并选中草稿，点选「更多 → Otter」，确认文字后生成。挑选一种写法并点「替换原文」。由原应用决定是否接受回填。Otter 不会发送消息。
- **查词**　尽量选中完整原句，在「语境查词」里点单词或填入短语。例如选中 *They go all out to make guests feel welcome.* 再点 *out*，模型会收到目标词和原句两个字段。对于长段落，可在下方手动输入目标词。
- **补充上下文**　系统只传入选区。单选一个词时可以粘贴原句。只选了短语时，点「选中的是短语？补充原句」。没有提供上下文时，提示词要求模型标注常见义。
- **收藏**　点「收藏」将词、原句和解释保存在本机 SQLite 生词本中。相同词和原句再次收藏会更新释义。点击星形图标可以按词、原句或释义搜索并删除。当前版本与 Chrome 词库独立，卸载会清除数据。
- **兼容性**　只读选区支持复制。部分应用使用自定义菜单，可能没有 Otter 或忽略替换结果。此时直接在 Otter 里粘贴、生成、复制，再粘回原应用。

应用仅申请网络权限。点击生成或重新生成时，待处理内容（含所填原句）将直发给所选模型服务商。请勿提交敏感信息。API Key 用 Android Keystore 管理的 AES-GCM 密钥加密。设置里可清除本机配置。复制操作会写入系统剪贴板。

## 从源码构建

安装 JDK 17、Android SDK Platform 35、Build Tools 35.0.0 和 Platform Tools，设置 `ANDROID_HOME`。从仓库根目录运行：

```sh
cd android
./gradlew :app:testDebugUnitTest :app:lintDebug :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Windows 使用 `gradlew.bat`。Robolectric 在 JVM 上运行 Android 15 的选区、Compose 界面及数据库测试。首次构建与测试需联网。两端的模型指令位于 [shared/prompts](../shared/prompts)。构建时请保留仓库目录结构。

`:app:assembleRelease` 产出未签名 APK。发布或分发前使用自己的签名密钥签名并运行 `apksigner verify`。覆盖安装需要相同的包名和签名，测试包与自行构建的包签名可能不同。
