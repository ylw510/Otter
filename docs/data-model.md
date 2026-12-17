# 数据模型（服务端）

[English](data-model.en.md)

默认使用 SQLite（`DATABASE_URL`），SQLAlchemy 模型位于 `server/app/models/`。

## 主要数据表

- `words`：词条、上下文、释义、翻译、来源信息和创建时间

旧数据库里的历史表和复习字段保留。新数据库只创建 `words` 表。分页按用户、收藏时间和 ID 使用联合索引。新词条的上下文与原句相同时只存原句，接口返回时会用原句补齐上下文。

## 扩展侧存储

词条保存在扩展 **IndexedDB**（`otter` 数据库，`words` 表），由 Service Worker 统一读写。`chrome.storage.local` 仅用于应用配置。
