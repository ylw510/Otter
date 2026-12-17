# 模型提示词

[English](prompts.en.md)

[directClient.ts](../extension/src/background/directClient.ts) 定义模型直连的系统提示词。用户内容以独立的 JSON 消息传入。

- 解释请求包含词条和原句，返回简洁的中文释义与英文例句。
- 改写请求包含正文，系统提示词列出需要的风格。响应须为按风格名索引的 JSON 字符串映射，扩展在展示前验证每个字段。

浏览器内置翻译不使用这些提示词。
